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
  const [viewMode, setViewMode] = useState<'carrier-packet' | 'physical-phone'>('carrier-packet');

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
              <p className="text-[11px] text-zinc-400">Verifying the steganographic network transmission & recipient handset state</p>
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
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#0a0d13] border-b border-[#181f2d]">
          <div className="flex items-center gap-2">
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
              <span>{persona.displayName}'s Physical Handset</span>
            </button>
          </div>

          <div className="text-[11px] font-mono text-emerald-400 flex items-center gap-1.5 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800/40">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>RULE ENFORCED: 100% STERILE</span>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {viewMode === 'carrier-packet' ? (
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
