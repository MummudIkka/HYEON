import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  EyeOff as HideIcon,
  GitBranch,
  Key,
  KeyRound,
  Layers,
  Loader2,
  LogIn,
  Mail,
  MessageSquare,
  Moon,
  MousePointerClick,
  Shield,
  User,
  UserPlus,
} from 'lucide-react';
import { isDbConfigured, supabase } from '../supabaseClient.js';
import {
  ControlsHideRuleConfig,
  DEFAULT_CONTROLS_HIDE_RULE,
  DEFAULT_REVEAL_RULE,
  MchatAccountVault,
  MchatUiMode,
  MchatUser,
  RevealRuleConfig,
} from '../types';
import {
  fetchLatestAccountVault,
  persistAccountVault,
  saveProfileWithApiKey,
} from '../utils/accountVault';

interface AuthScreenProps {
  selectedMode: MchatUiMode;
  onModeChange: (mode: MchatUiMode) => void;
  onAuthSuccess: (
    user: MchatUser,
    vault?: MchatAccountVault | null,
    options?: { lockImmediately?: boolean }
  ) => void;
  onSupabaseError: (message: string) => void;
}

const REVEAL_QUICK_OPTIONS = [
  {
    label: 'Click 3×',
    prompt: 'The secret message can be viewed after I click the message 3 times',
  },
  {
    label: 'Like (❤️)',
    prompt: 'When I like the message the real message appears',
  },
  {
    label: 'Hold 1.2s',
    prompt: 'Hold the message down for 1.2 seconds to reveal the secret message',
  },
  {
    label: 'Tap time 2×',
    prompt: 'The secret message opens only when I click the message timestamp 2 times',
  },
];

const CAMO_QUICK_OPTIONS = [
  {
    label: 'Pacman Game',
    prompt:
      'The message app should act like a playable Pacman arcade game with an HTML5 Canvas maze, dots, ghosts, score, and arrow/touch controls. The message screen opens only when Pacman is double-tapped.',
  },
  {
    label: 'Calculator (1337=)',
    prompt:
      'The message app should act like a sleek dark-mode working calculator with arithmetic (+, -, *, /, clear). The message screen opens only when the user types 1337 and presses =.',
  },
  {
    label: 'Weather (3× temp)',
    prompt:
      'The message app should act like a realistic dark-mode live weather dashboard showing 72°F, hourly forecast, and humidity. The message screen opens only when the main temperature number is triple-tapped.',
  },
  {
    label: 'No Disguise',
    prompt: '',
  },
];

const CONTROLS_HIDE_QUICK_OPTIONS = [
  {
    label: 'Click title 3×',
    prompt:
      'Hide the Reveal Rule and Security Camouflage buttons until I click the Mchat or Drift title 3 times',
  },
  {
    label: '2× click header',
    prompt:
      'Hide the Reveal Rule and Security Camouflage buttons until I double-click the top header bar',
  },
  {
    label: 'Ctrl+Shift+H',
    prompt:
      'Hide the Reveal Rule and Security Camouflage buttons until I press Ctrl+Shift+H',
  },
  {
    label: 'Type /vault',
    prompt:
      'Hide the Reveal Rule and Security Camouflage buttons until I type /vault in the message box',
  },
  {
    label: 'Keep visible',
    prompt: 'Keep the Reveal Rule and Security Camouflage buttons always visible',
  },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  selectedMode,
  onModeChange,
  onAuthSuccess,
  onSupabaseError,
}) => {
  const [authTab, setAuthTab] = useState<'signup' | 'login'>('signup');
  const [signupStep, setSignupStep] = useState<1 | 2>(1);

  // Step 1 / Login fields
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);

  // Step 2 security & reveal prompts (only shown on Create Account Step 2)
  const [secretRevealPrompt, setSecretRevealPrompt] = useState(REVEAL_QUICK_OPTIONS[0].prompt);
  const [camouflagePrompt, setCamouflagePrompt] = useState('');
  const [controlsHidePrompt, setControlsHidePrompt] = useState(
    CONTROLS_HIDE_QUICK_OPTIONS[0].prompt
  );
  const [lockImmediately, setLockImmediately] = useState(false);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (
      !cleanEmail ||
      !cleanEmail.endsWith('@gmail.com') ||
      cleanEmail.length <= '@gmail.com'.length
    ) {
      setValidationError('Access restricted: Please enter a valid @gmail.com address.');
      return;
    }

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
    setLoadingStatus('Signing in...');

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .ilike('email', cleanEmail)
        .eq('password', cleanPassword)
        .maybeSingle();

      if (error) {
        onSupabaseError(`Supabase error (Log In): ${error.message}`);
        setValidationError(error.message);
        return;
      }

      if (!data) {
        setValidationError(
          'Invalid Gmail or password. Please check your credentials or create an account.'
        );
        return;
      }

      const vault = await fetchLatestAccountVault(cleanEmail);
      const savedKey =
        (typeof data.gemini_api_key === 'string' && data.gemini_api_key.trim()) ||
        vault?.geminiApiKey ||
        '';

      const normalizedUser: MchatUser = {
        ...data,
        email: String(data.email || cleanEmail).trim().toLowerCase(),
        username: data.username || data.display_name || cleanEmail.split('@')[0],
        display_name: data.display_name || data.username || cleanEmail.split('@')[0],
        gemini_api_key: savedKey,
      };

      localStorage.setItem('mchat_user', JSON.stringify(normalizedUser));
      if (vault?.uiMode) {
        localStorage.setItem('mchat_ui_mode', vault.uiMode);
      } else {
        localStorage.setItem('mchat_ui_mode', selectedMode);
      }

      onAuthSuccess(normalizedUser, vault);
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error communicating with Supabase.';
      onSupabaseError(msg);
      setValidationError(msg);
    } finally {
      setIsLoading(false);
      setLoadingStatus('');
    }
  };

  const handleSignupStep1Next = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    const cleanPassword = password.trim();
    const cleanApiKey = geminiKeyInput.trim();

    if (
      !cleanEmail ||
      !cleanEmail.endsWith('@gmail.com') ||
      cleanEmail.length <= '@gmail.com'.length
    ) {
      setValidationError('Access restricted: Please enter a valid @gmail.com address.');
      return;
    }

    if (!cleanName) {
      setValidationError('Display Name is required.');
      return;
    }

    if (!cleanPassword) {
      setValidationError('Password is required.');
      return;
    }

    if (!cleanApiKey || cleanApiKey.length < 8) {
      setValidationError('Please enter your Gemini API Key to continue.');
      return;
    }

    if (!isDbConfigured) {
      const msg = 'Cannot authenticate: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.';
      setValidationError(msg);
      onSupabaseError(msg);
      return;
    }

    setIsLoading(true);
    setLoadingStatus('Checking account availability...');

    try {
      const { data: existingProfile, error: lookupError } = await supabase
        .from('profiles')
        .select('id, email')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (lookupError) {
        onSupabaseError(`Supabase error (Account Check): ${lookupError.message}`);
        setValidationError(lookupError.message);
        return;
      }

      if (existingProfile) {
        setValidationError('An account with this Gmail already exists. Please log in.');
        return;
      }

      setSignupStep(2);
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error checking Supabase account.';
      onSupabaseError(msg);
      setValidationError(msg);
    } finally {
      setIsLoading(false);
      setLoadingStatus('');
    }
  };

  const handleSignupFinalize = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    const cleanPassword = password.trim();
    const cleanApiKey = geminiKeyInput.trim();

    const cleanRevealPrompt = secretRevealPrompt.trim();
    const cleanCamoPrompt = camouflagePrompt.trim();
    const cleanControlsPrompt = controlsHidePrompt.trim();

    if (!cleanRevealPrompt) {
      setValidationError('Please describe how you want to access your secret messages.');
      return;
    }

    if (!cleanControlsPrompt) {
      setValidationError(
        'Please describe how you want to hide and access the Reveal Rule & Security Camouflage buttons.'
      );
      return;
    }

    setIsLoading(true);

    try {
      // 1. Parse secret message reveal rule
      setLoadingStatus('Configuring secret message access...');
      let parsedRevealRule: RevealRuleConfig = DEFAULT_REVEAL_RULE;
      {
        const res = await fetch('/api/gemini/parse-reveal-rule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: cleanRevealPrompt,
            userApiKey: cleanApiKey,
          }),
        });
        const rawText = await res.text();
        let json: any = null;
        try {
          json = JSON.parse(rawText);
        } catch {
          throw new Error(`Reveal rule setup failed (HTTP ${res.status}).`);
        }
        if (!res.ok || !json?.rule) {
          throw new Error(json?.error || 'Could not configure your secret message reveal rule.');
        }
        parsedRevealRule = json.rule as RevealRuleConfig;
      }

      // 2. Parse hidden controls rule (Reveal Rule & Security Camouflage buttons)
      setLoadingStatus('Configuring hidden control access...');
      let parsedControlsRule: ControlsHideRuleConfig = DEFAULT_CONTROLS_HIDE_RULE;
      {
        const res = await fetch('/api/gemini/parse-controls-rule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: cleanControlsPrompt,
            userApiKey: cleanApiKey,
          }),
        });
        const rawText = await res.text();
        let json: any = null;
        try {
          json = JSON.parse(rawText);
        } catch {
          throw new Error(`Hidden controls rule setup failed (HTTP ${res.status}).`);
        }
        if (!res.ok || !json?.rule) {
          throw new Error(
            json?.error || 'Could not configure how Reveal Rule & Camouflage buttons are hidden.'
          );
        }
        parsedControlsRule = json.rule as ControlsHideRuleConfig;
      }

      // 3. Generate camouflage disguise if requested
      let generatedCamoHtml = '';
      let camoActive = false;
      if (cleanCamoPrompt) {
        setLoadingStatus('Building custom app camouflage...');
        const res = await fetch('/api/gemini/generate-camouflage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: cleanCamoPrompt,
            userApiKey: cleanApiKey,
          }),
        });
        const rawText = await res.text();
        let json: any = null;
        try {
          json = JSON.parse(rawText);
        } catch {
          throw new Error(`Camouflage generation failed (HTTP ${res.status}).`);
        }
        if (!res.ok || !json?.html) {
          throw new Error(json?.error || 'Could not generate app camouflage.');
        }
        generatedCamoHtml = json.html;
        camoActive = true;
      }

      // 4. Save profile in public.profiles + complete account vault in Supabase
      setLoadingStatus('Saving account & security vault...');
      const { data, error } = await saveProfileWithApiKey({
        email: cleanEmail,
        username: cleanName,
        password: cleanPassword,
        geminiApiKey: cleanApiKey,
      });

      if (error) {
        onSupabaseError(`Supabase error (Create Account): ${error.message}`);
        setValidationError(error.message);
        return;
      }

      if (!data) {
        const msg = 'Account creation failed: Supabase did not return the created profile.';
        onSupabaseError(msg);
        setValidationError(msg);
        return;
      }

      const vault: MchatAccountVault = {
        geminiApiKey: cleanApiKey,
        uiMode: selectedMode,
        revealRule: parsedRevealRule,
        controlsHideRule: parsedControlsRule,
        camouflagePrompt: cleanCamoPrompt,
        camouflageHtml: generatedCamoHtml,
        camouflageActive: camoActive,
      };

      const { error: vaultError } = await persistAccountVault(cleanEmail, vault);
      if (vaultError) {
        onSupabaseError(`Warning: Account saved, vault sync error: ${vaultError.message}`);
      }

      const normalizedUser: MchatUser = {
        ...data,
        email: String(data.email || cleanEmail).trim().toLowerCase(),
        username: data.username || cleanName,
        display_name: data.display_name || data.username || cleanName,
        gemini_api_key: cleanApiKey,
      };

      localStorage.setItem('mchat_user', JSON.stringify(normalizedUser));
      localStorage.setItem('mchat_ui_mode', selectedMode);
      localStorage.setItem('mchat_reveal_rule', JSON.stringify(parsedRevealRule));
      localStorage.setItem('mchat_controls_hide_rule', JSON.stringify(parsedControlsRule));
      if (camoActive && generatedCamoHtml) {
        localStorage.setItem('mchat_camouflage_prompt', cleanCamoPrompt);
        localStorage.setItem('mchat_custom_camouflage_html', generatedCamoHtml);
        localStorage.setItem('mchat_camouflage_active', 'true');
      } else {
        localStorage.setItem('mchat_camouflage_active', 'false');
      }

      onAuthSuccess(normalizedUser, vault, {
        lockImmediately: camoActive && lockImmediately,
      });
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error finalizing account creation.';
      setValidationError(msg);
    } finally {
      setIsLoading(false);
      setLoadingStatus('');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#14110f] text-[#f2ebe4] font-drift-body flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Panel: Brand & Mode Selection */}
        <div className="lg:col-span-5 bg-[#191512] border border-[#2d2621] rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#f6f0ea] font-drift-display tracking-tight">
                  Mchat
                </h1>
                <p className="text-xs sm:text-sm text-[#9c8f84] mt-1">
                  Steganographic messaging · Permanent Supabase sync
                </p>
              </div>
              <div className="w-9 h-9 rounded-full bg-[#241e1a] border border-[#362d27] flex items-center justify-center text-[#d4532b] shrink-0">
                <Moon className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#c5b9ae]">Choose workspace mode</span>
                <span className="text-[11px] font-drift-mono text-[#d4532b]">
                  {selectedMode === 'drift' ? 'Drift Mode' : 'Normal Mode'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onModeChange('normal')}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    selectedMode === 'normal'
                      ? 'bg-[#221a16] border-[#d4532b] text-[#f6f0ea]'
                      : 'bg-[#14110f] border-[#2d2621] text-[#b4a79b] hover:border-[#473c35]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold text-[#f6f0ea] flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#d4532b] shrink-0" />
                      Normal Mode
                    </span>
                  </div>
                  <p className="text-xs text-[#9c8f84] leading-relaxed">
                    Classic side-by-side chat list and encrypted cover bubbles.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onModeChange('drift')}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    selectedMode === 'drift'
                      ? 'bg-[#221a16] border-[#d4532b] text-[#f6f0ea]'
                      : 'bg-[#14110f] border-[#2d2621] text-[#b4a79b] hover:border-[#473c35]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold text-[#f6f0ea] flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-[#d4532b] shrink-0" />
                      Drift Mode
                    </span>
                  </div>
                  <p className="text-xs text-[#9c8f84] leading-relaxed">
                    Ephemeral studio stream with visual decay and side-thread branching.
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Live visual preview matching selected mode */}
          <div className="rounded-xl bg-[#13100e] border border-[#2b241f] p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] font-drift-mono text-[#8e8176]">
              <span>
                {selectedMode === 'drift' ? 'Drift Stream Preview' : 'Normal Chat Preview'}
              </span>
              <span className="text-[#d4532b]">
                {selectedMode === 'drift' ? '24h decay' : 'Standard view'}
              </span>
            </div>

            {selectedMode === 'drift' ? (
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl border border-[#2e2620] bg-[#181411] opacity-55 blur-[0.4px]">
                  <div className="flex items-center justify-between text-[11px] font-drift-mono text-[#8e8176] mb-1">
                    <span>Devon</span>
                    <span>09:15</span>
                  </div>
                  <p className="text-xs text-[#cbbeb3]">
                    The stone weir creates a steady 140Hz undertone that blends right in.
                  </p>
                </div>

                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-7 p-3 rounded-xl border border-[#d4532b] bg-[#1c1613]">
                    <div className="flex items-center justify-between text-[11px] font-drift-mono text-[#d4532b] mb-1">
                      <span>Kenji</span>
                      <span>12:05</span>
                    </div>
                    <p className="text-xs text-[#f2ebe4]">
                      Keep the bicycle bell around 04:12 or notch it out?
                    </p>
                  </div>
                  <div className="col-span-5 p-2.5 rounded-xl border border-[#4f3428] bg-[#191411]">
                    <div className="flex items-center justify-between text-[10px] font-drift-mono text-[#d4532b] mb-1">
                      <span>Devon</span>
                      <span>12:18</span>
                    </div>
                    <p className="text-[11px] text-[#d5c8bd] line-clamp-2">
                      Leave it in—anchors the space.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="max-w-[82%] rounded-xl rounded-bl-sm bg-[#221d1a] border border-[#322a25] px-3 py-2">
                  <p className="text-xs text-[#e5dcd4]">
                    Hey, did the audio stems finish exporting on your end?
                  </p>
                </div>
                <div className="ml-auto max-w-[82%] rounded-xl rounded-br-sm bg-[#d4532b] px-3 py-2">
                  <p className="text-xs text-white">
                    Just wrapped the mix pass—sending the cover note now.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Account Creation (2-Step) & Log In */}
        <div className="lg:col-span-7 bg-[#191512] border border-[#2d2621] rounded-2xl p-6 sm:p-7 flex flex-col justify-center">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-xl font-bold text-[#f6f0ea] font-drift-display">
                {authTab === 'signup'
                  ? signupStep === 1
                    ? 'Create Account'
                    : 'Security & Reveal Setup'
                  : 'Log In'}
              </h2>
              <p className="text-xs sm:text-sm text-[#9c8f84] mt-1">
                {authTab === 'signup'
                  ? signupStep === 1
                    ? 'Step 1 of 2 · Enter your Gmail, password, and personal Gemini API key.'
                    : 'Step 2 of 2 · Prompt how messages, camouflage, and control buttons are revealed.'
                  : 'Sign in with your Gmail address and password.'}
              </p>
            </div>
            {authTab === 'signup' && (
              <span className="font-drift-mono text-xs text-[#d4532b] shrink-0 pt-1">
                {signupStep}/2
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#120f0d] border border-[#2d2621] mb-5">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setAuthTab('signup');
                setValidationError(null);
              }}
              className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                authTab === 'signup'
                  ? 'bg-[#261e19] border border-[#d4532b] text-[#f6f0ea]'
                  : 'text-[#9c8f84] hover:text-[#e5dcd4]'
              }`}
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Create Account</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setAuthTab('login');
                setValidationError(null);
              }}
              className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                authTab === 'login'
                  ? 'bg-[#261e19] border border-[#d4532b] text-[#f6f0ea]'
                  : 'text-[#9c8f84] hover:text-[#e5dcd4]'
              }`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Log In</span>
            </button>
          </div>

          {validationError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs sm:text-sm">
              {validationError}
            </div>
          )}

          {authTab === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="mchat-login-email"
                  className="block text-xs font-medium text-[#c5b9ae] mb-1.5"
                >
                  Gmail Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#85786e] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mchat-login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    autoComplete="email"
                    required
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-sm text-[#f6f0ea] placeholder-[#6c6057]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="mchat-login-password"
                  className="block text-xs font-medium text-[#c5b9ae] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#85786e] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mchat-login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-sm text-[#f6f0ea] placeholder-[#6c6057]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#8e8176] hover:text-[#f6f0ea] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] mt-2 rounded-xl bg-[#d4532b] hover:bg-[#e15e35] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{loadingStatus || 'Signing In...'}</span>
                  </>
                ) : (
                  <span>Log In</span>
                )}
              </button>
            </form>
          ) : signupStep === 1 ? (
            <form onSubmit={handleSignupStep1Next} className="space-y-4">
              <div>
                <label
                  htmlFor="mchat-signup-email"
                  className="block text-xs font-medium text-[#c5b9ae] mb-1.5"
                >
                  Gmail Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#85786e] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mchat-signup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    autoComplete="email"
                    required
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-sm text-[#f6f0ea] placeholder-[#6c6057]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="mchat-signup-name"
                  className="block text-xs font-medium text-[#c5b9ae] mb-1.5"
                >
                  Display Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#85786e] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mchat-signup-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Devon"
                    autoComplete="name"
                    required
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-sm text-[#f6f0ea] placeholder-[#6c6057]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="mchat-signup-password"
                  className="block text-xs font-medium text-[#c5b9ae] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#85786e] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mchat-signup-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    autoComplete="new-password"
                    required
                    className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-sm text-[#f6f0ea] placeholder-[#6c6057]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#8e8176] hover:text-[#f6f0ea] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="mchat-signup-gemini-key"
                  className="block text-xs font-medium text-[#c5b9ae] mb-1.5"
                >
                  Gemini API Key
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-[#85786e] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mchat-signup-gemini-key"
                    type={showGeminiKey ? 'text' : 'password'}
                    value={geminiKeyInput}
                    onChange={(e) => setGeminiKeyInput(e.target.value)}
                    placeholder="Paste your Gemini API key (saved with your account)"
                    autoComplete="off"
                    required
                    className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-sm text-[#f6f0ea] placeholder-[#6c6057] font-drift-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGeminiKey((prev) => !prev)}
                    aria-label={showGeminiKey ? 'Hide Gemini API key' : 'Show Gemini API key'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#8e8176] hover:text-[#f6f0ea] cursor-pointer"
                  >
                    {showGeminiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-[#8f8277] mt-1">
                  Saved in the database with your profile so you only need Gmail &amp; password to log in later.
                </p>
              </div>

              <div className="flex items-center justify-between text-xs text-[#9c8f84] pt-1 px-0.5">
                <span className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#d4532b]" />
                  Starting workspace
                </span>
                <span className="font-drift-mono text-[#f2ebe4]">
                  {selectedMode === 'drift' ? 'Drift Mode' : 'Normal Mode'}
                </span>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] rounded-xl bg-[#d4532b] hover:bg-[#e15e35] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{loadingStatus || 'Verifying...'}</span>
                  </>
                ) : (
                  <>
                    <span>Next: Reveal &amp; Camouflage Setup</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignupFinalize} className="space-y-4">
              {/* 1. How to access secret messages */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="signup-reveal-prompt"
                    className="text-xs font-medium text-[#c5b9ae] flex items-center gap-1.5"
                  >
                    <MousePointerClick className="w-3.5 h-3.5 text-[#d4532b]" />
                    <span>How would you like to access secret messages?</span>
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {REVEAL_QUICK_OPTIONS.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={isLoading}
                      onClick={() => setSecretRevealPrompt(opt.prompt)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                        secretRevealPrompt === opt.prompt
                          ? 'bg-[#261a14] border-[#d4532b] text-[#f6f0ea]'
                          : 'bg-[#120f0d] border-[#2d2621] text-[#9c8f84] hover:text-[#f6f0ea]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <textarea
                  id="signup-reveal-prompt"
                  rows={2}
                  value={secretRevealPrompt}
                  onChange={(e) => setSecretRevealPrompt(e.target.value)}
                  disabled={isLoading}
                  placeholder="e.g., Click the message 3 times, or like the message to reveal the real text"
                  className="w-full p-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-xs text-[#f6f0ea] placeholder-[#6c6057] resize-y"
                />
              </div>

              {/* 2. How to camouflage or hide the app */}
              <div className="space-y-1.5">
                <label
                  htmlFor="signup-camo-prompt"
                  className="text-xs font-medium text-[#c5b9ae] flex items-center gap-1.5"
                >
                  <Shield className="w-3.5 h-3.5 text-[#d4532b]" />
                  <span>How would you like the app to be camouflaged or hidden?</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CAMO_QUICK_OPTIONS.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={isLoading}
                      onClick={() => setCamouflagePrompt(opt.prompt)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                        camouflagePrompt === opt.prompt
                          ? 'bg-[#261a14] border-[#d4532b] text-[#f6f0ea]'
                          : 'bg-[#120f0d] border-[#2d2621] text-[#9c8f84] hover:text-[#f6f0ea]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <textarea
                  id="signup-camo-prompt"
                  rows={2}
                  value={camouflagePrompt}
                  onChange={(e) => setCamouflagePrompt(e.target.value)}
                  disabled={isLoading}
                  placeholder="Optional: e.g., Act like a calculator and unlock Mchat when I type 1337 ="
                  className="w-full p-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-xs text-[#f6f0ea] placeholder-[#6c6057] resize-y"
                />
              </div>

              {/* 3. How to hide & reveal (Reveal Rule) & (Security Camouflage) buttons */}
              <div className="space-y-1.5">
                <label
                  htmlFor="signup-controls-prompt"
                  className="text-xs font-medium text-[#c5b9ae] flex items-center gap-1.5"
                >
                  <HideIcon className="w-3.5 h-3.5 text-[#d4532b]" />
                  <span>How should the Reveal Rule &amp; Security Camouflage buttons be hidden and revealed?</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CONTROLS_HIDE_QUICK_OPTIONS.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={isLoading}
                      onClick={() => setControlsHidePrompt(opt.prompt)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                        controlsHidePrompt === opt.prompt
                          ? 'bg-[#261a14] border-[#d4532b] text-[#f6f0ea]'
                          : 'bg-[#120f0d] border-[#2d2621] text-[#9c8f84] hover:text-[#f6f0ea]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <textarea
                  id="signup-controls-prompt"
                  rows={2}
                  value={controlsHidePrompt}
                  onChange={(e) => setControlsHidePrompt(e.target.value)}
                  disabled={isLoading}
                  placeholder="e.g., Hide both buttons until I click Mchat 3 times, or press Ctrl+Shift+H"
                  className="w-full p-2.5 rounded-xl bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-xs text-[#f6f0ea] placeholder-[#6c6057] resize-y"
                />
              </div>

              {camouflagePrompt.trim() && (
                <label className="flex items-center gap-2 text-xs text-[#c5b9ae] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={lockImmediately}
                    onChange={(e) => setLockImmediately(e.target.checked)}
                    disabled={isLoading}
                    className="accent-[#d4532b] rounded cursor-pointer"
                  />
                  <span>Launch straight into the camouflage disguise after account creation</span>
                </label>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setSignupStep(1);
                    setValidationError(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#120f0d] hover:bg-[#1e1916] border border-[#2d2621] text-xs sm:text-sm font-medium text-[#c5b9ae] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#d4532b] hover:bg-[#e15e35] disabled:opacity-50 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{loadingStatus || 'Creating Account...'}</span>
                    </>
                  ) : (
                    <span>
                      Create Account in {selectedMode === 'drift' ? 'Drift' : 'Normal'} Mode
                    </span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
