import React, { useState } from 'react';
import { 
  Shield, 
  Lock, 
  Mail, 
  User, 
  Key, 
  CheckSquare, 
  Square, 
  ArrowRight, 
  Sparkles, 
  Layers, 
  Eye, 
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  GraduationCap,
  Quote
} from 'lucide-react';
import { UserProfile } from '../types';
import { INTERFACE_PARTITION_STRINGS } from '../constants/partitionDescriptions';
import { isValidGmail, GMAIL_ERROR_MESSAGE } from '../utils/validation';

interface OnboardingScreenProps {
  onComplete: (user: UserProfile) => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onComplete }) => {
  const [username, setUsername] = useState('operator');
  const [email, setEmail] = useState('operator@gmail.com');
  
  // Triple-layer password configuration
  const [securePassword, setSecurePassword] = useState('secure0429');
  const [normalPassword, setNormalPassword] = useState('standard1234');
  const [duressPassword, setDuressPassword] = useState('decoy9999');
  
  const [showPasswords, setShowPasswords] = useState(false);
  
  // Environment Partition Checkboxes
  const [includeDecoyPartition, setIncludeDecoyPartition] = useState(true);
  const [includeStandardPartition, setIncludeStandardPartition] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim()) {
      setError('Please provide a valid username.');
      return;
    }
    // Mandate Gmail-Only Registration
    if (!isValidGmail(email.trim().toLowerCase())) {
      setError(GMAIL_ERROR_MESSAGE);
      return;
    }
    if (!securePassword.trim() || !normalPassword.trim() || !duressPassword.trim()) {
      setError('Please specify passwords for all three security partitions.');
      return;
    }

    setIsLoading(true);

    try {
      // Write securely to server's 'subs' infrastructure
      const res = await fetch('/api/subs/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          email: email.trim(),
          securePassword: securePassword.trim(),
          normalPassword: normalPassword.trim(),
          duressPassword: duressPassword.trim(),
          includeDecoyPartition,
          includeStandardPartition,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save account setup');
      }

      const createdUser: UserProfile = {
        id: data.user?.id || `sub-${Date.now()}`,
        username: username.trim(),
        email: email.trim(),
        securePassword: securePassword.trim(),
        normalPassword: normalPassword.trim(),
        duressPassword: duressPassword.trim(),
        includeDecoyPartition,
        includeStandardPartition,
        hasCompletedOnboarding: true,
        createdAt: new Date().toISOString(),
      };

      // Permanent local persistence: app will never display the Email collection interface again
      localStorage.setItem('mchat_user_profile', JSON.stringify(createdUser));
      localStorage.setItem('mchat_onboarding_completed', 'true');

      onComplete(createdUser);
    } catch (err: any) {
      console.warn('Backend subs sync error, completing with persistent client cache:', err?.message);
      const fallbackUser: UserProfile = {
        id: `sub-${Date.now()}`,
        username: username.trim(),
        email: email.trim(),
        securePassword: securePassword.trim(),
        normalPassword: normalPassword.trim(),
        duressPassword: duressPassword.trim(),
        includeDecoyPartition,
        includeStandardPartition,
        hasCompletedOnboarding: true,
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem('mchat_user_profile', JSON.stringify(fallbackUser));
      localStorage.setItem('mchat_onboarding_completed', 'true');
      onComplete(fallbackUser);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#07080b] flex flex-col items-center justify-center p-4 sm:p-6 select-none relative overflow-y-auto font-sans">
      {/* Background Grid */}
      <div 
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      <div className="w-full max-w-2xl my-auto py-6 z-10 space-y-5">
        {/* Header Branding */}
        <div className="flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#10131c] border border-[#202738] flex items-center justify-center mb-3 shadow-2xl relative">
            <div className="absolute inset-0 rounded-2xl bg-cyan-500/10 blur-xl opacity-60" />
            <Shield className="w-7 h-7 text-cyan-400 relative z-10" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white mb-1">
            MCHAT Protocol Onboarding
          </h1>
          <p className="text-xs text-zinc-400 max-w-md leading-relaxed">
            Configure your persistent account credentials and partition traits before initializing the primary gateway.
          </p>
        </div>

        {/* Structural Description Panel: Exact Architectural & Security Protocol Definitions */}
        <div className="bg-[#0b0e15] border border-[#1d2436] rounded-2xl p-5 shadow-2xl relative overflow-hidden space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#182030]">
            <Layers className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-bold text-white uppercase tracking-wider font-mono">
              Structural Description Panel & Partition Definitions
            </h2>
          </div>

          {/* Philosophy / Security Manifesto Banner */}
          <div className="p-3.5 rounded-xl bg-gradient-to-r from-cyan-950/40 via-[#0e1626] to-blue-950/40 border border-cyan-500/30 text-xs text-cyan-100 flex items-start gap-3">
            <Quote className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed font-medium">
              "{INTERFACE_PARTITION_STRINGS.manifesto_text}"
            </p>
          </div>

          {/* Three Structural Partition Cards */}
          <div className="space-y-2.5">
            {/* Duress Partition Definition */}
            <div className="p-3 rounded-xl bg-[#10141f] border border-amber-500/30 space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                <span className="text-xs font-bold text-amber-300">Duress Partition</span>
                <span className="text-[10px] font-mono text-amber-400/70 border border-amber-500/30 px-1 rounded bg-amber-500/10">AI DECOY LOG</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed pl-4">
                "{INTERFACE_PARTITION_STRINGS.duress_partition_text}"
              </p>
            </div>

            {/* Standard Partition Definition */}
            <div className="p-3 rounded-xl bg-[#10141f] border border-blue-500/30 space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-400"></span>
                <span className="text-xs font-bold text-blue-300">Standard Partition</span>
                <span className="text-[10px] font-mono text-blue-400/70 border border-blue-500/30 px-1 rounded bg-blue-500/10">NORMAL MESSAGING APPS</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed pl-4">
                "{INTERFACE_PARTITION_STRINGS.standard_partition_text}"
              </p>
            </div>

            {/* Real-Time Encrypted Messaging System */}
            <div className="p-3 rounded-xl bg-[#10141f] border border-cyan-500/30 space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                <span className="text-xs font-bold text-cyan-300">Real-Time Encrypted Messaging System</span>
                <span className="text-[10px] font-mono text-cyan-400/70 border border-cyan-500/30 px-1 rounded bg-cyan-500/10">SECURE ENCLAVE</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed pl-4">
                "{INTERFACE_PARTITION_STRINGS.secure_enclave_text}"
              </p>
            </div>
          </div>
        </div>

        {/* Setup Card */}
        <div className="bg-[#0c0f17] border border-[#1c2232] rounded-2xl p-6 shadow-2xl backdrop-blur-sm">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Credentials Section */}
            <div className="space-y-3">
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
                  placeholder="e.g. operator"
                  className="w-full px-3.5 py-2.5 bg-[#121622] border border-[#222a3d] rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400/60 transition-colors"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Verified Email (Password Recovery)</span>
                  </span>
                  <span className="text-[10px] text-zinc-500">Collected Once</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. operator@gmail.com"
                  className="w-full px-3.5 py-2.5 bg-[#121622] border border-[#222a3d] rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400/60 transition-colors"
                />
              </div>
            </div>

            {/* Triple Password Gateway Partition Config */}
            <div className="pt-2 border-t border-[#181f2e] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Partition Passwords</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowPasswords(!showPasswords)}
                  className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1"
                >
                  {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPasswords ? 'Hide' : 'Show'}</span>
                </button>
              </div>

              {/* Secure Enclave Password */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-cyan-300 font-medium">True Secure Password</span>
                  <span className="text-[10px] font-mono text-zinc-500">Routes to Secure Enclave</span>
                </div>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={securePassword}
                  onChange={(e) => setSecurePassword(e.target.value)}
                  className="w-full px-3 py-2 bg-[#121622] border border-[#222a3d] focus:border-cyan-500/60 rounded-xl text-xs text-white font-mono"
                />
              </div>

              {/* Normal Standard Password */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-blue-300 font-medium">Normal Password</span>
                  <span className="text-[10px] font-mono text-zinc-500">Routes to Standard Chats</span>
                </div>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={normalPassword}
                  onChange={(e) => setNormalPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-[#121622] border border-[#222a3d] focus:border-blue-500/60 rounded-xl text-xs text-white font-mono"
                />
              </div>

              {/* Duress Decoy Password */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-amber-300 font-medium">Duress Password</span>
                  <span className="text-[10px] font-mono text-zinc-500">Routes to Decoy Chats</span>
                </div>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={duressPassword}
                  onChange={(e) => setDuressPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-[#121622] border border-[#222a3d] focus:border-amber-500/60 rounded-xl text-xs text-white font-mono"
                />
              </div>
            </div>

            {/* Configuration Checkboxes: Initial interface environment layout */}
            <div className="pt-3 border-t border-[#181f2e] space-y-2.5">
              <span className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider block">
                Environment Partitions
              </span>

              <label 
                onClick={() => setIncludeDecoyPartition(!includeDecoyPartition)}
                className="flex items-start gap-3 p-2.5 rounded-xl bg-[#121622] border border-[#202738] hover:border-zinc-600 transition-colors cursor-pointer"
              >
                <div className="mt-0.5 text-cyan-400">
                  {includeDecoyPartition ? (
                    <CheckSquare className="w-4 h-4 text-cyan-400" />
                  ) : (
                    <Square className="w-4 h-4 text-zinc-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-white flex items-center justify-between">
                    <span>Include Decoy Chat Partition</span>
                    <span className="text-[10px] font-mono text-amber-400/80">Duress Gateway</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                    {INTERFACE_PARTITION_STRINGS.duress_partition_text}
                  </p>
                </div>
              </label>

              <label 
                onClick={() => setIncludeStandardPartition(!includeStandardPartition)}
                className="flex items-start gap-3 p-2.5 rounded-xl bg-[#121622] border border-[#202738] hover:border-zinc-600 transition-colors cursor-pointer"
              >
                <div className="mt-0.5 text-cyan-400">
                  {includeStandardPartition ? (
                    <CheckSquare className="w-4 h-4 text-cyan-400" />
                  ) : (
                    <Square className="w-4 h-4 text-zinc-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-white flex items-center justify-between">
                    <span>Include Standard Chat Partition</span>
                    <span className="text-[10px] font-mono text-blue-400/80">Traditional Chats</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                    {INTERFACE_PARTITION_STRINGS.standard_partition_text}
                  </p>
                </div>
              </label>
            </div>

            {/* Submit Action */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-4 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-black font-semibold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <span>{isLoading ? 'Storing Account Traits...' : 'Save Configuration & Initialize'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Footer status notice */}
        <div className="text-center mt-4 text-[11px] text-zinc-500 font-mono">
          <span>PERSISTENT SUBS INFRASTRUCTURE // SECURE BOOTSTRAP</span>
        </div>
      </div>
    </div>
  );
};
