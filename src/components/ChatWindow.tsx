import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Send } from 'lucide-react';
import { isDbConfigured, supabase } from '../supabaseClient.js';
import { MchatMessage, MchatUser } from '../types';
import { generateMchatCoverMessage } from '../utils/geminiCover';

interface ChatWindowProps {
  currentUser: MchatUser;
  activeChatEmail: string | null;
  messages: MchatMessage[];
  onBackToContacts: () => void;
  onMessageAppended: (msg: MchatMessage) => void;
  onSupabaseError: (message: string) => void;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  currentUser,
  activeChatEmail,
  messages,
  onBackToContacts,
  onMessageAppended,
  onSupabaseError,
}) => {
  const [textInput, setTextInput] = useState('');
  const [hideMessage, setHideMessage] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({});
  const timersRef = useRef<Record<string, number>>({});
  const scrollAnchorRef = useRef<HTMLDivElement>(null);

  const me = currentUser.email.trim().toLowerCase();

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChatEmail]);

  const handleToggleSecret = (msgId: string) => {
    setRevealedMap((prev) => {
      const isOpen = Boolean(prev[msgId]);
      if (timersRef.current[msgId]) {
        window.clearTimeout(timersRef.current[msgId]);
        delete timersRef.current[msgId];
      }

      if (isOpen) {
        const next = { ...prev };
        delete next[msgId];
        return next;
      }

      timersRef.current[msgId] = window.setTimeout(() => {
        setRevealedMap((curr) => {
          const updated = { ...curr };
          delete updated[msgId];
          return updated;
        });
        delete timersRef.current[msgId];
      }, 6000);

      return { ...prev, [msgId]: true };
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatEmail || isSending) return;

    const rawSecretText = textInput.trim();
    if (!rawSecretText) return;

    if (!isDbConfigured) {
      const msg = 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.';
      onSupabaseError(`Message Send Failed: ${msg}`);
      try {
        alert('Message Send Failed: ' + msg);
      } catch {
        // Ignore if alerts are blocked by iframe sandbox
      }
      return;
    }

    const cleanSender = currentUser.email.trim().toLowerCase();
    const cleanRecipient = activeChatEmail.trim().toLowerCase();
    const last5Covers = messages
      .slice(-5)
      .map((m) => m.cover_message)
      .filter((c): c is string => Boolean(c && c.trim()));

    setIsSending(true);

    try {
      // Safe Gemini cover masking (never blocks sending, 4s max + silent fallback)
      const generatedCoverText = await generateMchatCoverMessage(
        rawSecretText,
        last5Covers
      );

      // Exact database insert into public.messages without optimistic fake messages
      const { data, error } = await supabase
        .from('messages')
        .insert([
          {
            sender_email: cleanSender,
            recipient_email: cleanRecipient,
            cover_message: generatedCoverText,
            secret_payload: rawSecretText,
          },
        ])
        .select()
        .single();

      if (error) {
        onSupabaseError(`Message Send Failed: ${error.message}`);
        try {
          alert('Message Send Failed: ' + error.message);
        } catch {
          // Ignore if alerts are blocked by iframe sandbox
        }
        return;
      }

      if (!data) {
        const msg = 'No row returned from Supabase insert.';
        onSupabaseError(`Message Send Failed: ${msg}`);
        try {
          alert('Message Send Failed: ' + msg);
        } catch {
          // Ignore if alerts are blocked by iframe sandbox
        }
        return;
      }

      onMessageAppended(data as MchatMessage);
      setTextInput('');
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error while sending message.';
      onSupabaseError(`Message Send Failed: ${msg}`);
      try {
        alert('Message Send Failed: ' + msg);
      } catch {
        // Ignore if alerts are blocked by iframe sandbox
      }
    } finally {
      setIsSending(false);
    }
  };

  if (!activeChatEmail) {
    return (
      <main className="hidden md:flex flex-1 flex-col items-center justify-center p-8 bg-[#0b0d13] text-center">
        <div className="max-w-sm space-y-2">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#1e232d] border border-white/10 flex items-center justify-center text-purple-300">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-white">Select an Mchat conversation</h2>
          <p className="text-sm text-slate-400">
            Choose a contact on the left or enter a Gmail address under New Chat.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col bg-[#0b0d13] h-full overflow-hidden">
      <div className="h-14 border-b border-white/10 px-3 sm:px-6 flex items-center justify-between gap-3 bg-[#0f121a] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToContacts}
            aria-label="Back to contacts"
            className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/5 text-slate-300 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-9 h-9 rounded-full bg-[#1e232d] border border-white/10 flex items-center justify-center text-sm font-semibold text-purple-300 shrink-0">
            {activeChatEmail.charAt(0).toUpperCase()}
          </div>

          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white truncate font-mono">
              {activeChatEmail}
            </h2>
            <p className="text-[11px] text-slate-400">
              Tap any bubble to reveal secret for 6s
            </p>
          </div>
        </div>

        <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
          {messages.length} {messages.length === 1 ? 'message' : 'messages'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center p-6">
            <p className="text-sm text-slate-400 max-w-sm">
              No messages with <span className="font-mono text-slate-300">{activeChatEmail}</span> yet. Send a message below.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const msgId = String(msg.id);
            const isSent = String(msg.sender_email).trim().toLowerCase() === me;
            const isRevealed = Boolean(revealedMap[msgId]);
            const timeLabel = msg.created_at
              ? new Date(msg.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';

            return (
              <div
                key={msgId}
                className={`flex w-full ${isSent ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`flex flex-col max-w-[82%] sm:max-w-[68%] ${isSent ? 'items-end' : 'items-start'}`}>
                  <button
                    type="button"
                    onClick={() => handleToggleSecret(msgId)}
                    className={`text-left px-4 py-2.5 rounded-2xl transition-all duration-200 cursor-pointer select-text ${
                      isSent
                        ? 'bg-[#3b1d6e] text-white rounded-br-sm'
                        : 'bg-[#1e232d] text-slate-200 rounded-bl-sm'
                    } ${
                      isRevealed
                        ? 'ring-2 ring-purple-400 shadow-[0_0_22px_rgba(168,85,247,0.45)]'
                        : 'hover:brightness-110'
                    }`}
                  >
                    {isRevealed ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-purple-200">
                          <Lock className="w-3 h-3" />
                          <span>Secret payload (6s)</span>
                        </div>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-white">
                          {msg.secret_payload}
                        </p>
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {msg.cover_message}
                      </p>
                    )}
                  </button>

                  {timeLabel && (
                    <span className="text-[11px] font-mono text-slate-500 mt-1 px-1 tabular-nums">
                      {timeLabel}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={scrollAnchorRef} />
      </div>

      <div className="border-t border-white/10 bg-[#0f121a] p-3 sm:p-4 shrink-0 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <form onSubmit={handleSend} className="flex flex-wrap sm:flex-nowrap items-center gap-2 max-w-5xl mx-auto">
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={hideMessage ? 'Typing concealed message...' : 'Type your secret message...'}
            disabled={isSending}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            style={{
              color: hideMessage ? 'transparent' : '#f1f5f9',
              caretColor: '#a855f7',
            }}
            className="flex-1 min-w-[200px] min-h-[44px] px-4 py-2.5 rounded-xl bg-[#090b10] border border-white/10 focus:border-purple-400 focus:outline-none text-sm placeholder-slate-500"
          />

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
            <button
              type="button"
              role="switch"
              aria-checked={hideMessage}
              onClick={() => setHideMessage((prev) => !prev)}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hideMessage
                  ? 'bg-purple-500/20 border-purple-400/60 text-purple-200'
                  : 'bg-[#090b10] border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              {hideMessage ? (
                <EyeOff className="w-4 h-4 text-purple-300" />
              ) : (
                <Eye className="w-4 h-4 text-slate-400" />
              )}
              <span>Hide Message</span>
            </button>

            <button
              type="submit"
              disabled={!textInput.trim() || isSending}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#3b1d6e] hover:bg-[#4b278a] disabled:opacity-45 text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {isSending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending</span>
                </>
              ) : (
                <>
                  <span>Send</span>
                  <Send className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
};
