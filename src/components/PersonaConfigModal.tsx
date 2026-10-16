import React, { useState } from 'react';
import { 
  X, 
  User, 
  Sparkles, 
  Check, 
  RotateCcw, 
  Sliders, 
  Clock, 
  Fingerprint, 
  KeyRound,
  ShieldAlert
} from 'lucide-react';
import { PersonaConfig, ProtocolSettings } from '../types';

interface PersonaConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  persona: PersonaConfig;
  onSavePersona: (newPersona: PersonaConfig) => void;
  settings: ProtocolSettings;
  onSaveSettings: (newSettings: ProtocolSettings) => void;
}

export const PersonaConfigModal: React.FC<PersonaConfigModalProps> = ({
  isOpen,
  onClose,
  persona,
  onSavePersona,
  settings,
  onSaveSettings,
}) => {
  const [formData, setFormData] = useState<PersonaConfig>({ ...persona });
  const [settingsData, setSettingsData] = useState<ProtocolSettings>({ ...settings });
  const [activeTab, setActiveTab] = useState<'persona' | 'protocol'>('persona');
  const [saveSuccess, setSaveSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.displayName.trim()) {
      formData.displayName = 'Rahul';
    }
    onSavePersona(formData);
    onSaveSettings(settingsData);
    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
      onClose();
    }, 600);
  };

  const applyPreset = (preset: Partial<PersonaConfig>) => {
    setFormData(prev => ({
      ...prev,
      ...preset,
    }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-xl bg-[#0f121a] border border-[#212738] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 border-b border-[#1c2232] flex items-center justify-between bg-[#131722]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
              <Sliders className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-white">Mchat Engine & Persona Configuration</h3>
              <p className="text-[11px] text-zinc-400">Hyperrealistic LLM profile guidelines & Micro-Gesture parameters</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1f2536] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-[#1b202e] bg-[#0c0e15] px-4 pt-2">
          <button
            onClick={() => setActiveTab('persona')}
            className={`px-4 py-2 text-xs font-medium border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'persona'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>AI Persona Profile</span>
          </button>
          <button
            onClick={() => setActiveTab('protocol')}
            className={`px-4 py-2 text-xs font-medium border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'protocol'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Micro-Gestures & TTL</span>
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {activeTab === 'persona' ? (
            <div className="space-y-4">
              {/* Mandatory Display Name (Requirement #2) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-white flex items-center gap-1.5">
                    <span>Display Name</span>
                    <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950 px-1.5 py-0.2 rounded border border-cyan-800">
                      MANDATORY
                    </span>
                  </label>
                  <span className="text-[11px] text-zinc-400 font-mono">Appears in chat header</span>
                </div>
                <input
                  type="text"
                  required
                  value={formData.displayName}
                  onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                  placeholder="e.g. Rahul"
                  className="w-full px-3 py-2 bg-[#141824] border border-[#232b3d] rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400 font-medium"
                />
              </div>

              {/* Persona Presets */}
              <div>
                <label className="font-semibold text-zinc-300 block mb-1.5">Quick Presets</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => applyPreset({
                      displayName: 'Rahul',
                      relationship: 'College roommate & weekend sports buddy',
                      traits: 'Casual Bangalore slang, cricket fan, lowercase enthusiast',
                      location: 'Indiranagar, Bangalore',
                      writingStyle: 'Casual texting, uses "bro", "yo", skips punctuation',
                      backgroundDossier: 'Software engineer at startup, plays weekend badminton, gets chai near metro',
                    })}
                    className="p-2 rounded-lg bg-[#141824] border border-[#202738] hover:border-cyan-500/40 text-left transition-colors"
                  >
                    <div className="font-medium text-white">Rahul (Default)</div>
                    <div className="text-[10px] text-zinc-400 truncate">Casual roommate & sports buddy</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => applyPreset({
                      displayName: 'Marcus',
                      relationship: 'Staff Platform Architect & Tech Lead',
                      traits: 'Terse, highly technical, asks about PRs, minimal emojis',
                      location: 'Berlin / Remote',
                      writingStyle: 'Direct sentences, references commits, uses bullet points occasionally',
                      backgroundDossier: 'Oversees infrastructure releases, monitors pipeline alerts, drinks cold brew',
                    })}
                    className="p-2 rounded-lg bg-[#141824] border border-[#202738] hover:border-cyan-500/40 text-left transition-colors"
                  >
                    <div className="font-medium text-white">Marcus Vance</div>
                    <div className="text-[10px] text-zinc-400 truncate">Staff Platform Architect</div>
                  </button>
                </div>
              </div>

              {/* Optional Comprehensive Fields */}
              <div className="space-y-3 pt-1">
                <div>
                  <label className="font-semibold text-zinc-300 block mb-1">Relationship Context</label>
                  <input
                    type="text"
                    value={formData.relationship}
                    onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
                    placeholder="e.g. College roommate, close coworker, gym buddy..."
                    className="w-full px-3 py-2 bg-[#141824] border border-[#232b3d] rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-zinc-300 block mb-1">Character Traits</label>
                    <input
                      type="text"
                      value={formData.traits}
                      onChange={(e) => setFormData({ ...formData, traits: e.target.value })}
                      placeholder="e.g. Loves cricket, sarcastic, concise..."
                      className="w-full px-3 py-2 bg-[#141824] border border-[#232b3d] rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-zinc-300 block mb-1">Location / Context</label>
                    <input
                      type="text"
                      value={formData.location}
                      onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                      placeholder="e.g. Indiranagar, Bangalore..."
                      className="w-full px-3 py-2 bg-[#141824] border border-[#232b3d] rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-zinc-300 block mb-1">Writing Style Guidelines</label>
                  <input
                    type="text"
                    value={formData.writingStyle}
                    onChange={(e) => setFormData({ ...formData, writingStyle: e.target.value })}
                    placeholder="e.g. Short sentences, occasional typos, lowercase texting..."
                    className="w-full px-3 py-2 bg-[#141824] border border-[#232b3d] rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="font-semibold text-zinc-300 block mb-1">Background Dossier</label>
                  <textarea
                    rows={2}
                    value={formData.backgroundDossier}
                    onChange={(e) => setFormData({ ...formData, backgroundDossier: e.target.value })}
                    placeholder="e.g. Plays weekend badminton, orders chai, complains about traffic..."
                    className="w-full px-3 py-2 bg-[#141824] border border-[#232b3d] rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400 resize-none"
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Micro-Gestures & Security Settings */
            <div className="space-y-5">
              {/* Ephemeral Time-To-Live (TTL) - 5 to 10 seconds requirement */}
              <div className="p-3.5 rounded-xl bg-[#141824] border border-[#202738] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-cyan-400" />
                    <div>
                      <div className="font-semibold text-white">Ephemeral Time-To-Live (TTL)</div>
                      <div className="text-[11px] text-zinc-400">Strict countdown loop before layout view purges (5–10s)</div>
                    </div>
                  </div>
                  <div className="text-base font-mono font-bold text-cyan-300 px-2.5 py-1 rounded bg-[#1c2334] border border-[#2b354e]">
                    {settingsData.ttlSeconds}s
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-mono text-zinc-400">5s (Strict)</span>
                  <input
                    type="range"
                    min="5"
                    max="10"
                    step="1"
                    value={settingsData.ttlSeconds}
                    onChange={(e) => setSettingsData({ ...settingsData, ttlSeconds: parseInt(e.target.value, 10) })}
                    className="flex-1 accent-cyan-400 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono text-zinc-400">10s (Extended)</span>
                </div>
              </div>

              {/* Micro-Gesture Trigger Choice */}
              <div className="p-3.5 rounded-xl bg-[#141824] border border-[#202738] space-y-3">
                <div className="flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 text-cyan-400" />
                  <div>
                    <div className="font-semibold text-white">Micro-Gesture Trigger Mechanism</div>
                    <div className="text-[11px] text-zinc-400">Select how sensitive payloads are unmasked on screen</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setSettingsData({ ...settingsData, microGestureType: 'long-press' })}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      settingsData.microGestureType === 'long-press'
                        ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.12)]'
                        : 'bg-[#10141e] border-[#1d2334] text-zinc-300 hover:bg-[#161c2a]'
                    }`}
                  >
                    <div className="font-semibold">Long Press (1.5s Hold)</div>
                    <div className="text-[10px] text-zinc-400 mt-1">Requires sustained touch with visual charging ring. Highly covert.</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsData({ ...settingsData, microGestureType: 'double-tap' })}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      settingsData.microGestureType === 'double-tap'
                        ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.12)]'
                        : 'bg-[#10141e] border-[#1d2334] text-zinc-300 hover:bg-[#161c2a]'
                    }`}
                  >
                    <div className="font-semibold">Double-Tap</div>
                    <div className="text-[10px] text-zinc-400 mt-1">Instant rapid double-click trigger with haptic feedback.</div>
                  </button>
                </div>
              </div>

              {/* Secondary Password Settings */}
              <div className="p-3.5 rounded-xl bg-[#141824] border border-[#202738] space-y-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-cyan-400" />
                  <div>
                    <div className="font-semibold text-white">Secondary User-Defined Password</div>
                    <div className="text-[11px] text-zinc-400">Used inside any chat room to unlock the Real Messaging Board</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={settingsData.secondaryPasswordHash}
                    onChange={(e) => setSettingsData({ ...settingsData, secondaryPasswordHash: e.target.value })}
                    placeholder="e.g. cipher99"
                    className="flex-1 px-3 py-2 bg-[#10141e] border border-[#22293b] rounded-lg text-white font-mono text-xs focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => setSettingsData({ ...settingsData, secondaryPasswordHash: 'cipher99' })}
                    className="px-2.5 py-2 bg-[#1b2132] hover:bg-[#232c42] rounded-lg text-zinc-300 text-[11px]"
                  >
                    Reset (cipher99)
                  </button>
                </div>
              </div>

              {/* Triple-Layer PIN Authentication System Configuration */}
              <div className="p-3.5 rounded-xl bg-[#141824] border border-[#202738] space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-cyan-400" />
                  <div>
                    <div className="font-semibold text-white">Triple-Layer PIN Authentication System</div>
                    <div className="text-[11px] text-zinc-400">Three user-defined PIN configurations branching runtime into isolated layers</div>
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  {/* Decoy PIN Configuration */}
                  <div className="p-2.5 rounded-lg bg-[#0e121a] border border-[#1b2234] space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                        <span>Decoy PIN (Duress Partition)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        value={settingsData.pins.decoyPin}
                        onChange={(e) => setSettingsData({
                          ...settingsData,
                          pins: { ...settingsData.pins, decoyPin: e.target.value }
                        })}
                        className="w-24 px-2 py-1 bg-[#151c28] border border-[#27344c] rounded font-mono text-xs text-white text-center focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Decoy PIN: Bypasses the active messaging system entirely and spins up a functional decoy log of automated AI conversations built from your prompts.
                    </p>
                  </div>

                  {/* Standard PIN Configuration */}
                  <div className="p-2.5 rounded-lg bg-[#0e121a] border border-[#1b2234] space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-blue-300 flex items-center gap-1.5">
                        <span>Standard PIN (School / Regular)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        value={settingsData.pins.standardPin}
                        onChange={(e) => setSettingsData({
                          ...settingsData,
                          pins: { ...settingsData.pins, standardPin: e.target.value }
                        })}
                        className="w-24 px-2 py-1 bg-[#151c28] border border-[#27344c] rounded font-mono text-xs text-white text-center focus:outline-none focus:border-blue-400"
                      />
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Standard PIN: Opens standard chats that function like normal messaging apps without hiding text or masking content from over-the-shoulder visibility.
                    </p>
                  </div>

                  {/* Secure PIN Configuration */}
                  <div className="p-2.5 rounded-lg bg-[#0e121a] border border-[#1b2234] space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                        <span>Secure PIN (Enclave Instance)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        value={settingsData.pins.securePin}
                        onChange={(e) => setSettingsData({
                          ...settingsData,
                          pins: { ...settingsData.pins, securePin: e.target.value }
                        })}
                        className="w-24 px-2 py-1 bg-[#151c28] border border-[#27344c] rounded font-mono text-xs text-white text-center focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Secure PIN: Grants exclusive access to the real-time encrypted messaging interface with active steganographic protection and ephemeral micro-gesture controls.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Submit */}
          <div className="pt-3 border-t border-[#1c2232] flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#141824] hover:bg-[#1b2030] text-zinc-300 rounded-lg text-xs"
            >
              Cancel
            </button>

            <button
              type="submit"
              className="px-5 py-2 bg-cyan-500 hover:bg-cyan-400 text-[#07090e] font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 shadow-lg"
            >
              {saveSuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Saved!</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Save Configuration</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
