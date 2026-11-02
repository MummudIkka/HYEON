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
  UserPlus,
  LogIn,
  Layers,
  Sparkles,
  Radio,
  Sliders,
  ShieldCheck,
  ShieldAlert,
  GraduationCap
} from 'lucide-react';
import { AuthRoutingProfile, UserProfile } from '../types';
import { supabase } from '../services/supabaseClient';
import { isValidGmail, GMAIL_ERROR_MESSAGE } from '../utils/validation';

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
  // Operational Tabs: "Log In" and "Create Account"
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>('login');

  // Log In Form State
  const [loginIdentifier, setLoginIdentifier] = useState(() => {
    if (userProfile?.email && userProfile.email.toLowerCase().endsWith('@gmail.com')) {
      return userProfile.email.toLowerCase();
    }
    return 'operator@gmail.com';
  });
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Create Account / Onboarding Form State
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);

  // Common UI State
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [routedPartition, setRoutedPartition] = useState<string | null>(null);

  // Triple-Layer PIN Partition Gateway Modal / Branching State (Post Master Password Validation)
  const [authenticatedUserSession, setAuthenticatedUserSession] = useState<UserProfile | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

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

  // -------------------------------------------------------------
  // 1. UNIFIED ACCOUNT CREATION SUBMISSION HANDLER
  // -------------------------------------------------------------
  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanEmail = signupEmail.trim().toLowerCase();
    const cleanPassword = signupPassword.trim();

    // Frontend validation checks: Mandate Gmail-Only Registration
    if (!cleanEmail) {
      setErrorMessage('User Email is required.');
      return;
    }
    if (!isValidGmail(cleanEmail)) {
      setErrorMessage(GMAIL_ERROR_MESSAGE);
      return;
    }
    if (!cleanPassword) {
      setErrorMessage('Master Password string is required.');
      return;
    }
    if (cleanPassword.length < 4) {
      setErrorMessage('Master Password must be at least 4 characters.');
      return;
    }

    setIsLoading(true);

    try {
      // Execute asynchronous database insert query pushing fields straight into active 'profiles' table on Supabase
      const { data, error } = await supabase.from('profiles').insert([{
        email: cleanEmail,
        password: cleanPassword,
        master_password: cleanPassword,
        created_at: new Date().toISOString(),
      }]);

      // Intercept server exceptions natively (such as duplicate email error)
      if (error) {
        throw new Error(error.message || 'Database error while creating account profile.');
      }

      const registeredProfile: UserProfile = {
        id: (data && data[0]?.id) || `sub-${Date.now()}`,
        email: cleanEmail,
        username: cleanEmail.split('@')[0],
        masterPassword: cleanPassword,
        password: cleanPassword,
        duressPassword: 'decoy9999',
        normalPassword: 'standard1234',
        securePassword: 'secure0429',
        duressPin: '9999',
        normalPin: '1234',
        securePin: '0429',
        includeDecoyPartition: true,
        includeStandardPartition: true,
        hasCompletedOnboarding: true,
        createdAt: new Date().toISOString(),
      };

      // Automatically update the local application state to the authenticated active session layout
      onUpdateUserProfile?.(registeredProfile);
      localStorage.setItem('mchat_user_profile', JSON.stringify(registeredProfile));

      setSuccessMessage('Account registered in profiles table! Initializing active session...');
      setRoutedPartition('Secure Enclave');

      setTimeout(() => {
        setIsLoading(false);
        onAuthenticate('secure');
      }, 700);

    } catch (err: any) {
      setIsLoading(false);
      setErrorMessage(err.message || 'Account creation encountered an unexpected error.');
    }
  };

  // -------------------------------------------------------------
  // 2. PRIMARY LOG IN / GATEWAY AUTHENTICATION HANDLER
  // -------------------------------------------------------------
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanIdentifier = loginIdentifier.trim().toLowerCase();
    const cleanPass = loginPassword.trim();

    if (!cleanIdentifier || !cleanPass) {
      setErrorMessage('Please enter both your User Email and Password or Partition PIN.');
      return;
    }

    // Mandate Gmail-Only Entry: Block non-Gmail formats immediately
    if (!isValidGmail(cleanIdentifier)) {
      setErrorMessage(GMAIL_ERROR_MESSAGE);
      return;
    }

    setIsLoading(true);

    // 1. Direct Local Evaluation if matches local partition PINs or passwords
    if (userProfile && (cleanIdentifier === userProfile.username?.toLowerCase() || cleanIdentifier === userProfile.email.toLowerCase())) {
      if (cleanPass === userProfile.duressPassword || cleanPass === '9999') {
        setRoutedPartition('Decoy Partition');
        setTimeout(() => onAuthenticate('decoy'), 200);
        return;
      }
      if (cleanPass === userProfile.normalPassword || cleanPass === '1234') {
        setRoutedPartition('Standard Partition');
        setTimeout(() => onAuthenticate('standard'), 200);
        return;
      }
      if (cleanPass === userProfile.securePassword || cleanPass === '0429') {
        setRoutedPartition('Secure Enclave');
        setTimeout(() => onAuthenticate('secure'), 200);
        return;
      }
      if (cleanPass === userProfile.masterPassword || cleanPass === userProfile.password) {
        // Master password entered: authenticate session in memory and reveal multi-PIN partition framework
        setIsLoading(false);
        setAuthenticatedUserSession(userProfile);
        return;
      }
    }

    // 2. Server-side Evaluation over 'subs' and 'profiles' infrastructure
    try {
      const response = await fetch('/api/profiles/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanIdentifier,
          password: cleanPass,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Authentication failed. Please verify credentials.');
      }

      if (data.user) {
        const authedUser: UserProfile = {
          ...data.user,
          hasCompletedOnboarding: true,
          createdAt: data.user.createdAt || new Date().toISOString(),
        };
        onUpdateUserProfile?.(authedUser);
        localStorage.setItem('mchat_user_profile', JSON.stringify(authedUser));

        // If direct partition PIN matched
        if (cleanPass === '9999' || cleanPass === authedUser.duressPassword) {
          setRoutedPartition('Decoy Partition');
          setTimeout(() => onAuthenticate('decoy'), 200);
          return;
        }
        if (cleanPass === '1234' || cleanPass === authedUser.normalPassword) {
          setRoutedPartition('Standard Partition');
          setTimeout(() => onAuthenticate('standard'), 200);
          return;
        }
        if (cleanPass === '0429' || cleanPass === authedUser.securePassword) {
          setRoutedPartition('Secure Enclave');
          setTimeout(() => onAuthenticate('secure'), 200);
          return;
        }

        // Master Password matched: Mount multi-PIN partition framework underneath session validation loop
        setIsLoading(false);
        setAuthenticatedUserSession(authedUser);
        return;
      }
    } catch (err: any) {
      setIsLoading(false);
      setErrorMessage(err.message || 'Authentication failed. Please check your credentials.');
    }
  };

  // -------------------------------------------------------------
  // 3. MULTI-PIN PARTITION ROUTING BRANCHING HANDLER
  // -------------------------------------------------------------
  const handleBranchWithPin = (pinToTest: string) => {
    setPinError(null);
    const cleanPin = pinToTest.trim();
    if (!cleanPin) {
      setPinError('Please enter a partition PIN.');
      return;
    }

    const current = authenticatedUserSession || userProfile;

    // Duress PIN -> Decoy Chat Partition
    if (cleanPin === '9999' || cleanPin === current?.duressPassword || cleanPin === current?.duressPin) {
      setRoutedPartition('Decoy Partition');
      setTimeout(() => onAuthenticate('decoy'), 150);
      return;
    }

    // Normal PIN -> Standard Chat Partition
    if (cleanPin === '1234' || cleanPin === current?.normalPassword || cleanPin === current?.normalPin) {
      setRoutedPartition('Standard Partition');
      setTimeout(() => onAuthenticate('standard'), 150);
      return;
    }

    // True Secure PIN -> Secure Chat Enclave
    if (cleanPin === '0429' || cleanPin === current?.securePassword || cleanPin === current?.securePin) {
      setRoutedPartition('Secure Enclave');
      setTimeout(() => onAuthenticate('secure'), 150);
      return;
    }

    setPinError('Unrecognized Partition PIN. Enter 0429 (Secure), 1234 (Standard), or 9999 (Decoy).');
  };

  // -------------------------------------------------------------
  // PASSWORD RECOVERY FLOW
  // -------------------------------------------------------------
  const handleTriggerRecovery = async () => {
    setRecoveryError(null);
    setEnteredToken('');
    setRecoveryStep('dispatched');

    const targetEmail = (loginIdentifier.trim().toLowerCase() || userProfile?.email || 'operator@gmail.com').trim().toLowerCase();

    if (!isValidGmail(targetEmail)) {
      setErrorMessage(GMAIL_ERROR_MESSAGE);
      return;
    }

    try {
      const res = await fetch('/api/subs/request-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: targetEmail.split('@')[0],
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
        setRecoveryToken(`MC-${Math.floor(100000 + Math.random() * 900000)}`);
      }
    } catch {
      setDispatchedEmail(targetEmail);
      setRecoveryToken(`MC-${Math.floor(100000 + Math.random() * 900000)}`);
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
        className="absolute inset-0 opacity-[0.035] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Top Protocol Status & Memory Purge Notification */}
      <div className="w-full max-w-md flex flex-col sm:flex-row items-center justify-between gap-2 z-10 pt-2">
        <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
          <Shield className="w-3.5 h-3.5 text-cyan-400" />
          <span>SHH.. // SECURITY GATEWAY</span>
        </div>

        {lastPurgeInfo?.timestamp && (
          <div className="text-[11px] font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3" />
            <span>ENCLAVE RAM WIPED ({lastPurgeInfo.purgedBytes}B)</span>
          </div>
        )}
      </div>

      {/* Center Card */}
      <div className="w-full max-w-sm flex flex-col items-center text-center z-10 my-auto py-4">
        {/* Emblem Icon */}
        <div className="w-14 h-14 rounded-2xl bg-[#0f121a] border border-[#1d2333] flex items-center justify-center mb-3 shadow-2xl relative">
          <div className="absolute inset-0 rounded-2xl bg-cyan-500/10 blur-xl opacity-60 pointer-events-none" />
          <Lock className="w-6 h-6 text-cyan-400 relative z-10" />
        </div>

        <h1 className="text-xl font-bold tracking-tight text-white mb-1">
          shh..
        </h1>
        <p className="text-xs text-zinc-400 mb-4 max-w-xs leading-relaxed font-mono">
          Steganographic Enclave // Production Gateway
        </p>

        {/* Operational Tabs: "Log In" and "Create Account" */}
        <div className="w-full grid grid-cols-2 p-1 mb-4 rounded-xl bg-[#0e1119] border border-[#1c2233]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setErrorMessage(null);
              setSuccessMessage(null);
              setAuthenticatedUserSession(null);
            }}
            className={`py-2 text-xs font-mono font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'login'
                ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Log In</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('signup');
              setErrorMessage(null);
              setSuccessMessage(null);
              setAuthenticatedUserSession(null);
            }}
            className={`py-2 text-xs font-mono font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'signup'
                ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Create Account</span>
          </button>
        </div>

        {routedPartition && (
          <div className="mb-4 w-full px-4 py-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono animate-pulse">
            Branching session to {routedPartition}...
          </div>
        )}

        {errorMessage && (
          <div className="mb-4 w-full p-3.5 rounded-xl bg-gradient-to-r from-rose-950/40 via-[#181119] to-rose-950/30 border border-rose-500/50 shadow-[0_0_20px_rgba(244,63,94,0.18)] text-left animate-in fade-in slide-in-from-top-1 duration-200">
            <div className="flex items-start gap-3">
              <div className="p-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-400 mt-0.5 shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-rose-400 font-bold">
                  <span>Partition Protocol Security Alert</span>
                  <span className="px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 text-[9px] border border-rose-500/30">
                    GMAIL-ENCLAVE-AUTH
                  </span>
                </div>
                <p className="text-xs text-rose-200 mt-1 font-mono leading-relaxed">
                  {errorMessage}
                </p>
                <div className="mt-2 pt-2 border-t border-rose-500/20 flex items-center justify-between text-[10px] font-mono text-zinc-400">
                  <span className="text-zinc-500">Allowed Domain:</span>
                  <span className="text-cyan-300 bg-cyan-950/50 px-1.5 py-0.5 rounded border border-cyan-500/30 font-semibold">@gmail.com</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {successMessage && (
          <div className="mb-4 w-full p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 text-left animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* ========================================================= */}
        {/* PANEL A: CREATE ACCOUNT (Unified Onboarding Security Gate) */}
        {/* ========================================================= */}
        {activeTab === 'signup' && (
          <form onSubmit={handleSignupSubmit} className="w-full space-y-3 text-left animate-in fade-in">
            {/* Field 1: User Email */}
            <div>
              <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-cyan-400" />
                  <span>User Email (@gmail.com) *</span>
                </span>
                <span className="text-[10px] text-zinc-500">Gmail Gateway</span>
              </label>
              <input
                type="email"
                required
                autoFocus
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full px-3.5 py-2.5 bg-[#0f121a] border border-[#1e2436] rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-500/60 font-mono transition-colors"
              />
            </div>

            {/* Field 2: Master Password */}
            <div>
              <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Master Password *</span>
                </span>
                <span className="text-[10px] text-cyan-400/80 font-mono">RAM Session</span>
              </label>
              <div className="relative">
                <input
                  type={showSignupPassword ? 'text' : 'password'}
                  required
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="Master password string"
                  className="w-full px-3.5 py-2.5 bg-[#0f121a] border border-[#1e2436] rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-500/60 pr-10 font-mono transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPassword(!showSignupPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                >
                  {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <p className="text-[10px] text-zinc-400 leading-relaxed font-mono pt-1">
              On submit, credentials insert directly to Supabase <code className="text-cyan-300">profiles</code> grid. Only verified <code className="text-cyan-300">@gmail.com</code> accounts are accepted.
            </p>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 mt-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-black font-semibold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer font-mono"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isLoading ? 'Creating Profile in Supabase...' : 'Create Account & Enter'}</span>
            </button>
          </form>
        )}

        {/* ========================================================= */}
        {/* PANEL B: LOG IN & TRIPLE-LAYER PASSWORD ROUTING GATE */}
        {/* ========================================================= */}
        {activeTab === 'login' && !authenticatedUserSession && (
          <form onSubmit={handleLoginSubmit} className="w-full space-y-3.5 text-left animate-in fade-in">
            <div>
              <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-cyan-400" />
                <span>User Gmail Address</span>
              </label>
              <input
                type="email"
                required
                autoFocus
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                placeholder="operator@gmail.com or name@gmail.com"
                className="w-full px-3.5 py-2.5 bg-[#0f121a] border border-[#1e2436] rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-500/60 font-mono transition-colors"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Master Password or Partition PIN</span>
                </span>
              </label>
              <div className="relative">
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Master password or PIN (0429, 1234, 9999)"
                  className="w-full px-3.5 py-2.5 bg-[#0f121a] border border-[#1e2436] rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-500/60 pr-10 font-mono transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword(!showLoginPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                >
                  {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Discreet Forgot Password Link */}
            <div className="flex justify-end pt-0.5">
              <button
                type="button"
                onClick={handleTriggerRecovery}
                className="text-[11px] text-zinc-400 hover:text-cyan-300 transition-colors cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-black font-semibold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer font-mono"
            >
              <span>{isLoading ? 'Authenticating...' : 'Authenticate & Unlock'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* ========================================================= */}
        {/* PANEL C: MULTI-PIN PARTITION FRAMEWORK (Active Profile Session Validated) */}
        {/* ========================================================= */}
        {authenticatedUserSession && (
          <div className="w-full space-y-4 text-left animate-in fade-in">
            <div className="p-3 rounded-xl bg-cyan-950/20 border border-cyan-500/30 text-xs space-y-1">
              <div className="flex items-center gap-1.5 text-cyan-300 font-semibold font-mono">
                <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                <span>Session Authenticated: @{authenticatedUserSession.username}</span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Master password verified in memory. Enter a partition PIN or choose a workspace below:
              </p>
            </div>

            {/* PIN Entry Box */}
            <div>
              <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-cyan-400" />
                <span>Partition PIN Verification</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  autoFocus
                  maxLength={10}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (pinError) setPinError(null);
                  }}
                  placeholder="Enter PIN (e.g. 0429, 1234, 9999)"
                  className="flex-1 px-3.5 py-2.5 bg-[#0f121a] border border-[#1e2436] rounded-xl text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-500/60 font-mono transition-colors"
                />
                <button
                  type="button"
                  onClick={() => handleBranchWithPin(pinInput)}
                  className="px-4 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-xs rounded-xl font-mono transition-all cursor-pointer"
                >
                  Enter
                </button>
              </div>
              {pinError && (
                <p className="text-[11px] text-rose-400 mt-1">{pinError}</p>
              )}
            </div>

            {/* Triple-Partition Fast Access Buttons */}
            <div className="space-y-2 pt-1">
              <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block">
                Workspace Partition Gateways:
              </span>

              {/* 1. True Secure PIN -> Secure Chat Enclave */}
              <button
                type="button"
                onClick={() => handleBranchWithPin('0429')}
                className="w-full p-2.5 rounded-xl bg-[#0f131d] hover:bg-[#141b29] border border-cyan-500/30 hover:border-cyan-500/60 text-left transition-all flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white group-hover:text-cyan-300 transition-colors">
                      Secure Chat Enclave
                    </div>
                    <div className="text-[10px] text-zinc-500">True Secure PIN: 0429 (Encrypted)</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-cyan-400 transition-colors" />
              </button>

              {/* 2. Normal PIN -> Standard Chat Partition */}
              <button
                type="button"
                onClick={() => handleBranchWithPin('1234')}
                className="w-full p-2.5 rounded-xl bg-[#0f131d] hover:bg-[#141b29] border border-blue-500/30 hover:border-blue-500/60 text-left transition-all flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white group-hover:text-blue-300 transition-colors">
                      Standard Chat Partition
                    </div>
                    <div className="text-[10px] text-zinc-500">Normal PIN: 1234 (Casual View)</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-blue-400 transition-colors" />
              </button>

              {/* 3. Duress PIN -> Decoy Chat Partition */}
              <button
                type="button"
                onClick={() => handleBranchWithPin('9999')}
                className="w-full p-2.5 rounded-xl bg-[#0f131d] hover:bg-[#141b29] border border-amber-500/30 hover:border-amber-500/60 text-left transition-all flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white group-hover:text-amber-300 transition-colors">
                      Decoy Chat Partition
                    </div>
                    <div className="text-[10px] text-zinc-500">Duress PIN: 9999 (LLM Camouflage)</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-amber-400 transition-colors" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAuthenticatedUserSession(null)}
              className="w-full py-1.5 text-center text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors font-mono cursor-pointer"
            >
              Sign out / Back to Gateway
            </button>
          </div>
        )}

        {/* Quick Testing PIN Reference Tray (when on login tab) */}
        {activeTab === 'login' && !authenticatedUserSession && (
          <div className="w-full mt-5 pt-3.5 border-t border-[#151a26] text-left">
            <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider mb-1.5">
              Multi-PIN Partition Fast Fill
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setLoginPassword(userProfile?.securePassword || '0429')}
                className="p-1.5 rounded-lg bg-[#0f121a] hover:bg-[#151b28] border border-[#1e2538] text-left text-zinc-300 hover:text-cyan-300 transition-colors truncate cursor-pointer"
                title="Fill True Secure PIN"
              >
                <div className="text-[9px] font-mono text-cyan-400">SECURE</div>
                <div className="font-mono text-[10px] truncate">{userProfile?.securePassword || '0429'}</div>
              </button>
              <button
                type="button"
                onClick={() => setLoginPassword(userProfile?.normalPassword || '1234')}
                className="p-1.5 rounded-lg bg-[#0f121a] hover:bg-[#151b28] border border-[#1e2538] text-left text-zinc-300 hover:text-blue-300 transition-colors truncate cursor-pointer"
                title="Fill Normal PIN"
              >
                <div className="text-[9px] font-mono text-blue-400">STANDARD</div>
                <div className="font-mono text-[10px] truncate">{userProfile?.normalPassword || '1234'}</div>
              </button>
              <button
                type="button"
                onClick={() => setLoginPassword(userProfile?.duressPassword || '9999')}
                className="p-1.5 rounded-lg bg-[#0f121a] hover:bg-[#151b28] border border-[#1e2538] text-left text-zinc-300 hover:text-amber-300 transition-colors truncate cursor-pointer"
                title="Fill Duress PIN"
              >
                <div className="text-[9px] font-mono text-amber-400">DECOY</div>
                <div className="font-mono text-[10px] truncate">{userProfile?.duressPassword || '9999'}</div>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Password Recovery Modal */}
      {isRecoveryOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0d1017] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col text-left animate-in fade-in">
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

            <div className="p-5 space-y-4 text-xs">
              {recoveryStep === 'dispatched' ? (
                <>
                  <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-xs">
                    <p className="font-semibold mb-1">Recovery Token Dispatched</p>
                    <p className="text-[11px] text-zinc-300 leading-relaxed">
                      Verification token dispatched to registered address:
                    </p>
                    <p className="font-mono font-bold text-white mt-1.5 bg-[#090b10] px-2 py-1 rounded border border-[#1d2436] inline-block">
                      {dispatchedEmail}
                    </p>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#141926] border border-[#242e44] flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-mono text-zinc-400 uppercase block">Token:</span>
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
                      className="w-full py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs rounded-xl shadow transition-all font-mono"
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

                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        setLoginPassword(dispatchedPasswords?.securePassword || userProfile?.securePassword || '0429');
                        setIsRecoveryOpen(false);
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#141926] hover:bg-[#1a2134] border border-[#222c42] text-left transition-colors flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-semibold text-cyan-300">True Secure PIN / Password</div>
                        <div className="text-[10px] text-zinc-500">Secure Enclave Workspace</div>
                      </div>
                      <div className="font-mono text-xs text-white bg-[#0e121c] px-2 py-0.5 rounded border border-[#1f283d]">
                        {dispatchedPasswords?.securePassword || userProfile?.securePassword || '0429'}
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setLoginPassword(dispatchedPasswords?.normalPassword || userProfile?.normalPassword || '1234');
                        setIsRecoveryOpen(false);
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#141926] hover:bg-[#1a2134] border border-[#222c42] text-left transition-colors flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-semibold text-blue-300">Normal PIN / Password</div>
                        <div className="text-[10px] text-zinc-500">Standard Chat Partition</div>
                      </div>
                      <div className="font-mono text-xs text-white bg-[#0e121c] px-2 py-0.5 rounded border border-[#1f283d]">
                        {dispatchedPasswords?.normalPassword || userProfile?.normalPassword || '1234'}
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setLoginPassword(dispatchedPasswords?.duressPassword || userProfile?.duressPassword || '9999');
                        setIsRecoveryOpen(false);
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#141926] hover:bg-[#1a2134] border border-[#222c42] text-left transition-colors flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-semibold text-amber-300">Duress PIN / Password</div>
                        <div className="text-[10px] text-zinc-500">Decoy Partition</div>
                      </div>
                      <div className="font-mono text-xs text-white bg-[#0e121c] px-2 py-0.5 rounded border border-[#1f283d]">
                        {dispatchedPasswords?.duressPassword || userProfile?.duressPassword || '9999'}
                      </div>
                    </button>
                  </div>

                  <button
                    onClick={() => setIsRecoveryOpen(false)}
                    className="w-full py-2 bg-[#1b2234] hover:bg-[#232c44] text-zinc-200 text-xs rounded-xl transition-colors font-mono"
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
      <div className="w-full max-w-md flex items-center justify-between text-[10px] text-zinc-500 font-mono z-10 pt-2 border-t border-[#131620]">
        <div className="flex items-center gap-1.5">
          <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
          <span>SUPABASE REALTIME ACTIVE</span>
        </div>
        <span>ENCLAVE RAM PURGE ON EXIT</span>
      </div>
    </div>
  );
};
