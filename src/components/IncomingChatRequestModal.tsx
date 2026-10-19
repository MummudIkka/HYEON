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
  Layers
} from 'lucide-react';
import { ChatRequest } from '../types';

interface IncomingChatRequestModalProps {
  request: ChatRequest;
  onAccept: (request: ChatRequest, maskingConfig: { fakeUsername: string; tone: string; sampleStyle: string }) => void;
  onDecline: (request: ChatRequest) => void;
}

export const IncomingChatRequestModal: React.FC<IncomingChatRequestModalProps> = ({
  request,
  onAccept,
  onDecline,
}) => {
  // Step 1: Request Alert showing the real username
  // Step 2: Masking Configuration for the recipient (Fake username, tone, sample style)
  const [step, setStep] = useState<'alert' | 'configure'>('alert');
  
  const [fakeUsername, setFakeUsername] = useState('Alex');
  const [tone, setTone] = useState('Casual friend, chats about coffee, sports, and weekend plans');
  const [sampleStyle, setSampleStyle] = useState('Hey, did you catch the match highlights? Free for coffee later?');
  const [selectedPreset, setSelectedPreset] = useState<'casual' | 'study' | 'colleague' | 'custom'>('casual');

  const presets = [
    {
      id: 'casual' as const,
      label: 'Casual Friend',
      fakeName: 'Alex',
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

  const handleProceedToConfig = () => {
    setStep('configure');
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
        
        {/* Step 1: Real Username Visible during initial incoming chat request */}
        {step === 'alert' && (
          <div className="flex flex-col">
            <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#111520]">
              <div className="flex items-center gap-2 text-cyan-400">
                <ShieldAlert className="w-4 h-4" />
                <span className="font-semibold text-sm text-white">Incoming Secure Chat Request</span>
              </div>
              <button
                onClick={() => onDecline(request)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a2132] transition-colors"
                title="Decline request"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-4 rounded-xl bg-gradient-to-br from-cyan-950/40 to-blue-950/20 border border-cyan-500/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
                  <User className="w-4 h-4 text-cyan-400" />
                  <span>NEW USER INVITATION</span>
                </div>
                
                {/* Real Username displayed prominently during initial request */}
                <div className="pt-1">
                  <div className="text-[11px] font-mono uppercase text-zinc-400">Requesting Real User</div>
                  <div className="text-base font-bold text-white tracking-tight flex items-center gap-2 mt-0.5">
                    <span className="text-cyan-400 font-mono">@{request.fromRealUsername}</span>
                    {request.fromRealEmail && (
                      <span className="text-xs font-normal text-zinc-400">({request.fromRealEmail})</span>
                    )}
                  </div>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed pt-1">
                  This user has initiated a steganographic message link with you. To protect your conversation, you must configure a <strong>cover profile and fake username</strong> before connecting.
                </p>
              </div>

              {/* Privacy Mandate Notice */}
              <div className="p-3 rounded-xl bg-[#11141c] border border-[#1e2436] flex items-start gap-2.5">
                <EyeOff className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-[11px] text-zinc-300 leading-relaxed">
                  <strong>Strict Masking Mandate:</strong> Once you configure your cover profile, the real username <code className="text-cyan-300 font-mono">@{request.fromRealUsername}</code> will be completely masked and never displayed on your screen.
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1b2234]">
                <button
                  type="button"
                  onClick={() => onDecline(request)}
                  className="px-3.5 py-2 bg-[#141926] hover:bg-[#1a2132] text-zinc-400 hover:text-white text-xs font-medium rounded-xl transition-colors"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={handleProceedToConfig}
                  className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs rounded-xl shadow transition-all flex items-center gap-1.5"
                >
                  <span>Configure Masking & Connect</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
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
                <span className="font-semibold text-sm text-white">Configure Cover Profile & Tone</span>
              </div>
              <button
                type="button"
                onClick={() => setStep('alert')}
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
                  Fake Username / Cover Display Name (Mandatory)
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
                <span className="text-[10px] text-zinc-500 mt-1 block">
                  This fake name replaces the real username in your chat list and bubbles.
                </span>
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
                  onClick={() => setStep('alert')}
                  className="px-3.5 py-2 bg-[#141926] hover:bg-[#1a2132] text-zinc-400 hover:text-white rounded-xl transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold rounded-xl shadow transition-all flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Save Cover Profile & Join Chat</span>
                </button>
              </div>
            </div>
          </form>
        )}

      </div>
    </div>
  );
};
