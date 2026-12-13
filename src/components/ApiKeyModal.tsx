import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, X } from 'lucide-react';
import { isDbConfigured, supabase } from '../supabaseClient.js';
import { MchatUiMode } from '../types';
import { verifyGeminiApiKey } from '../utils/geminiClientFallback';

interface ApiKeyModalProps {
  isOpen: boolean;
  userEmail: string;
  currentApiKey?: string;
  uiMode: MchatUiMode;
  onClose: () => void;
  onApiKeySaved: (newKey: string) => Promise<{ error: any }>;
}

function maskKeyPreview(key?: string): string {
  const clean = (key || '').trim();
  if (!clean) return 'No API key set';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  userEmail,
  currentApiKey,
  uiMode,
  onClose,
  onApiKeySaved,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const isDrift = uiMode === 'drift';

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setApiKeyInput('');
    setShowKey(false);
    setStatusLabel('');
    setSuccessMsg(null);
    setErrorMsg(null);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanKey = apiKeyInput.trim();
    if (!cleanKey || cleanKey.length < 8) {
      setErrorMsg('Please enter a valid Gemini API key.');
      inputRef.current?.focus();
      return;
    }

    if (cleanKey === (currentApiKey || '').trim()) {
      setErrorMsg('This is already your active Gemini API key. Paste a different key to replace it.');
      inputRef.current?.focus();
      return;
    }

    setIsSaving(true);
    try {
      setStatusLabel('Verifying new key...');
      await verifyGeminiApiKey(cleanKey);

      setStatusLabel('Replacing saved key...');
      const cleanEmail = userEmail.trim().toLowerCase();
      if (cleanEmail && isDbConfigured) {
        const { error } = await supabase
          .from('profiles')
          .update({ gemini_api_key: cleanKey })
          .ilike('email', cleanEmail);

        if (error) {
          const msg = String(error.message || '').toLowerCase();
          const isIgnorableSchemaOrRls =
            error.code === 'PGRST204' ||
            error.code === '42703' ||
            msg.includes('gemini_api_key') ||
            msg.includes('schema cache');
          if (!isIgnorableSchemaOrRls) {
            console.warn('Profile API key update warning (saving in account vault):', error.message);
          }
        }
      }

      const vaultResult = await onApiKeySaved(cleanKey);
      if (vaultResult?.error) {
        const errMessage =
          vaultResult.error?.message || 'Could not persist the new API key to your account vault.';
        setErrorMsg(`Replaced locally, but Supabase sync failed: ${errMessage}`);
        return;
      }

      setApiKeyInput('');
      setSuccessMsg(`Key verified and replaced (${maskKeyPreview(cleanKey)}).`);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onClose();
      }, 750);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to verify or update Gemini API key.');
    } finally {
      setIsSaving(false);
      setStatusLabel('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
    >
      <div
        className={`w-full max-w-md rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5 border ${
          isDrift
            ? 'bg-[#191512] border-[#332a24] text-[#f2ebe4] font-drift-body'
            : 'bg-[#121620] border-white/15 text-slate-100'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isDrift
                  ? 'bg-[#261a14] border-[#d4532b]/40 text-[#d4532b]'
                  : 'bg-purple-500/15 border-purple-400/30 text-purple-300'
              }`}
            >
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="api-key-modal-title"
                className={`text-base sm:text-lg font-bold ${
                  isDrift ? 'font-drift-display text-[#f6f0ea]' : 'text-white'
                }`}
              >
                Change Gemini API Key
              </h2>
              <p
                className={`text-xs mt-0.5 ${
                  isDrift ? 'text-[#9c8f84]' : 'text-slate-400'
                }`}
              >
                Verified live and saved to your account for LLM masking, reveal rules, and camouflage
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className={`min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center cursor-pointer ${
              isDrift
                ? 'hover:bg-[#241e1a] text-[#9c8f84] hover:text-[#f6f0ea]'
                : 'hover:bg-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs ${
            isDrift
              ? 'bg-[#120f0d] border-[#2d2621]'
              : 'bg-[#0b0d13] border-white/10'
          }`}
        >
          <span className={isDrift ? 'text-[#9c8f84]' : 'text-slate-400'}>Active Key</span>
          <span
            className={`font-mono font-medium ${
              isDrift ? 'text-[#e8dfd6]' : 'text-slate-200'
            }`}
          >
            {maskKeyPreview(currentApiKey)}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="change-gemini-api-key"
              className={`block text-xs font-medium ${
                isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
              }`}
            >
              New Gemini API Key
            </label>
            <div className="relative">
              <KeyRound
                className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isDrift ? 'text-[#7d7066]' : 'text-slate-500'
                }`}
              />
              <input
                ref={inputRef}
                id="change-gemini-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                  if (successMsg) setSuccessMsg(null);
                }}
                disabled={isSaving}
                placeholder="Paste your new Gemini API key (AIza...)"
                autoComplete="off"
                className={`w-full min-h-[44px] pl-10 pr-11 py-2 rounded-xl border text-sm font-mono focus:outline-none ${
                  isDrift
                    ? 'bg-[#120f0d] border-[#2f2722] focus:border-[#d4532b] text-[#f6f0ea] placeholder-[#6c6057]'
                    : 'bg-[#090b10] border-white/10 focus:border-purple-400 text-white placeholder-slate-500'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg cursor-pointer ${
                  isDrift
                    ? 'text-[#9c8f84] hover:text-[#f6f0ea]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isDrift
                  ? 'border-[#332a24] bg-[#14110f] text-[#cbbeb3] hover:text-[#f6f0ea]'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
              }`}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
                isDrift ? 'bg-[#d4532b] hover:bg-[#e15e35]' : 'bg-[#3b1d6e] hover:bg-[#4b278a]'
              }`}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{statusLabel || 'Saving...'}</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Verify &amp; Replace Key</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
