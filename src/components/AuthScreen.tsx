import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, LogIn, Mail, User, UserPlus } from 'lucide-react';
import { isDbConfigured, supabase } from '../supabaseClient.js';
import { MchatUser } from '../types';

interface AuthScreenProps {
  onAuthSuccess: (user: MchatUser) => void;
  onSupabaseError: (message: string) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthSuccess,
  onSupabaseError,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const normalizeGmail = (raw: string): string | null => {
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned || !cleaned.endsWith('@gmail.com') || cleaned.length <= '@gmail.com'.length) {
      return null;
    }
    return cleaned;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const validEmail = normalizeGmail(email);
    if (!validEmail) {
      setValidationError('Access restricted: Please enter a valid @gmail.com address.');
      return;
    }

    const cleanPassword = password.trim();
    if (!cleanPassword) {
      setValidationError('Password is required.');
      return;
    }

    if (!isDbConfigured) {
      const msg = 'Cannot authenticate: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.';
      setValidationError(msg);
      onSupabaseError(msg);
      return;
    }

    setIsLoading(true);

    try {
      if (mode === 'signup') {
        const cleanName = displayName.trim();
        if (!cleanName) {
          setValidationError('Display Name is required.');
          setIsLoading(false);
          return;
        }

        let { data, error } = await supabase
          .from('profiles')
          .insert([
            {
              email: validEmail,
              username: cleanName,
              password: cleanPassword,
            },
          ])
          .select();

        // Fallback if Supabase profiles table uses 'display_name' column instead of 'username'
        if (error && error.message && error.message.toLowerCase().includes('username')) {
          const retry = await supabase
            .from('profiles')
            .insert([
              {
                email: validEmail,
                display_name: cleanName,
                password: cleanPassword,
              },
            ])
            .select();
          data = retry.data;
          error = retry.error;
        }

        if (error) {
          onSupabaseError(`Supabase error (Create Account): ${error.message}`);
          setValidationError(error.message);
          setIsLoading(false);
          return;
        }

        const row = data && data[0] ? data[0] : {};
        const user: MchatUser = {
          id: row.id,
          email: validEmail,
          display_name: row.display_name || row.username || cleanName,
          created_at: row.created_at,
        };

        localStorage.setItem('mchat_user', JSON.stringify(user));
        onAuthSuccess(user);
      } else {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('email', validEmail)
          .eq('password', cleanPassword)
          .limit(1);

        if (error) {
          onSupabaseError(`Supabase error (Log In): ${error.message}`);
          setValidationError(error.message);
          setIsLoading(false);
          return;
        }

        if (!data || data.length === 0) {
          setValidationError('Invalid Gmail address or password.');
          setIsLoading(false);
          return;
        }

        const row = data[0];
        const user: MchatUser = {
          id: row.id,
          email: String(row.email).trim().toLowerCase(),
          display_name: row.display_name || row.username || validEmail.split('@')[0],
          created_at: row.created_at,
        };

        localStorage.setItem('mchat_user', JSON.stringify(user));
        onAuthSuccess(user);
      }
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error communicating with Supabase.';
      onSupabaseError(msg);
      setValidationError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 bg-[#0b0d13]">
      <div className="w-full max-w-md bg-[#121620] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl">
        <div className="text-center mb-6">
          <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-white font-mono tracking-tight">
            Mchat
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Steganographic Gmail messaging with permanent Supabase sync
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0b0d13] border border-white/10 mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setValidationError(null);
            }}
            className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[#3b1d6e] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="w-4 h-4" />
            <span>Log In</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setValidationError(null);
            }}
            className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'signup'
                ? 'bg-[#3b1d6e] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Create Account</span>
          </button>
        </div>

        {validationError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-950/75 border border-rose-500/40 text-rose-200 text-xs sm:text-sm">
            {validationError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="mchat-email" className="block text-xs font-medium text-slate-300 mb-1.5">
              Gmail Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="mchat-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                autoComplete="email"
                required
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#0b0d13] border border-white/10 focus:border-purple-400 focus:outline-none text-sm text-white placeholder-slate-500"
              />
            </div>
          </div>

          {mode === 'signup' && (
            <div>
              <label htmlFor="mchat-display-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Display Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="mchat-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your display name"
                  autoComplete="name"
                  required
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#0b0d13] border border-white/10 focus:border-purple-400 focus:outline-none text-sm text-white placeholder-slate-500"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="mchat-password" className="block text-xs font-medium text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="mchat-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-[#0b0d13] border border-white/10 focus:border-purple-400 focus:outline-none text-sm text-white placeholder-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[46px] mt-2 rounded-xl bg-[#3b1d6e] hover:bg-[#4b278a] disabled:opacity-50 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {isLoading
              ? mode === 'signup'
                ? 'Creating Account...'
                : 'Signing In...'
              : mode === 'signup'
              ? 'Create Account'
              : 'Log In'}
          </button>
        </form>
      </div>
    </div>
  );
};
