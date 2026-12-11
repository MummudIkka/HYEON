import React, { useEffect, useState } from 'react';
import {
  Calculator,
  CloudSun,
  Gamepad2,
  Loader2,
  Shield,
  ShieldOff,
  Sparkles,
  X,
} from 'lucide-react';

import { ControlsHideRuleConfig } from '../types';

interface SecurityCamouflageModalProps {
  isOpen: boolean;
  isCamouflageActive: boolean;
  userApiKey?: string;
  controlsHideRule?: ControlsHideRuleConfig;
  onSaveControlsRule?: (rule: ControlsHideRuleConfig) => void;
  onClose: () => void;
  onActivated: (html: string, promptUsed: string) => void;
  onDisabled: () => void;
}

const PRESETS = [
  {
    id: 'pacman',
    label: 'Playable Pacman Arcade',
    unlockHint: 'Unlock: Double-tap Pacman',
    icon: Gamepad2,
    prompt:
      'The message app should act like a playable Pacman arcade game with an HTML5 Canvas maze, collectible dots, moving colorful ghosts, score counter, and arrow-key plus mobile touch D-pad controls. The message screen opens only when Pacman is double-tapped (two quick clicks or taps on Pacman on the canvas).',
  },
  {
    id: 'calculator',
    label: 'Working Calculator',
    unlockHint: 'Unlock: Type 1337 and press =',
    icon: Calculator,
    prompt:
      'The message app should act like a sleek, fully functional dark-mode calculator with working arithmetic (+, -, *, /, decimal, clear, backspace, and expression display). The message screen opens only when the user types 1337 and presses the = button.',
  },
  {
    id: 'weather',
    label: 'Live Weather Dashboard',
    unlockHint: 'Unlock: Triple-tap the temperature number',
    icon: CloudSun,
    prompt:
      'The message app should act like a realistic dark-mode live weather dashboard showing a large current temperature number (72°F), hourly forecast cards, humidity, wind speed, UV index, and city selector. The message screen opens only when the main temperature number is triple-tapped (three quick clicks or taps).',
  },
];

export const SecurityCamouflageModal: React.FC<SecurityCamouflageModalProps> = ({
  isOpen,
  isCamouflageActive,
  userApiKey,
  controlsHideRule,
  onSaveControlsRule,
  onClose,
  onActivated,
  onDisabled,
}) => {
  const [prompt, setPrompt] = useState<string>(
    () => localStorage.getItem('mchat_camouflage_prompt') || ''
  );
  const [controlsPrompt, setControlsPrompt] = useState<string>(
    () => controlsHideRule?.prompt || ''
  );
  const [isUpdatingControls, setIsUpdatingControls] = useState(false);
  const [controlsMessage, setControlsMessage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPrompt(localStorage.getItem('mchat_camouflage_prompt') || '');
      setControlsPrompt(controlsHideRule?.prompt || '');
      setErrorMsg(null);
      setControlsMessage(null);
    }
  }, [isOpen, controlsHideRule?.prompt]);

  if (!isOpen) return null;

  const handleGenerateAndActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setErrorMsg('Please describe your desired disguise and secret unlock trigger.');
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const response = await fetch('/api/gemini/generate-camouflage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          userApiKey: userApiKey?.trim() || undefined,
        }),
      });

      const rawText = await response.text();
      let json: any = null;
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error(
          `Server returned non-JSON response (HTTP ${response.status}). Please try again.`
        );
      }

      if (!response.ok || !json?.html) {
        throw new Error(json?.error || `Generation failed (HTTP ${response.status}).`);
      }

      localStorage.setItem('mchat_camouflage_prompt', cleanPrompt);
      localStorage.setItem('mchat_custom_camouflage_html', json.html);
      localStorage.setItem('mchat_camouflage_active', 'true');

      onActivated(json.html, cleanPrompt);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate security camouflage protocol.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDisable = () => {
    localStorage.setItem('mchat_camouflage_active', 'false');
    setErrorMsg(null);
    onDisabled();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-camouflage-title"
    >
      <div className="w-full max-w-xl bg-[#121620] border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="security-camouflage-title"
                className="text-base sm:text-lg font-bold text-white"
              >
                Security Camouflage Protocol
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                AI Camouflage Engine — disguise Mchat behind any interactive app
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#0b0d13] border border-white/10 text-xs">
          <span className="text-slate-400">Protocol Status</span>
          <span
            className={`font-mono font-semibold ${
              isCamouflageActive ? 'text-emerald-300' : 'text-slate-400'
            }`}
          >
            {isCamouflageActive ? 'ACTIVE & ARMED' : 'DISABLED'}
          </span>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-300">
            One-Click Instant Presets
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {PRESETS.map((preset) => {
              const Icon = preset.icon;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setPrompt(preset.prompt);
                    setErrorMsg(null);
                  }}
                  className="p-3 rounded-xl bg-[#0b0d13] hover:bg-white/5 border border-white/10 hover:border-purple-400/50 text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Icon className="w-4 h-4 text-purple-300 shrink-0" />
                    <span className="truncate">{preset.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {preset.unlockHint}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleGenerateAndActivate} className="space-y-4">
          <div>
            <label
              htmlFor="camouflage-prompt"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Custom Disguise &amp; Secret Unlock Trigger
            </label>
            <textarea
              id="camouflage-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={isGenerating}
              placeholder="The message app should act like a playable Pacman arcade game where the message screen opens only when Pacman is double-tapped."
              className="w-full p-3.5 rounded-xl bg-[#0b0d13] border border-white/10 focus:border-purple-400 focus:outline-none text-xs sm:text-sm text-white placeholder-slate-500 resize-y"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/75 border border-rose-500/40 text-rose-200 text-xs">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            {isCamouflageActive && (
              <button
                type="button"
                onClick={handleDisable}
                disabled={isGenerating}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ShieldOff className="w-4 h-4" />
                <span>Disable Camouflage</span>
              </button>
            )}

            <button
              type="submit"
              disabled={isGenerating}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#3b1d6e] hover:bg-[#4b278a] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating Protocol...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate &amp; Activate Protocol</span>
                </>
              )}
            </button>
          </div>
        </form>

        {controlsHideRule && onSaveControlsRule && (
          <div className="pt-4 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">
                Hidden Buttons Rule (Reveal Rule &amp; Camouflage)
              </span>
              <span className="text-[11px] font-mono text-purple-300 truncate max-w-[230px]">
                {controlsHideRule.summary}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={controlsPrompt}
                onChange={(e) => setControlsPrompt(e.target.value)}
                disabled={isUpdatingControls || isGenerating}
                placeholder="e.g., Hide until I click Mchat 3 times, or keep visible"
                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0b0d13] border border-white/10 focus:border-purple-400 focus:outline-none text-xs text-white placeholder-slate-500"
              />
              <button
                type="button"
                disabled={isUpdatingControls || isGenerating || !controlsPrompt.trim()}
                onClick={async () => {
                  setIsUpdatingControls(true);
                  setControlsMessage(null);
                  try {
                    const res = await fetch('/api/gemini/parse-controls-rule', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        prompt: controlsPrompt.trim(),
                        userApiKey: userApiKey?.trim() || undefined,
                      }),
                    });
                    const rawText = await res.text();
                    let json: any = null;
                    try {
                      json = JSON.parse(rawText);
                    } catch {
                      throw new Error(`Rule update failed (HTTP ${res.status}).`);
                    }
                    if (!res.ok || !json?.rule) {
                      throw new Error(json?.error || 'Could not update button visibility rule.');
                    }
                    onSaveControlsRule(json.rule as ControlsHideRuleConfig);
                    setControlsMessage(`Updated: ${json.rule.summary}`);
                  } catch (err: any) {
                    setControlsMessage(err?.message || 'Failed to update rule.');
                  } finally {
                    setIsUpdatingControls(false);
                  }
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-45 text-xs font-semibold text-white shrink-0 cursor-pointer"
              >
                {isUpdatingControls ? 'Saving...' : 'Update Rule'}
              </button>
            </div>
            {controlsMessage && (
              <p className="text-[11px] text-purple-300">{controlsMessage}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
