import React, { useEffect, useState } from 'react';
import {
  Clock,
  Hand,
  Heart,
  Loader2,
  MousePointerClick,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { DEFAULT_REVEAL_RULE, RevealRuleConfig } from '../types';

interface RevealRuleModalProps {
  isOpen: boolean;
  currentRule: RevealRuleConfig;
  userApiKey?: string;
  onClose: () => void;
  onSaveRule: (rule: RevealRuleConfig) => void;
}

const REVEAL_PRESETS = [
  {
    id: 'click3',
    label: 'Click 3× to View',
    hint: 'Secret opens on 3rd tap',
    icon: MousePointerClick,
    prompt: 'The message can be viewed after I click the message 3 times',
  },
  {
    id: 'like',
    label: 'Like (❤️) to View',
    hint: 'Real message appears when liked',
    icon: Heart,
    prompt: 'When I like the message the real message appears',
  },
  {
    id: 'hold',
    label: 'Hold 1.2s to View',
    hint: 'Press & hold bubble to unlock',
    icon: Hand,
    prompt: 'Hold the message down for 1.2 seconds to reveal the secret message',
  },
  {
    id: 'timestamp',
    label: 'Double-Tap Time',
    hint: 'Tap message timestamp 2×',
    icon: Clock,
    prompt: 'The secret message opens only when I click the message timestamp 2 times',
  },
];

export const RevealRuleModal: React.FC<RevealRuleModalProps> = ({
  isOpen,
  currentRule,
  userApiKey,
  onClose,
  onSaveRule,
}) => {
  const [prompt, setPrompt] = useState<string>(() =>
    currentRule.prompt === DEFAULT_REVEAL_RULE.prompt ? '' : currentRule.prompt
  );
  const [isApplying, setIsApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPrompt(currentRule.prompt === DEFAULT_REVEAL_RULE.prompt ? '' : currentRule.prompt);
      setErrorMsg(null);
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 20);
    }
  }, [isOpen, currentRule.prompt]);

  if (!isOpen) return null;

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setErrorMsg('Please describe how you want to open or view secret messages.');
      return;
    }

    setErrorMsg(null);
    setIsApplying(true);

    try {
      const response = await fetch('/api/gemini/parse-reveal-rule', {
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

      if (!response.ok || !json?.rule) {
        throw new Error(json?.error || `Failed to configure rule (HTTP ${response.status}).`);
      }

      const nextRule = json.rule as RevealRuleConfig;
      localStorage.setItem('mchat_reveal_rule', JSON.stringify(nextRule));
      onSaveRule(nextRule);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not apply custom message reveal rule.');
    } finally {
      setIsApplying(false);
    }
  };

  const handleResetDefault = () => {
    localStorage.setItem('mchat_reveal_rule', JSON.stringify(DEFAULT_REVEAL_RULE));
    setPrompt('');
    setErrorMsg(null);
    onSaveRule(DEFAULT_REVEAL_RULE);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reveal-rule-modal-title"
    >
      <div
        className="w-full max-w-xl bg-[#121620] border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5 max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0">
              <MousePointerClick className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="reveal-rule-modal-title"
                className="text-base sm:text-lg font-bold text-white"
              >
                Message Reveal Trigger
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Prompt how hidden secrets should open inside your chat bubbles
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isApplying}
            aria-label="Close modal"
            className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-[#0b0d13] border border-white/10 text-xs flex items-center justify-between gap-2">
          <span className="text-slate-400 shrink-0">Active Rule:</span>
          <span className="font-mono text-purple-300 truncate">{currentRule.summary}</span>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-300">Quick Reveal Presets</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {REVEAL_PRESETS.map((preset) => {
              const Icon = preset.icon;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isApplying}
                  onClick={() => {
                    setPrompt(preset.prompt);
                    setErrorMsg(null);
                  }}
                  className="p-3 rounded-xl bg-[#0b0d13] hover:bg-white/5 border border-white/10 hover:border-purple-400/50 text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Icon className="w-4 h-4 text-purple-300 shrink-0" />
                    <span>{preset.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{preset.hint}</p>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleApply} className="space-y-4">
          <div>
            <label
              htmlFor="reveal-rule-prompt"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Describe How to View Real Messages
            </label>
            <textarea
              ref={textareaRef}
              id="reveal-rule-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={isApplying}
              placeholder="e.g., The message can be viewed after I click the message 3 times, or when I like the message the real message appears."
              className="w-full p-3.5 rounded-xl bg-[#0b0d13] border border-white/10 focus:border-purple-400 focus:outline-none text-xs sm:text-sm text-white placeholder-slate-500 resize-y"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/75 border border-rose-500/40 text-rose-200 text-xs">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleResetDefault}
              disabled={isApplying}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default (1-Tap)</span>
            </button>

            <button
              type="submit"
              disabled={isApplying}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#3b1d6e] hover:bg-[#4b278a] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              {isApplying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Configuring Rule...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Apply Reveal Rule</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
