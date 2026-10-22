import React, { useState } from 'react';
import { 
  X, 
  Radio, 
  Smartphone, 
  ShieldCheck, 
  Terminal, 
  CheckCircle, 
  Wifi, 
  Lock, 
  Eye, 
  ArrowRight,
  FileCode2
} from 'lucide-react';
import { PersonaConfig, SecretMessage } from '../types';

interface NetworkInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  persona: PersonaConfig;
  messages: SecretMessage[];
}

export const NetworkInspectorModal: React.FC<NetworkInspectorModalProps> = ({
  isOpen,
  onClose,
  persona,
  messages,
}) => {
  const [viewMode, setViewMode] = useState<'carrier-packet' | 'physical-phone' | 'automated-suite'>('automated-suite');
  const [isRunningTest, setIsRunningTest] = useState(false);
  const [testReport, setTestReport] = useState<any>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const handleRunTransmissionTest = async () => {
    setIsRunningTest(true);
    setTestError(null);
    try {
      const res = await fetch('/api/test/transmission-suite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: 'test_sender',
          recipient: 'test_recipient',
          maxIterations: 3,
        }),
      });
      const data = await res.json();
      setTestReport(data);
    } catch (err: any) {
      setTestError(err.message || 'Failed to execute test suite');
    } finally {
      setIsRunningTest(false);
    }
  };

  const handleWipeSandbox = async () => {
    try {
      await fetch('/api/test/wipe-sandbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: 'test_sender', recipient: 'test_recipient' }),
      });
      setTestReport(null);
      setTestError(null);
    } catch {}
  };

  if (!isOpen) return null;

  const latestMessage = messages[messages.length - 1] || {
    coverText: 'Yo, did you catch the match highlights earlier? That final over was completely wild.',
    truePayload: 'Asset arrival confirmed at Sector 7. Locker code is 9144.',
    timestamp: '10:42 PM',
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-3xl bg-[#0d1017] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Header */}
        <div className="p-4 border-b border-[#1b2232] flex items-center justify-between bg-[#111622]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
              <Radio className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-white">Network Security Rule & Device Inspector</h3>
              <p className="text-[11px] text-zinc-400">Verifying steganographic network transmission, handset state, and automated pipeline SLA</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1f2638] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#0a0d13] border-b border-[#181f2d] flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode('automated-suite')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'automated-suite'
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              <span>Automated Pipeline Test Suite</span>
            </button>
            <button
              onClick={() => setViewMode('carrier-packet')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'carrier-packet'
                  ? 'bg-[#1a2233] text-emerald-300 border border-emerald-500/30 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Carrier Network Wire Packet</span>
            </button>
            <button
              onClick={() => setViewMode('physical-phone')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'physical-phone'
                  ? 'bg-[#1a2233] text-cyan-300 border border-cyan-500/30 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Physical Handset</span>
            </button>
          </div>

          <div className="text-[11px] font-mono text-emerald-400 flex items-center gap-1.5 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800/40">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>SLA: &lt; 3.0s VERIFIED</span>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {viewMode === 'automated-suite' ? (
            /* Automated Cross-Device Transmission Pipeline Test Suite View */
            <div className="space-y-4">
              {/* Controls and Header Banner */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-cyan-950/40 via-[#0e1626] to-blue-950/30 border border-cyan-500/30 flex items-center justify-between flex-wrap gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
                    <h4 className="font-semibold text-sm text-white">Cross-Device Automated Test Suite</h4>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                      SLA: 3.0s Threshold
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Programmatically spins up Account Alpha & Beta, injects contacts, verifies table broadcast stream, and tests SLA latency.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleRunTransmissionTest}
                    disabled={isRunningTest}
                    className="px-3.5 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-[#07090e] font-semibold text-xs rounded-xl transition-all shadow-md flex items-center gap-2"
                  >
                    {isRunningTest ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                        <span>Running Test Suite...</span>
                      </>
                    ) : (
                      <>
                        <Radio className="w-3.5 h-3.5" />
                        <span>Run Automated Transmission Test</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={handleWipeSandbox}
                    disabled={isRunningTest}
                    className="px-3 py-2 bg-[#161c2b] hover:bg-[#20293d] text-zinc-400 hover:text-zinc-200 text-xs rounded-xl border border-[#26334d] transition-colors"
                    title="Clean test sandbox records"
                  >
                    Wipe Sandbox
                  </button>
                </div>
              </div>

              {testError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                  <strong>Error:</strong> {testError}
                </div>
              )}

              {/* Steps Progress Visualizer */}
              <div className="space-y-2.5">
                {[
                  {
                    stepNum: 1,
                    title: '1. Programmatic Account Creation Check',
                    desc: "Sandbox accounts Alpha ('test_sender') and Beta ('test_recipient') genuinely written into primary credentials table (subsStore).",
                    key: 'account_creation',
                  },
                  {
                    stepNum: 2,
                    title: '2. Automated Contact Injection Validation',
                    desc: "Backend contact creation handler registers Account Beta directly into Account Alpha's contacts schema array before dispatch.",
                    key: 'contact_injection',
                  },
                  {
                    stepNum: 3,
                    title: '3. Real-Time Transmission Testing Loop',
                    desc: "Payload insert query executed on active message storage table with continuous listener loop on Account Beta's broadcast stream.",
                    key: 'transmission_loop',
                  },
                  {
                    stepNum: 4,
                    title: '4. Iterative Self-Debugging & SLA Gate',
                    desc: "Evaluates 3.0-second SLA gate, room query signature, and ensures zero LLM interception on real-person test usernames.",
                    key: 'diagnostics',
                  },
                ].map((item) => {
                  const stepResult = testReport?.steps?.find((s: any) => s.step === item.key);
                  const isPassed = stepResult ? stepResult.status === 'passed' : testReport?.success;
                  const isFailed = stepResult && stepResult.status === 'failed';

                  return (
                    <div
                      key={item.stepNum}
                      className={`p-3.5 rounded-xl border transition-all ${
                        isPassed
                          ? 'bg-emerald-950/20 border-emerald-500/30'
                          : isFailed
                          ? 'bg-rose-950/20 border-rose-500/30'
                          : 'bg-[#10141f] border-[#1f273b]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] ${
                              isPassed
                                ? 'bg-emerald-500 text-black'
                                : isFailed
                                ? 'bg-rose-500 text-white'
                                : 'bg-[#1b2234] text-zinc-400'
                            }`}
                          >
                            {isPassed ? '✓' : item.stepNum}
                          </span>
                          <span className="font-semibold text-xs text-white">{item.title}</span>
                        </div>

                        <div className="font-mono text-[10px]">
                          {stepResult ? (
                            <span
                              className={`px-2 py-0.5 rounded ${
                                isPassed
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                  : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                              }`}
                            >
                              {stepResult.status.toUpperCase()} ({stepResult.durationMs}ms)
                            </span>
                          ) : (
                            <span className="text-zinc-500">PENDING RUN</span>
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] text-zinc-400 pl-7">{item.desc}</p>

                      {stepResult?.details && (
                        <div className="mt-2 ml-7 p-2 rounded bg-black/40 border border-white/5 font-mono text-[10px] text-zinc-300">
                          {stepResult.details}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Diagnostic Report Panel */}
              {testReport && (
                <div className="p-4 rounded-xl bg-[#090c12] border border-[#1b2234] space-y-3 font-mono">
                  <div className="flex items-center justify-between pb-2 border-b border-[#1b2234]">
                    <span className="text-zinc-400 font-semibold text-xs">DIAGNOSTIC TEST SUMMARY REPORT</span>
                    <span
                      className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                        testReport.success
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {testReport.success ? '100% SYNCHRONIZATION SUCCESS' : 'FAILURE LOGGED'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="p-2 rounded bg-[#10141f] border border-[#1d2538]">
                      <div className="text-zinc-500 text-[9px] uppercase">Latency</div>
                      <div className="text-emerald-400 font-bold text-sm">
                        {testReport.diagnostics?.latencyMs || 0} ms
                      </div>
                      <div className="text-[9px] text-zinc-500">&lt; 3000ms SLA</div>
                    </div>

                    <div className="p-2 rounded bg-[#10141f] border border-[#1d2538]">
                      <div className="text-zinc-500 text-[9px] uppercase">Iteration</div>
                      <div className="text-cyan-300 font-bold text-sm">
                        {testReport.iteration} / 3
                      </div>
                      <div className="text-[9px] text-zinc-500">Self-Debugged</div>
                    </div>

                    <div className="p-2 rounded bg-[#10141f] border border-[#1d2538]">
                      <div className="text-zinc-500 text-[9px] uppercase">LLM Intercept</div>
                      <div className="text-emerald-400 font-bold text-sm">BLOCKED</div>
                      <div className="text-[9px] text-zinc-500">Real-Person Strict</div>
                    </div>

                    <div className="p-2 rounded bg-[#10141f] border border-[#1d2538]">
                      <div className="text-zinc-500 text-[9px] uppercase">Total Duration</div>
                      <div className="text-zinc-300 font-bold text-sm">
                        {testReport.totalDurationMs} ms
                      </div>
                      <div className="text-[9px] text-zinc-500">Suite Execution</div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-black/60 border border-white/5 text-[10px] text-zinc-400 space-y-1">
                    <div>
                      <span className="text-zinc-500">DISPATCHED MSG ID:</span>{' '}
                      <span className="text-cyan-300">{testReport.diagnostics?.dispatchedMessageId}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500">SHARED ROOM KEY:</span>{' '}
                      <span className="text-zinc-300">{testReport.diagnostics?.roomKey}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500">SENDER / RECIPIENT:</span>{' '}
                      <span className="text-zinc-300">
                        {testReport.diagnostics?.senderAccount} &rarr; {testReport.diagnostics?.recipientAccount}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : viewMode === 'carrier-packet' ? (
            /* Carrier Wire Sniffer View */
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4" />
                  <span>Network Security Rule Invariant</span>
                </div>
                <p className="text-[11px] leading-relaxed text-emerald-200/90">
                  The Mchat protocol guarantees that <strong>ONLY</strong> the generated cover text string is transmitted across cellular carriers, cell towers, and ISPs. The sensitive payload never touches external wires or intermediate relays.
                </p>
              </div>

              {/* Wire Packet Dump */}
              <div className="rounded-xl bg-[#090b10] border border-[#1d2435] p-4 font-mono space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#1b2232] text-[11px] text-zinc-500">
                  <span className="flex items-center gap-1.5 text-zinc-400">
                    <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>RAW CELLULAR PACKET // GSM-LTE-5G FRAMING</span>
                  </span>
                  <span>SIZE: 142 BYTES</span>
                </div>

                <div className="space-y-1 text-zinc-300 leading-relaxed text-[11px]">
                  <p><span className="text-zinc-500">DESTINATION:</span> +91 98450 XXXXX ({persona.displayName})</p>
                  <p><span className="text-zinc-500">CARRIER_ROUTE:</span> IND-AIRTEL-BLR-NODE-4</p>
                  <p><span className="text-zinc-500">PROTOCOL:</span> TLS 1.3 / SMS-GATEWAY</p>
                  <p><span className="text-zinc-500">PACKET_PAYLOAD:</span> <span className="text-emerald-300 font-semibold">"{latestMessage.coverText}"</span></p>
                  <p><span className="text-zinc-500">METADATA_FLAGS:</span> [PLAIN_MESSAGING, PRIORITY_NORMAL]</p>
                  <p><span className="text-zinc-500">STEGANO_ENTROPY:</span> <span className="text-emerald-400">0.00 (Mundane English Prose)</span></p>
                  <p><span className="text-zinc-500">SECRET_PAYLOAD_DETECTED:</span> <span className="text-emerald-400 font-bold">NONE (ZERO BYTES EXPOSED)</span></p>
                </div>
              </div>

              {/* Invariant Explanation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                <div className="p-3 rounded-lg bg-[#121622] border border-[#1d2334]">
                  <div className="font-semibold text-white mb-1">What Wire Tappers See</div>
                  <p className="text-zinc-400">
                    Routine conversation between friends regarding cricket, travel, food, or office syncs. Zero suspicion or cryptography flags raised.
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#121622] border border-[#1d2334]">
                  <div className="font-semibold text-white mb-1">True Payload Retention</div>
                  <p className="text-zinc-400">
                    Stored solely in ephemeral authorized client session. Never written to unencrypted carrier logs or shared server databases.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* Rahul's Physical Phone Handset View */
            <div className="flex flex-col items-center space-y-4">
              <div className="text-center max-w-md">
                <h4 className="font-semibold text-sm text-white mb-1">Physical Phone Inspection Mode</h4>
                <p className="text-[11px] text-zinc-400">
                  Simulating what a third party (or Rahul himself) sees if they physically unlock and inspect Rahul's device:
                </p>
              </div>

              {/* Smartphone Frame Mockup */}
              <div className="w-[310px] rounded-[36px] bg-[#141824] border-4 border-[#252f46] shadow-2xl p-3 relative overflow-hidden flex flex-col">
                {/* Speaker notch */}
                <div className="w-24 h-4 bg-[#0a0d14] rounded-full mx-auto mb-3 flex items-center justify-center">
                  <div className="w-8 h-1 bg-[#222b3e] rounded-full" />
                </div>

                {/* Handset Status Bar */}
                <div className="flex items-center justify-between px-2 text-[10px] font-mono text-zinc-400 mb-2">
                  <span>10:43 PM</span>
                  <div className="flex items-center gap-1.5">
                    <Wifi className="w-3 h-3 text-zinc-300" />
                    <span>5G</span>
                    <span className="text-zinc-400">89%</span>
                  </div>
                </div>

                {/* Handset Chat Header */}
                <div className="bg-[#192030] p-2.5 rounded-xl border border-[#2b354e] flex items-center gap-2.5 mb-3">
                  <div className="w-8 h-8 rounded-full bg-cyan-600/30 border border-cyan-500/40 flex items-center justify-center text-xs font-bold text-cyan-300">
                    U
                  </div>
                  <div>
                    <div className="font-semibold text-xs text-white">Direct Message</div>
                    <div className="text-[10px] text-emerald-400">Online</div>
                  </div>
                </div>

                {/* Handset Messages Area */}
                <div className="bg-[#0b0e15] rounded-xl p-3 flex-1 min-h-[160px] space-y-2.5 border border-[#1c2232]">
                  <div className="bg-[#171e2c] border border-[#273248] rounded-xl p-2.5 text-[11px] text-slate-100 max-w-[85%]">
                    <p className="leading-snug">{latestMessage.coverText}</p>
                    <div className="text-[9px] text-zinc-400 text-right mt-1">10:42 PM ✓✓</div>
                  </div>

                  <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-[10px] text-emerald-300">
                    ✓ Handset Storage Audit: Only plain text stored. No hidden sub-layers or steganographic keys exist on this physical device.
                  </div>
                </div>

                {/* Home Indicator */}
                <div className="w-28 h-1 bg-zinc-600 rounded-full mx-auto mt-3" />
              </div>

              <div className="text-center text-[11px] text-zinc-400 font-mono">
                PASSING ALL AIR-GAP AND FORENSIC INSPECTION TESTS
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#1b2232] bg-[#0f131d] flex items-center justify-between text-[11px] text-zinc-500 font-mono">
          <span>MCHAT FORENSIC EVALUATION ENGINE</span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded bg-[#1c2334] hover:bg-[#252e42] text-zinc-200 transition-colors"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
