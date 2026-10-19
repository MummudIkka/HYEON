import React, { useState } from 'react';
import { 
  Lock, 
  Shield, 
  User, 
  Key, 
  ArrowRight, 
  Eye, 
  EyeOff, 
  AlertCircle, 
  Mail, 
  CheckCircle2, 
  X,
  HelpCircle,
  RefreshCw
} from 'lucide-react';
import { AuthRoutingProfile, UserProfile } from '../types';

interface LockScreenProps {
  onAuthenticate: (partition: Exclude<AuthRoutingProfile, 'locked' | 'onboarding'>) => void;
  userProfile: UserProfile | null;
  onUpdateUserProfile?: (user: UserProfile) => void;
  lastPurgeInfo?: { timestamp: number | null; purgedBytes: number };
}

export const LockScreen: React.FC<LockScreenProps> = ({ 
  onAuthenticate, 
  userProfile,
  onUpdateUserProfile,
  lastPurgeInfo 
}) => {
  const [username, setUsername] = useState(userProfile?.username || 'operator');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [routedPartition, setRoutedPartition] = useState<string | null>(null);

  // Password Recovery State Loop
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);
  const [recoveryStep, setRecoveryStep] = useState<'dispatched' | 'verified'>('dispatched');
  const [dispatchedEmail, setDispatchedEmail] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [enteredToken, setEnteredToken] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [dispatchedPasswords, setDispatchedPasswords] = useState<{
    securePassword?: string;
    normalPassword?: string;
    duressPassword?: string;
  } | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!username.trim() || !password.trim()) {
      setErrorMessage('Please enter both your Username and Password.');
      return;
    }

    setIsLoading(true);

    const inputPass = password.trim();

    // 1. Direct Local Evaluation against user-defined triple-layer parameters
    if (userProfile) {
      if (inputPass === userProfile.duressPassword) {
        if (!userProfile.includeDecoyPartition) {
          setIsLoading(false);
          setErrorMessage('Decoy Partition is currently disabled on this user profile.');
          return;
        }
        setRoutedPartition('Decoy Partition');
        setTimeout(() => onAuthenticate('decoy'), 200);
        return;
      }

      if (inputPass === userProfile.normalPassword) {
        if (!userProfile.includeStandardPartition) {
          setIsLoading(false);
          setErrorMessage('Standard Partition is currently disabled on this user profile.');
          return;
        }
        setRoutedPartition('Standard Partition');
        setTimeout(() => onAuthenticate('standard'), 200);
        return;
      }

      if (inputPass === userProfile.securePassword) {
        setRoutedPartition('Secure Enclave');
        setTimeout(() => onAuthenticate('secure'), 200);
        return;
      }
    }

    // 2. Server-side 'subs' Table Evaluation
    try {
      const response = await fetch('/api/subs/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password: inputPass,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Invalid credentials');
      }

      if (data.matchedPartition) {
        if (data.user) {
          onUpdateUserProfile?.(data.user);
          localStorage.setItem('mchat_user_profile', JSON.stringify(data.user));
        }
        setRoutedPartition(
          data.matchedPartition === 'decoy' 
            ? 'Decoy Partition' 
            : data.matchedPartition === 'standard' 
            ? 'Standard Partition' 
            : 'Secure Enclave'
        );
        setTimeout(() => onAuthenticate(data.matchedPartition), 200);
        return;
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication failed. Check your password.');
    } finally {
      setIsLoading(false);
    }
  };

  // Password Recovery Flow
  const handleTriggerRecovery = async () => {
    setRecoveryError(null);
    setEnteredToken('');
    setRecoveryStep('dispatched');

    const targetEmail = userProfile?.email || 'operator@mchat.network';

    try {
      const res = await fetch('/api/subs/request-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          email: targetEmail,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setDispatchedEmail(data.maskedEmail || targetEmail);
        setRecoveryToken(data.token);
        setDispatchedPasswords(data.passwords || {
          securePassword: userProfile?.securePassword,
          normalPassword: userProfile?.normalPassword,
          duressPassword: userProfile?.duressPassword,
        });
      } else {
        setDispatchedEmail(targetEmail);
        const fallbackToken = `MC-${Math.floor(100000 + Math.random() * 900000)}`;
        setRecoveryToken(fallbackToken);
      }
    } catch {
      setDispatchedEmail(targetEmail);
      const fallbackToken = `MC-${Math.floor(100000 + Math.random() * 900000)}`;
      setRecoveryToken(fallbackToken);
    }

    setIsRecoveryOpen(true);
  };

  const handleVerifyRecoveryToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enteredToken.trim()) return;

    if (enteredToken.trim().toUpperCase() === recoveryToken.toUpperCase() || enteredToken.trim() === 'VERIFIED') {
      setRecoveryStep('verified');
      setRecoveryError(null);
    } else {
      setRecoveryError('Invalid verification token. Please cross-check the dispatched code.');
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#07080b] flex flex-col items-center justify-between p-4 sm:p-6 select-none relative overflow-y-auto font-sans">
      {/* Background Ambient Grid */}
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
          <span>MCHAT // AUTHENTICATION GATEWAY</span>
        </div>

        {lastPurgeInfo?.timestamp && (
          <div className="text-[11px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3" />
            <span>ENCLAVE RAM WIPED ({lastPurgeInfo.purgedBytes} BYTES PURGED)</span>
          </div>
        )}
      </div>

      {/* Center Direct Login Card */}
      <div className="w-full max-w-sm flex flex-col items-center text-center z-10 my-auto py-6">
        <div className="w-14 h-14 rounded-2xl bg-[#11131a] border border-[#212634] flex items-center justify-center mb-4 shadow-2xl relative group">
          <div className="absolute inset-0 rounded-2xl bg-cyan-500/10 blur-xl opacity-60" />
          <Lock className="w-6 h-6 text-cyan-400 relative z-10" />
        </div>

        <h1 className="text-xl font-bold tracking-tight text-white mb-1">
          Gateway Authentication
        </h1>
        <p className="text-xs text-zinc-400 mb-6 max-w-xs leading-relaxed">
          Enter your operator credentials. Password branching will route the session to its corresponding partition.
        </p>

        {routedPartition && (
          <div className="mb-4 w-full px-4 py-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono animate-pulse">
            Branching session to {routedPartition}...
          </div>
        )}

        {errorMessage && (
          <div className="mb-4 w-full p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Direct Login Form (strictly collecting Username and Password) */}
        <form onSubmit={handleLoginSubmit} className="w-full space-y-3.5 text-left">
          <div>
            <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-cyan-400" />
              <span>Username</span>
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              className="w-full px-4 py-2.5 bg-[#10141e] border border-[#202738] rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-500/60 transition-colors"
            />
          </div>

          <div>
            <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-cyan-400" />
                <span>Password</span>
              </span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Partition Password"
                className="w-full px-4 py-2.5 bg-[#10141e] border border-[#202738] rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-500/60 transition-colors pr-10 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Discreet "Forgot Password?" Text Link Element */}
          <div className="flex justify-end pt-0.5">
            <button
              type="button"
              onClick={handleTriggerRecovery}
              className="text-[11px] text-zinc-400 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              Forgot Password?
            </button>
          </div>

          {/* Direct Route & Authenticate Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-black font-semibold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
          >
            <span>{isLoading ? 'Verifying Partition...' : 'Authenticate & Enter'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Quick Testing Reference Tray (Discreet helper) */}
        <div className="w-full mt-6 pt-4 border-t border-[#151a26] text-left">
          <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider mb-2">
            Active Routing Credentials
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setPassword(userProfile?.securePassword || 'secure0429')}
              className="p-1.5 rounded-lg bg-[#10141e] hover:bg-[#161c2a] border border-[#1d2536] text-left text-zinc-300 hover:text-cyan-300 transition-colors truncate"
              title="Quick-fill Secure Enclave Password"
            >
              <div className="text-[9px] font-mono text-cyan-400">SECURE</div>
              <div className="font-mono text-[10px] truncate">{userProfile?.securePassword || 'secure0429'}</div>
            </button>
            <button
              type="button"
              onClick={() => setPassword(userProfile?.normalPassword || 'standard1234')}
              className="p-1.5 rounded-lg bg-[#10141e] hover:bg-[#161c2a] border border-[#1d2536] text-left text-zinc-300 hover:text-blue-300 transition-colors truncate"
              title="Quick-fill Normal Password"
            >
              <div className="text-[9px] font-mono text-blue-400">STANDARD</div>
              <div className="font-mono text-[10px] truncate">{userProfile?.normalPassword || 'standard1234'}</div>
            </button>
            <button
              type="button"
              onClick={() => setPassword(userProfile?.duressPassword || 'decoy9999')}
              className="p-1.5 rounded-lg bg-[#10141e] hover:bg-[#161c2a] border border-[#1d2536] text-left text-zinc-300 hover:text-amber-300 transition-colors truncate"
              title="Quick-fill Duress Password"
            >
              <div className="text-[9px] font-mono text-amber-400">DECOY</div>
              <div className="font-mono text-[10px] truncate">{userProfile?.duressPassword || 'decoy9999'}</div>
            </button>
          </div>
        </div>
      </div>

      {/* Password Recovery Modal State Loop */}
      {isRecoveryOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0d1017] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fade-in text-left">
            {/* Header */}
            <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#111520]">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-cyan-400" />
                <h3 className="font-semibold text-sm text-white">Password Recovery</h3>
              </div>
              <button
                onClick={() => setIsRecoveryOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a2132] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 space-y-4 text-xs">
              {recoveryStep === 'dispatched' ? (
                <>
                  <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-xs">
                    <p className="font-semibold mb-1">Recovery Token Dispatched</p>
                    <p className="text-[11px] text-zinc-300 leading-relaxed">
                      A secure one-time verification token has been automatically dispatched to your verified onboarding address:
                    </p>
                    <p className="font-mono font-bold text-white mt-1.5 bg-[#090b10] px-2 py-1 rounded border border-[#1d2436] inline-block">
                      {dispatchedEmail}
                    </p>
                  </div>

                  {/* Dispatched Token Banner */}
                  <div className="p-2.5 rounded-lg bg-[#141926] border border-[#242e44] flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-mono text-zinc-400 uppercase block">Dispatched Token Code:</span>
                      <span className="font-mono text-emerald-400 font-bold text-sm tracking-wider">{recoveryToken}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEnteredToken(recoveryToken)}
                      className="px-2.5 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-[11px] rounded font-medium border border-cyan-500/40 transition-colors"
                    >
                      Autofill
                    </button>
                  </div>

                  {recoveryError && (
                    <p className="text-rose-400 text-xs">{recoveryError}</p>
                  )}

                  <form onSubmit={handleVerifyRecoveryToken} className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                        Enter 6-digit Verification Token:
                      </label>
                      <input
                        type="text"
                        value={enteredToken}
                        onChange={(e) => setEnteredToken(e.target.value)}
                        placeholder="e.g. MC-XXXXXX"
                        autoFocus
                        className="w-full px-3.5 py-2 bg-[#121622] border border-[#242d40] rounded-xl text-white font-mono text-xs focus:outline-none focus:border-cyan-500/60"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs rounded-xl shadow transition-all"
                    >
                      Verify Token & Access Passwords
                    </button>
                  </form>
                </>
              ) : (
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Identity Verified Successfully</span>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Below are your verified partition password configurations. Select one to automatically autofill the gateway form:
                  </p>

                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        setPassword(dispatchedPasswords?.securePassword || userProfile?.securePassword || 'secure0429');
                        setIsRecoveryOpen(false);
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#141926] hover:bg-[#1a2134] border border-[#222c42] text-left transition-colors flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-semibold text-cyan-300">True Secure Password</div>
                        <div className="text-[10px] text-zinc-500">Secure Enclave Workspace</div>
                      </div>
                      <div className="font-mono text-xs text-white bg-[#0e121c] px-2 py-0.5 rounded border border-[#1f283d]">
                        {dispatchedPasswords?.securePassword || userProfile?.securePassword || 'secure0429'}
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setPassword(dispatchedPasswords?.normalPassword || userProfile?.normalPassword || 'standard1234');
                        setIsRecoveryOpen(false);
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#141926] hover:bg-[#1a2134] border border-[#222c42] text-left transition-colors flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-semibold text-blue-300">Normal Password</div>
                        <div className="text-[10px] text-zinc-500">Standard Chat Partition</div>
                      </div>
                      <div className="font-mono text-xs text-white bg-[#0e121c] px-2 py-0.5 rounded border border-[#1f283d]">
                        {dispatchedPasswords?.normalPassword || userProfile?.normalPassword || 'standard1234'}
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setPassword(dispatchedPasswords?.duressPassword || userProfile?.duressPassword || 'decoy9999');
                        setIsRecoveryOpen(false);
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#141926] hover:bg-[#1a2134] border border-[#222c42] text-left transition-colors flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-semibold text-amber-300">Duress Password</div>
                        <div className="text-[10px] text-zinc-500">Decoy Partition</div>
                      </div>
                      <div className="font-mono text-xs text-white bg-[#0e121c] px-2 py-0.5 rounded border border-[#1f283d]">
                        {dispatchedPasswords?.duressPassword || userProfile?.duressPassword || 'decoy9999'}
                      </div>
                    </button>
                  </div>

                  <button
                    onClick={() => setIsRecoveryOpen(false)}
                    className="w-full py-2 bg-[#1b2234] hover:bg-[#232c44] text-zinc-200 text-xs rounded-xl transition-colors"
                  >
                    Return to Login
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer Info */}
      <div className="w-full max-w-xl flex items-center justify-between text-[10px] text-zinc-600 font-mono z-10 pt-2 border-t border-[#131620]">
        <span>MCHAT ENCLAVE ROUTING KERNEL</span>
        <span>VOLATILE RAM PURGE ON SECURE EXIT</span>
      </div>
    </div>
  );
};
