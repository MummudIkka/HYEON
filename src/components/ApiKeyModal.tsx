import React from 'react';
import { X, Sparkles, CheckCircle2, Shield, ExternalLink, Cpu } from 'lucide-react';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  geminiConfigured: boolean;
  model: string;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  geminiConfigured,
  model,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-lg bg-[#0f121a] border border-[#212738] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-[#1c2232] flex items-center justify-between bg-[#131722]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-white">LLM Engine & Free Tier Configuration</h3>
              <p className="text-[11px] text-zinc-400">Powering hyperrealistic cover generation natively on the free tier</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1f2536] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status banner */}
        <div className="p-4 bg-[#0a0d14] border-b border-[#181f2d] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <div className={`w-2.5 h-2.5 rounded-full ${geminiConfigured ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' : 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]'}`} />
            <span className="font-medium text-white">
              {geminiConfigured ? 'Gemini 3.8 Flash Server Active' : 'Hybrid Linguistic Engine Active'}
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-400 bg-[#161c2b] px-2 py-0.5 rounded border border-[#232b3d]">
            {model}
          </span>
        </div>

        {/* Content Instructions */}
        <div className="p-5 space-y-4 text-xs">
          <div className="space-y-2.5 text-zinc-300 leading-relaxed">
            <p>
              The Mchat Steganographic Protocol translates secret payload conversational weight into hyperrealistic ordinary chat covers using Google's modern <strong className="text-white">Gemini 3.8 Flash</strong> on the free tier.
            </p>

            <div className="p-3 rounded-xl bg-[#141824] border border-[#21283a] space-y-2">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <span>How the Free API Key Works in AI Studio:</span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-zinc-400 text-[11px]">
                <li>
                  <strong className="text-zinc-200">Zero Cost / Free Tier:</strong> Google AI Studio provides free tier API access for Gemini Flash models.
                </li>
                <li>
                  <strong className="text-zinc-200">Settings &gt; Secrets:</strong> The API key is securely injected server-side via <code className="text-cyan-300 font-mono">GEMINI_API_KEY</code>. It is never exposed to client browsers.
                </li>
                <li>
                  <strong className="text-zinc-200">Built-in Resilient Fallback:</strong> Even without an external key, our server and client provide an in-character deterministic linguistic synthesizer matching Rahul's Bangalore sports persona.
                </li>
              </ol>
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Zero Browser Key Leakage</span>
              </div>
              <p className="text-[11px] text-emerald-200/90 leading-relaxed">
                All requests to Gemini are executed through the internal backend route <code className="font-mono bg-emerald-950/60 px-1 py-0.2 rounded text-emerald-300">/api/gemini/generate-cover</code>. No API keys ever cross the client interface.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#1c2232] bg-[#11141e] flex items-center justify-between text-[11px] text-zinc-400 font-mono">
          <span>FREE TIER SPECIFICATION: GEMINI 3.8 FLASH</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-[#080a10] font-semibold rounded-lg transition-colors text-xs"
          >
            Understood
          </button>
        </div>
      </div>
    </div>
  );
};
