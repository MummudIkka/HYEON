import React, { useState } from 'react';
import { 
  ShieldAlert, 
  User, 
  Check, 
  X, 
  Sparkles, 
  ArrowRight, 
  EyeOff, 
  MessageSquare,
  Lock,
  Layers,
  Ban,
  ShieldCheck,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { ChatRequest } from '../types';

interface IncomingChatRequestModalProps {
  request: ChatRequest;
  onAccept: (request: ChatRequest, maskingConfig: { fakeUsername: string; tone: string; sampleStyle: string }) => void;
  onReject: (request: ChatRequest) => void;
}

export const IncomingChatRequestModal: React.FC<IncomingChatRequestModalProps> = ({
  request,
  onAccept,
  onReject,
}) => {
  // Step 1: Accept or Reject Alert
  // Step 2: (Optional) Customize Masking Configuration
  const [step, setStep] = useState<'decision' | 'configure'>('decision');
  const [showAdvancedDisguise, setShowAdvancedDisguise] = useState(false);
  
  const rawSender = request.fromRealEmail || request.fromRealUsername || 'contact';
  const cleanSenderName = rawSender.includes('@') ? rawSender.split('@')[0] : rawSender;
  const defaultFakeName = cleanSenderName.charAt(0).toUpperCase() + cleanSenderName.slice(1);
  const [fakeUsername, setFakeUsername] = useState(defaultFakeName || 'Alex');
  const [tone, setTone] = useState('Casual friend, chats about coffee, sports, and weekend plans');
  const [sampleStyle, setSampleStyle] = useState('Hey, did you catch the match highlights? Free for coffee later?');
  const [selectedPreset, setSelectedPreset] = useState<'casual' | 'study' | 'colleague' | 'custom'>('casual');

  const presets = [
    {
      id: 'casual' as const,
      label: 'Casual Friend',
      fakeName: defaultFakeName || 'Alex',
      tone: 'Casual friend, chats about coffee, sports, and weekend plans',
      sample: 'Hey, did you catch the match highlights? Free for coffee later?',
    },
    {
      id: 'study' as const,
      label: 'Campus Peer',
      fakeName: 'Jordan',
      tone: 'College study partner, discusses assignments, class notes, and schedules',
      sample: 'Did you finish reading chapter 4? Meeting at the library after lunch?',
    },
    {
      id: 'colleague' as const,
      label: 'Work Colleague',
      fakeName: 'Taylor',
      tone: 'Colleague texting style, brief notes on project slides and sync meetings',
      sample: 'Quick update: the sync is moved to 3 PM. Let me know if that works.',
    },
  ];

  const handleSelectPreset = (p: typeof presets[0]) => {
    setSelectedPreset(p.id);
    setFakeUsername(p.fakeName);
    setTone(p.tone);
    setSampleStyle(p.sample);
  };

  const handleQuickAccept = () => {
    onAccept(request, {
      fakeUsername: fakeUsername.trim() || defaultFakeName || 'Alex',
      tone: tone.trim() || 'Casual friend, everyday texting',
      sampleStyle: sampleStyle.trim() || 'Hey, let me know when you get a second.',
    });
  };

  const handleFinalAccept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fakeUsername.trim()) return;

    onAccept(request, {
      fakeUsername: fakeUsername.trim(),
      tone: tone.trim() || 'Casual friend, everyday texting',
      sampleStyle: sampleStyle.trim() || 'Hey, let me know when you get a second.',
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0d1017] border border-[#242c3e] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fade-in text-left">
        
        {/* Step 1: Decision Alert - Accept or Reject & Block */}
        {step === 'decision' && (
          <div className="flex flex-col">
            <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#111520]">
              <div className="flex items-center gap-2 text-amber-400">
                <ShieldAlert className="w-4 h-4" />
                <span className="font-semibold text-sm text-white">Incoming Message from Unknown Account</span>
              </div>
              <button
                onClick={() => onReject(request)}
                className="p-1 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                title="Reject & Block"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-4 rounded-xl bg-gradient-to-br from-amber-950/20 via-[#101420] to-blue-950/20 border border-amber-500/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                    <User className="w-3.5 h-3.5 text-amber-400" />
                    <span>NEW UNKNOWN SENDER</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500 bg-[#141926] px-2 py-0.5 rounded border border-[#222a3d]">
                    Pending Verification
                  </span>
                </div>
                
                {/* Real Username & Email Display */}
                <div>
                  <div className="text-[10px] font-mono uppercase text-zinc-400 tracking-wider">Sender Account</div>
                  <div className="text-base font-bold text-white tracking-tight flex items-center gap-2 mt-0.5">
                    <span className="text-cyan-400 font-mono">@{request.fromRealUsername}</span>
                    {request.fromRealEmail && (
                      <span className="text-xs font-normal text-zinc-400">({request.fromRealEmail})</span>
                    )}
                  </div>
                </div>

                {/* Initial Message Preview */}
                {request.initialCoverText && (
                  <div className="p-2.5 rounded-lg bg-[#0a0d14] border border-[#1b2234]">
                    <div className="text-[10px] font-mono text-zinc-400 uppercase mb-0.5 flex items-center gap-1.5">
                      <MessageSquare className="w-3 h-3 text-cyan-400" />
                      <span>Initial Message Preview</span>
                    </div>
                    <p className="text-xs text-zinc-200 italic">"{request.initialCoverText}"</p>
                  </div>
                )}

                <p className="text-xs text-zinc-300 leading-relaxed pt-1">
                  You have received an incoming message from this unknown user. Do you want to <strong>Accept</strong> the conversation or <strong>Reject</strong> and permanently block them?
                </p>
              </div>

              {/* Warning Notice about Permanent Block */}
              <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/25 flex items-start gap-2.5">
                <Ban className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="text-[11px] text-rose-200 leading-relaxed">
                  <strong>Permanent Protection:</strong> Clicking <strong>Reject</strong> will permanently block <code className="text-rose-300 font-mono font-bold">@{request.fromRealUsername}</code>. All future messages sent from this account will be automatically dropped.
                </div>
              </div>

              {/* Primary Action Buttons: Accept or Reject */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-2.5 border-t border-[#1b2234]">
                <button
                  type="button"
                  onClick={() => onReject(request)}
                  className="w-full sm:w-auto px-4 py-2.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 hover:text-white text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Reject & Block Sender</span>
                </button>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setStep('configure')}
                    className="px-3 py-2.5 bg-[#141926] hover:bg-[#1a2132] border border-[#222a3d] text-zinc-400 hover:text-white text-xs rounded-xl transition-colors"
                    title="Customize cover persona before accepting"
                  >
                    Disguise Options
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickAccept}
                    className="flex-1 sm:flex-none px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Accept & Chat</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Cover Profile Masking Configuration */}
        {step === 'configure' && (
          <form onSubmit={handleFinalAccept} className="flex flex-col">
            <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#111520]">
              <div className="flex items-center gap-2 text-cyan-400">
                <Layers className="w-4 h-4" />
                <span className="font-semibold text-sm text-white">Configure Cover Disguise Profile</span>
              </div>
              <button
                type="button"
                onClick={() => setStep('decision')}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a2132] transition-colors"
                title="Back"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Choose how this contact will appear on your interface. The background LLM steganographic engine will translate all sensitive messages into this persona:
              </p>

              {/* Quick Tone Presets */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider">
                  Preset Personas
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {presets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPreset(p)}
                      className={`p-2 rounded-xl text-left border transition-all ${
                        selectedPreset === p.id
                          ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                          : 'bg-[#121622] border-[#202738] text-zinc-400 hover:text-white hover:bg-[#181d2c]'
                      }`}
                    >
                      <div className="font-semibold text-[11px]">{p.label}</div>
                      <div className="text-[10px] text-zinc-500 truncate">{p.fakeName}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Fake Username Field */}
              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase tracking-wider mb-1">
                  Cover Display Name / Fake Username (Displayed in UI)
                </label>
                <input
                  type="text"
                  required
                  value={fakeUsername}
                  onChange={(e) => {
                    setFakeUsername(e.target.value);
                    setSelectedPreset('custom');
                  }}
                  placeholder="e.g. Alex, Maya, Jordan"
                  className="w-full px-3.5 py-2.5 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-cyan-500/60"
                />
              </div>

              {/* Tone / Behavioral Instructions */}
              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase tracking-wider mb-1">
                  Steganographic Tone & Relationship
                </label>
                <textarea
                  rows={2}
                  value={tone}
                  onChange={(e) => {
                    setTone(e.target.value);
                    setSelectedPreset('custom');
                  }}
                  placeholder="e.g. Casual friend, talks about football, tech gadgets, and lunch plans"
                  className="w-full px-3.5 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-cyan-500/60"
                />
              </div>

              {/* Sample Message / Style */}
              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase tracking-wider mb-1">
                  Sample Message Style
                </label>
                <textarea
                  rows={2}
                  value={sampleStyle}
                  onChange={(e) => {
                    setSampleStyle(e.target.value);
                    setSelectedPreset('custom');
                  }}
                  placeholder="e.g. Hey! Are we still grabbing food after work?"
                  className="w-full px-3.5 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-cyan-500/60"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#1b2234]">
                <button
                  type="button"
                  onClick={() => setStep('decision')}
                  className="px-3.5 py-2 bg-[#141926] hover:bg-[#1a2132] text-zinc-400 hover:text-white rounded-xl transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold rounded-xl shadow transition-all flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Save Profile & Join Chat</span>
                </button>
              </div>
            </div>
          </form>
        )}

      </div>
    </div>
  );
};
