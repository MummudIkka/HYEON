import React, { useState, useEffect, useRef } from 'react';
import { 
  Lock, 
  Unlock, 
  Send, 
  Eye, 
  EyeOff, 
  Shield, 
  Sparkles, 
  Terminal, 
  LogOut, 
  Key, 
  Radio, 
  Check, 
  Copy, 
  ArrowRight,
  Cpu,
  Layers
} from 'lucide-react';
import { supabase, SupabaseMessagePayload } from './services/supabaseClient';
import { generateSteganoCover } from './services/geminiService';
import { PersonaConfig } from './types';

const DEFAULT_PERSONA: PersonaConfig = {
  displayName: 'Alex',
  relationship: 'Friend & longtime colleague',
  traits: 'Casual, interested in sports, tech, coffee & weekend plans',
  location: 'Metro Node',
  writingStyle: 'Casual texting style, natural everyday flow',
  backgroundDossier: 'Works in software, meets for weekend coffee and badminton',
};

export default function App() {
  // -------------------------------------------------------------
  // 1. BASELINE SINGLE-ROOM ARCHITECTURE & LOCAL IN-MEMORY GATEWAY
  // -------------------------------------------------------------
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [localUsernameState, setLocalUsernameState] = useState<string>('operator');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [usernameInput, setUsernameInput] = useState<string>('operator');
  const [authError, setAuthError] = useState<string | null>(null);

  // -------------------------------------------------------------
  // 2. REAL-TIME DATA PIPELINE & MESSAGE STREAM STATE
  // -------------------------------------------------------------
  const [messages, setMessages] = useState<SupabaseMessagePayload[]>([]);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // -------------------------------------------------------------
  // 3. TEXT COMPOSER & SERVERLESS LLM MASKING STATE
  // -------------------------------------------------------------
  const [secretInputText, setSecretInputText] = useState<string>('');
  const [isGeneratingCover, setIsGeneratingCover] = useState<boolean>(false);
  const [lastCoverPreview, setLastCoverPreview] = useState<string | null>(null);

  // -------------------------------------------------------------
  // 4. INDEPENDENT "HIDE MESSAGE" TYPOGRAPHY SWITCH
  // -------------------------------------------------------------
  const [isHideMessageOn, setIsHideMessageOn] = useState<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Scroll viewport down when new messages append
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGeneratingCover]);

  // Append incoming message row directly to the monolithic viewport canvas
  const appendBubbleToViewport = (newRow: SupabaseMessagePayload) => {
    if (!newRow) return;
    setMessages((prev) => {
      // Prevent duplicate rendering
      if (newRow.id && prev.some((m) => m.id === newRow.id)) {
        return prev;
      }
      return [...prev, newRow];
    });
  };

  // -------------------------------------------------------------
  // 5. DIRECT SUPABASE REAL-TIME SUBSCRIBER & INITIAL TABLE FETCH
  // -------------------------------------------------------------
  useEffect(() => {
    if (!isAuthenticated) return;

    // Load initial message history from shared messages table
    supabase
      .from('messages')
      .select()
      .then(({ data }) => {
        if (data && Array.isArray(data)) {
          setMessages(
            data.map((m: any) => ({
              id: m.id,
              sender_name: m.sender_name || m.sender || m.sender_email || 'Anonymous',
              cover_message: m.cover_message !== undefined ? m.cover_message : (m.coverText || m.text || ''),
              secret_payload: m.secret_payload !== undefined ? m.secret_payload : (m.truePayload || ''),
              created_at: m.created_at || m.timestamp || new Date().toISOString(),
              timestamp: m.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            }))
          );
        }
      });

    // Active client-side subscriber listening to shared table via public_room channel
    const subscription = supabase
      .channel('public_room')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          appendBubbleToViewport(payload.new);
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [isAuthenticated]);

  // -------------------------------------------------------------
  // AUTHENTICATION HANDLERS (Local In-Memory Evaluation)
  // -------------------------------------------------------------
  const handleAuthenticate = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const cleanUser = usernameInput.trim();
    const cleanPass = passwordInput.trim();

    if (!cleanUser) {
      setAuthError('Please specify a valid Username.');
      return;
    }
    if (!cleanPass) {
      setAuthError('Please enter the Master Password.');
      return;
    }

    // Authenticate session in memory (RAM), mount the primary chat canvas
    setLocalUsernameState(cleanUser);
    setIsAuthenticated(true);
    setPasswordInput('');
  };

  const handleLockSession = () => {
    // Purge session variables from React RAM and return to gateway overlay
    setIsAuthenticated(false);
    setPasswordInput('');
    setSecretInputText('');
    setRevealedIds({});
  };

  // -------------------------------------------------------------
  // MESSAGE TRANSMISSION HANDLER (Supabase Insert + LLM Masking)
  // -------------------------------------------------------------
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trueSensitiveMessageInputText = secretInputText.trim();
    if (!trueSensitiveMessageInputText || isGeneratingCover) return;

    setSecretInputText('');
    setIsGeneratingCover(true);

    try {
      // 1. Serverless LLM text translation engine warps secret into mundane cover sentence
      const recentCovers = messages.map((m) => m.cover_message).slice(-5);
      const llmResult = await generateSteganoCover(
        trueSensitiveMessageInputText,
        DEFAULT_PERSONA,
        recentCovers
      );
      const generatedMundaneCoverTextString = llmResult.coverText;
      setLastCoverPreview(generatedMundaneCoverTextString);

      // 2. Direct Supabase Data Pipeline: execute asynchronous insert query targeting live 'messages' table
      await supabase.from('messages').insert([
        {
          sender_name: localUsernameState,
          cover_message: generatedMundaneCoverTextString,
          secret_payload: trueSensitiveMessageInputText,
        },
      ]);
    } catch (err) {
      console.error('[Transmission Error]:', err);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  const toggleSecretReveal = (id?: string) => {
    if (!id) return;
    setRevealedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const copySecretToClipboard = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // -------------------------------------------------------------
  // VIEWPORT OVERLAY: SIMPLE INITIAL LOCKSCREEN / GATEWAY
  // -------------------------------------------------------------
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full bg-[#08090d] text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 select-none font-sans relative overflow-hidden">
        {/* Subtle Background Ambience Grid */}
        <div 
          className="absolute inset-0 opacity-[0.035] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="w-full max-w-sm z-10 flex flex-col items-center text-center">
          {/* Emblem Icon */}
          <div className="w-16 h-16 rounded-2xl bg-[#0f121a] border border-[#1b212f] flex items-center justify-center mb-4 shadow-2xl relative">
            <div className="absolute inset-0 rounded-2xl bg-cyan-500/10 blur-xl opacity-60 pointer-events-none" />
            <Lock className="w-7 h-7 text-cyan-400 relative z-10" />
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white mb-1">
            shh..
          </h1>
          <p className="text-xs text-zinc-400 mb-6 max-w-xs leading-relaxed font-mono">
            Steganographic Enclave // Terminal Gateway
          </p>

          {authError && (
            <div className="w-full mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-left">
              {authError}
            </div>
          )}

          {/* Gateway Form: Exactly two fields (Username & Master Password) */}
          <form onSubmit={handleAuthenticate} className="w-full space-y-4 text-left">
            <div>
              <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                <span>Username</span>
              </label>
              <input
                type="text"
                required
                autoFocus
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="e.g. operator, cipher, shadow"
                className="w-full px-4 py-2.5 bg-[#0f121a] border border-[#1d2333] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-cyan-500/60 transition-colors font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-zinc-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Master Password</span>
                </span>
                <span className="text-[10px] text-zinc-500 font-mono">RAM Session</span>
              </label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter master password"
                className="w-full px-4 py-2.5 bg-[#0f121a] border border-[#1d2333] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-cyan-500/60 transition-colors font-mono"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 mt-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>Authenticate & Enter</span>
            </button>
          </form>

          <div className="mt-8 flex items-center justify-center gap-2 text-[10px] font-mono text-zinc-500">
            <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
            <span>DIRECT SUPABASE REAL-TIME CHANNEL ARMED</span>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // MONOLITHIC SINGLE-ROOM MESSAGING VIEWPORT
  // -------------------------------------------------------------
  return (
    <div className="flex flex-col h-screen w-screen bg-[#08090d] text-slate-100 font-sans select-none overflow-hidden">
      {/* Monolithic Top Navigation Bar */}
      <header className="h-14 border-b border-[#171c28] px-4 sm:px-6 flex items-center justify-between bg-[#0b0e15]/95 backdrop-blur-md shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/30 flex items-center justify-center font-mono font-bold text-xs text-cyan-300">
            shh
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-xs text-white tracking-wide">
                #public-room
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
            </div>
            <div className="text-[10px] font-mono text-zinc-400">
              Authenticated: <span className="text-cyan-300">@{localUsernameState}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono text-zinc-400 px-2.5 py-1 rounded-lg bg-[#0f131c] border border-[#1c2233]">
            <Radio className="w-3 h-3 text-cyan-400" />
            <span>Supabase Sync Active</span>
          </div>

          <button
            onClick={handleLockSession}
            title="Lock Session and Wipe RAM"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#121622] hover:bg-[#1a2133] border border-[#222b40] hover:border-cyan-500/40 text-zinc-300 hover:text-white rounded-lg text-xs font-mono transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-zinc-400" />
            <span>Lock</span>
          </button>
        </div>
      </header>

      {/* Main Single-Room Chat Canvas */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 p-6 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#0f121a] border border-[#1b212f] flex items-center justify-center text-cyan-400">
              <Shield className="w-6 h-6" />
            </div>
            <div className="text-xs font-mono text-zinc-400 font-medium">
              Secure Single-Room Canvas Initialized
            </div>
            <p className="text-[11px] text-zinc-500 max-w-sm leading-relaxed">
              Every message dispatched through this viewport is translated into a mundane cover sentence by the background serverless LLM, while the true secret payload is preserved securely in Supabase.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const senderName = msg.sender_name || 'Anonymous';
            const isSelf = senderName.toLowerCase() === localUsernameState.toLowerCase();
            const isRevealed = Boolean(msg.id && revealedIds[msg.id]);

            return (
              <div
                key={msg.id || idx}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'} transition-all`}
              >
                {/* Sender Tag & Timestamp */}
                <div className="flex items-center gap-2 mb-1 px-1">
                  <span className="text-[10px] font-mono font-semibold text-zinc-400">
                    @{msg.sender_name}
                  </span>
                  <span className="text-[9px] font-mono text-zinc-500">
                    {msg.timestamp || 'just now'}
                  </span>
                  {isSelf && (
                    <span className="text-[9px] font-mono text-cyan-400/80">
                      SENT
                    </span>
                  )}
                </div>

                {/* Message Bubble Container */}
                <div
                  className={`max-w-xl rounded-2xl p-3.5 shadow-md border transition-all ${
                    isSelf
                      ? 'bg-[#101522] border-[#1e273e] text-zinc-100 rounded-tr-sm'
                      : 'bg-[#0e1118] border-[#1a202d] text-zinc-200 rounded-tl-sm'
                  }`}
                >
                  {/* Benign Cover Message Rendered by Default */}
                  <div className="text-xs sm:text-[13px] leading-relaxed text-zinc-200">
                    {msg.cover_message || 'Transmitted cover message placeholder'}
                  </div>

                  {/* Steganographic Secret Reveal Area */}
                  {msg.secret_payload && (
                    <div className="mt-2.5 pt-2 border-t border-[#181f2f]/80">
                      {isRevealed ? (
                        <div className="mt-1 p-2.5 rounded-xl bg-cyan-950/20 border border-cyan-500/30 text-cyan-200 font-mono text-xs space-y-1.5 animate-in fade-in duration-200">
                          <div className="flex items-center justify-between text-[10px] text-cyan-400">
                            <span className="flex items-center gap-1 font-semibold uppercase tracking-wider">
                              <Sparkles className="w-3 h-3 text-cyan-300" />
                              Secret Payload (Unmasked)
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => msg.id && copySecretToClipboard(msg.id, msg.secret_payload)}
                                className="px-1.5 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-[10px] transition-colors cursor-pointer"
                              >
                                {copiedId === msg.id ? 'Copied' : 'Copy'}
                              </button>
                              <button
                                onClick={() => toggleSecretReveal(msg.id)}
                                className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] transition-colors cursor-pointer"
                              >
                                Conceal
                              </button>
                            </div>
                          </div>
                          <div className="select-text whitespace-pre-wrap break-words leading-relaxed text-cyan-100">
                            {msg.secret_payload}
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleSecretReveal(msg.id)}
                          className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-500 hover:text-cyan-400 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Tap to reveal hidden secret payload</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Dynamic LLM Masking In-Flight Indicator */}
        {isGeneratingCover && (
          <div className="flex items-center gap-2 text-xs text-cyan-400 font-mono p-2 rounded-xl bg-cyan-950/20 border border-cyan-500/20 animate-pulse max-w-sm">
            <Sparkles className="w-3.5 h-3.5 animate-spin" />
            <span>LLM translation engine warping secret into cover text...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* ------------------------------------------------------------- */}
      {/* 4. MECHANICAL "HIDE MESSAGE" SWITCH & INPUT ENTRY BAR */}
      {/* ------------------------------------------------------------- */}
      <footer className="border-t border-[#171c28] bg-[#0b0e15]/95 backdrop-blur-md p-3 sm:p-4 shrink-0">
        <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto space-y-2.5">
          {/* Mechanical Toggle Switch: "Hide Message" */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <label 
                htmlFor="hide-message-toggle" 
                className="flex items-center gap-2 cursor-pointer select-none"
              >
                {/* Mechanical Slide Switch */}
                <div className="relative inline-flex items-center cursor-pointer">
                  <input
                    id="hide-message-toggle"
                    type="checkbox"
                    checked={isHideMessageOn}
                    onChange={(e) => setIsHideMessageOn(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-[#171c29] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-cyan-500 peer-checked:after:bg-black" />
                </div>
                <span className="text-xs font-mono font-medium text-zinc-300 hover:text-white transition-colors">
                  Hide Message
                </span>
              </label>

              {isHideMessageOn ? (
                <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/30 flex items-center gap-1">
                  <EyeOff className="w-3 h-3" />
                  <span>Typography Hidden (Invisible Keystrokes)</span>
                </span>
              ) : (
                <span className="text-[10px] font-mono text-zinc-500 hidden sm:inline">
                  Standard Text Visibility
                </span>
              )}
            </div>

            <div className="text-[10px] font-mono text-zinc-500 flex items-center gap-1.5">
              <Cpu className="w-3 h-3 text-cyan-400" />
              <span>Background LLM Engine Armed</span>
            </div>
          </div>

          {/* Text Input Container with Dynamic Font Color Property */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={secretInputText}
                onChange={(e) => setSecretInputText(e.target.value)}
                placeholder={
                  isHideMessageOn 
                    ? "Type secret payload... (Typography color matches background box - invisible to onlookers)"
                    : "Type sensitive secret message... (Will be steganographically masked on the viewport)"
                }
                style={{
                  // When switched ON, dynamically change inline CSS typography font color property
                  // to match its dark background box color exactly (#0f121a), rendering typed characters
                  // completely invisible to onlookers during entry.
                  color: isHideMessageOn ? '#0f121a' : '#ffffff',
                  backgroundColor: '#0f121a',
                  caretColor: isHideMessageOn ? '#0f121a' : '#00f2ff',
                }}
                className="w-full px-4 py-3 border border-[#1e2536] rounded-xl text-xs sm:text-[13px] placeholder-zinc-500 focus:outline-none focus:border-cyan-500/60 transition-colors font-mono"
              />

              {isHideMessageOn && secretInputText.length > 0 && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-cyan-400/70 pointer-events-none">
                  {secretInputText.length} chars (stealth)
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!secretInputText.trim() || isGeneratingCover}
              className="px-4 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-black font-semibold rounded-xl text-xs shadow-lg transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </footer>
    </div>
  );
}
