import React, { useState } from 'react';
import { 
  Lock, 
  Shield, 
  KeyRound, 
  Fingerprint, 
  ArrowRight, 
  Eye, 
  EyeOff, 
  Sparkles,
  GraduationCap,
  ShieldCheck,
  CheckCircle2,
  Info
} from 'lucide-react';
import { TriplePinConfig, AuthRoutingProfile } from '../types';
import { 
  duress_partition_text, 
  standard_partition_text, 
  secure_enclave_text 
} from '../constants/partitionDescriptions';

interface LockScreenProps {
  onAuthenticate: (partition: Exclude<AuthRoutingProfile, 'locked'>) => void;
  pins: TriplePinConfig;
  lastPurgeInfo?: { timestamp: number | null; purgedBytes: number };
}

export const LockScreen: React.FC<LockScreenProps> = ({ 
  onAuthenticate, 
  pins,
  lastPurgeInfo 
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [useTextMode, setUseTextMode] = useState(false);
  const [textPassword, setTextPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [routedPartition, setRoutedPartition] = useState<string | null>(null);

  const evaluatePin = (candidatePin: string) => {
    if (candidatePin === pins.decoyPin) {
      setRoutedPartition('Decoy Partition');
      setTimeout(() => onAuthenticate('decoy'), 200);
      return true;
    }
    if (candidatePin === pins.standardPin) {
      setRoutedPartition('Standard Partition');
      setTimeout(() => onAuthenticate('standard'), 200);
      return true;
    }
    if (candidatePin === pins.securePin) {
      setRoutedPartition('Secure Enclave');
      setTimeout(() => onAuthenticate('secure'), 200);
      return true;
    }
    return false;
  };

  const handleKeyPress = (num: string) => {
    if (pin.length < 6) {
      const nextPin = pin + num;
      setPin(nextPin);
      setError(false);

      // Check against all three distinct PIN routes
      const matched = evaluatePin(nextPin);

      if (!matched && nextPin.length >= 4) {
        // If length matches any PIN length and no match, show invalid
        const maxLen = Math.max(pins.decoyPin.length, pins.standardPin.length, pins.securePin.length);
        if (nextPin.length >= maxLen) {
          setError(true);
          setTimeout(() => {
            setPin('');
            setError(false);
          }, 800);
        }
      }
    }
  };

  const handleBackspace = () => {
    setPin(prev => prev.slice(0, -1));
    setError(false);
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = textPassword.trim();
    if (!evaluatePin(candidate)) {
      if (candidate.toLowerCase() === 'decoy') onAuthenticate('decoy');
      else if (candidate.toLowerCase() === 'standard') onAuthenticate('standard');
      else if (candidate.toLowerCase() === 'secure') onAuthenticate('secure');
      else {
        setError(true);
        setTimeout(() => setError(false), 800);
      }
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#07080b] flex flex-col items-center justify-between p-4 sm:p-6 select-none relative overflow-y-auto">
      {/* Subtle background ambient grid */}
      <div 
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Top Protocol Status & Memory Purge Notification */}
      <div className="w-full max-w-xl flex flex-col sm:flex-row items-center justify-between gap-2 z-10 pt-2">
        <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
          <Shield className="w-3.5 h-3.5 text-cyan-400" />
          <span>MCHAT // TRIPLE-LAYER PIN ROUTING GATEWAY</span>
        </div>

        {lastPurgeInfo?.timestamp && (
          <div className="text-[11px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3" />
            <span>ENCLAVE RAM WIPED ({lastPurgeInfo.purgedBytes} BYTES PURGED)</span>
          </div>
        )}
      </div>

      {/* Center Auth Card */}
      <div className="w-full max-w-sm flex flex-col items-center text-center z-10 my-auto py-4">
        <div className="w-14 h-14 rounded-2xl bg-[#11131a] border border-[#212634] flex items-center justify-center mb-4 shadow-2xl relative group">
          <div className="absolute inset-0 rounded-2xl bg-cyan-500/10 blur-xl opacity-50 group-hover:opacity-100 transition-opacity" />
          <Lock className="w-6 h-6 text-cyan-400 relative z-10" />
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-white mb-1">
          Triple-Layer Authentication
        </h1>
        <p className="text-xs text-zinc-400 mb-6 max-w-xs leading-relaxed">
          Input your PIN configuration to branch into Decoy, Standard, or Secure Enclave view.
        </p>

        {routedPartition && (
          <div className="mb-4 px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono animate-pulse">
            Routing to {routedPartition}...
          </div>
        )}

        {!useTextMode ? (
          <>
            {/* PIN Indicator Dots */}
            <div className={`flex items-center justify-center gap-3 mb-6 transition-transform duration-150 ${error ? 'animate-shake' : ''}`}>
              {[0, 1, 2, 3].map((idx) => {
                const filled = pin.length > idx;
                return (
                  <div
                    key={idx}
                    className={`w-3.5 h-3.5 rounded-full transition-all duration-200 ${
                      error
                        ? 'bg-rose-500 border border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.5)]'
                        : filled
                        ? 'bg-cyan-400 border border-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.5)] scale-110'
                        : 'bg-[#151821] border border-[#282f42]'
                    }`}
                  />
                );
              })}
            </div>

            {error && (
              <p className="text-xs text-rose-400 mb-3 font-mono">
                PIN unassigned. Enter Decoy ({pins.decoyPin}), Standard ({pins.standardPin}), or Secure ({pins.securePin}).
              </p>
            )}

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2.5 w-full mb-5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  onClick={() => handleKeyPress(digit)}
                  className="h-12 rounded-xl bg-[#10131b] border border-[#1e2330] hover:bg-[#181c28] hover:border-cyan-500/30 text-lg font-medium text-white transition-all active:scale-95 flex items-center justify-center shadow-sm"
                >
                  {digit}
                </button>
              ))}
              <button
                onClick={() => setUseTextMode(true)}
                className="h-12 rounded-xl bg-[#0e1118] border border-[#1a1f2b] hover:bg-[#141822] text-xs font-mono text-zinc-400 hover:text-cyan-400 transition-all flex flex-col items-center justify-center"
                title="Switch to Keyboard Entry"
              >
                <span className="text-[10px]">TEXT PIN</span>
              </button>
              <button
                onClick={() => handleKeyPress('0')}
                className="h-12 rounded-xl bg-[#10131b] border border-[#1e2330] hover:bg-[#181c28] hover:border-cyan-500/30 text-lg font-medium text-white transition-all active:scale-95 flex items-center justify-center shadow-sm"
              >
                0
              </button>
              <button
                onClick={handleBackspace}
                className="h-12 rounded-xl bg-[#0e1118] border border-[#1a1f2b] hover:bg-[#141822] text-xs font-mono text-zinc-400 hover:text-rose-400 transition-all flex items-center justify-center"
              >
                DEL
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleTextSubmit} className="w-full mb-5 space-y-3">
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={textPassword}
                onChange={(e) => setTextPassword(e.target.value)}
                placeholder="Enter PIN (e.g. 0429, 1234, 9999)"
                className="w-full px-4 py-2.5 bg-[#10131b] border border-[#212634] rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-500/50"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {error && (
              <p className="text-xs text-rose-400 font-mono">
                Unknown PIN configuration.
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 font-medium rounded-xl text-xs transition-all flex items-center justify-center gap-2"
            >
              <span>Route & Authenticate</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            
            <button
              type="button"
              onClick={() => setUseTextMode(false)}
              className="text-[11px] text-zinc-400 hover:text-zinc-200"
            >
              Back to Numeric Keypad
            </button>
          </form>
        )}

        {/* Partition Routing Guide & Direct Demo Quick Triggers */}
        <div className="w-full space-y-2 pt-2 border-t border-[#171c26]">
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block text-left">
            Direct Partition Routing Gateway
          </span>

          {/* Decoy PIN Trigger */}
          <button
            onClick={() => {
              setPin(pins.decoyPin);
              evaluatePin(pins.decoyPin);
            }}
            className="w-full p-2.5 rounded-xl bg-[#10141e] hover:bg-[#161c2b] border border-[#1e2536] text-left transition-all group"
          >
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 font-semibold text-xs text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Decoy PIN ({pins.decoyPin})</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 group-hover:text-amber-300">
                Route →
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-tight">
              {duress_partition_text}
            </p>
          </button>

          {/* Standard PIN Trigger */}
          <button
            onClick={() => {
              setPin(pins.standardPin);
              evaluatePin(pins.standardPin);
            }}
            className="w-full p-2.5 rounded-xl bg-[#10141e] hover:bg-[#161c2b] border border-[#1e2536] text-left transition-all group"
          >
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 font-semibold text-xs text-blue-300">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Standard PIN ({pins.standardPin})</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 group-hover:text-blue-300">
                Route →
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-tight">
              {standard_partition_text}
            </p>
          </button>

          {/* Secure PIN Trigger */}
          <button
            onClick={() => {
              setPin(pins.securePin);
              evaluatePin(pins.securePin);
            }}
            className="w-full p-2.5 rounded-xl bg-[#10141e] hover:bg-[#161c2b] border border-[#1e2536] text-left transition-all group"
          >
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 font-semibold text-xs text-cyan-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Secure PIN ({pins.securePin})</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 group-hover:text-cyan-300">
                Route →
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-tight">
              {secure_enclave_text}
            </p>
          </button>
        </div>
      </div>

      {/* Footer Info */}
      <div className="w-full max-w-xl flex items-center justify-between text-[10px] text-zinc-600 font-mono z-10 pt-2 border-t border-[#131620]">
        <span>ISOLATED ROUTING KERNEL</span>
        <span>VOLATILE RAM PURGE ON SECURE EXIT</span>
      </div>
    </div>
  );
};
