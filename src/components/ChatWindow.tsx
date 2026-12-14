import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  Loader2,
  Lock,
  MessageSquare,
  MousePointerClick,
  Send,
  ThumbsUp,
  Users,
} from 'lucide-react';
import { isDbConfigured, supabase } from '../supabaseClient.js';
import {
  ChatMaskingConfig,
  KnownPersonProfile,
  MchatMessage,
  MchatUser,
  RevealRuleConfig,
} from '../types';
import {
  generateMchatCoverMessage,
  prewarmMchatLocalContext,
} from '../utils/geminiCover';
import {
  isGroupChatId,
  normalizeGroupMembers,
  parseStoredPayload,
  serializeGroupPayload,
} from '../utils/groupMessages';

interface ChatWindowProps {
  currentUser: MchatUser;
  activeChatEmail: string | null;
  activeChatDisplayName: string;
  activeGroupMembers?: string[];
  knownProfiles?: KnownPersonProfile[];
  messages: MchatMessage[];
  revealRule: RevealRuleConfig;
  chatMaskingConfig: ChatMaskingConfig;
  showSecurityControls?: boolean;
  onSecretKeywordInput?: (text: string) => boolean;
  onOpenRevealRule: () => void;
  onOpenApiKey: () => void;
  onOpenMaskingSetup?: () => void;
  onBackToContacts: () => void;
  onMessageAppended: (msg: MchatMessage) => void;
  onSupabaseError: (message: string) => void;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  currentUser,
  activeChatEmail,
  activeChatDisplayName,
  activeGroupMembers = [],
  knownProfiles = [],
  messages,
  revealRule,
  chatMaskingConfig,
  showSecurityControls = true,
  onSecretKeywordInput,
  onOpenRevealRule,
  onOpenApiKey,
  onOpenMaskingSetup,
  onBackToContacts,
  onMessageAppended,
  onSupabaseError,
}) => {
  const [textInput, setTextInput] = useState('');
  const [hideMessage, setHideMessage] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({});
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});

  const timersRef = useRef<Record<string, number>>({});
  const holdTimersRef = useRef<Record<string, number>>({});
  const tapStateRef = useRef<Record<string, { count: number; lastTapMs: number }>>({});
  const timestampTapRef = useRef<Record<string, { count: number; lastTapMs: number }>>({});
  const scrollAnchorRef = useRef<HTMLDivElement>(null);

  const me = currentUser.email.trim().toLowerCase();
  const isGroupChat = Boolean(
    activeChatEmail && (isGroupChatId(activeChatEmail) || chatMaskingConfig.isGroup)
  );
  const resolvedGroupMembers = React.useMemo(
    () =>
      normalizeGroupMembers(
        activeGroupMembers.length > 0
          ? activeGroupMembers
          : chatMaskingConfig.groupMembers || [],
        me
      ),
    [activeGroupMembers, chatMaskingConfig.groupMembers, me]
  );

  const resolveSenderDisplay = useCallback(
    (senderEmail: string): string => {
      const clean = senderEmail.trim().toLowerCase();
      if (clean === me) {
        return currentUser.username || currentUser.display_name || 'You';
      }
      if (chatMaskingConfig.enabled) {
        const peerIndex = resolvedGroupMembers
          .filter((m) => m !== me)
          .indexOf(clean);
        return peerIndex >= 0 ? `Member ${peerIndex + 1}` : 'Member';
      }
      const matched = knownProfiles.find(
        (p) => p.email.trim().toLowerCase() === clean
      );
      if (matched?.name) return matched.name;
      return clean.split('@')[0] || 'Member';
    },
    [me, currentUser.username, currentUser.display_name, chatMaskingConfig.enabled, resolvedGroupMembers, knownProfiles]
  );

  useEffect(() => {
    const timers = timersRef.current;
    const holdTimers = holdTimersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
      Object.values(holdTimers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Clear ephemeral reveals when switching chats or changing reveal rules
  useEffect(() => {
    Object.values(timersRef.current).forEach((id) => window.clearTimeout(id));
    Object.values(holdTimersRef.current).forEach((id) => window.clearTimeout(id));
    timersRef.current = {};
    holdTimersRef.current = {};
    tapStateRef.current = {};
    timestampTapRef.current = {};
    setRevealedMap({});
    setLikedMap({});
  }, [activeChatEmail, revealRule.triggerType, revealRule.requiredCount]);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChatEmail]);

  useEffect(() => {
    if (activeChatEmail && chatMaskingConfig.enabled && currentUser.gemini_api_key) {
      prewarmMchatLocalContext(chatMaskingConfig.regionHint, currentUser.gemini_api_key);
    }
  }, [activeChatEmail, chatMaskingConfig.enabled, chatMaskingConfig.regionHint, currentUser.gemini_api_key]);

  const hideSecret = useCallback((msgId: string) => {
    if (timersRef.current[msgId]) {
      window.clearTimeout(timersRef.current[msgId]);
      delete timersRef.current[msgId];
    }
    setRevealedMap((prev) => {
      if (!prev[msgId]) return prev;
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    setLikedMap((prev) => {
      if (!prev[msgId]) return prev;
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
  }, []);

  const revealSecret = useCallback(
    (msgId: string) => {
      if (timersRef.current[msgId]) {
        window.clearTimeout(timersRef.current[msgId]);
        delete timersRef.current[msgId];
      }

      setRevealedMap((prev) => ({ ...prev, [msgId]: true }));

      if (revealRule.revealDurationMs > 0) {
        timersRef.current[msgId] = window.setTimeout(() => {
          hideSecret(msgId);
        }, revealRule.revealDurationMs);
      }
    },
    [revealRule.revealDurationMs, hideSecret]
  );

  const handleMessageTap = useCallback(
    (msgId: string) => {
      if (revealRule.triggerType === 'like_reaction') {
        // Also support quick double-tap on the bubble itself to like & reveal
        const now = Date.now();
        const prevTap = tapStateRef.current[msgId];
        const count = prevTap && now - prevTap.lastTapMs < 450 ? prevTap.count + 1 : 1;
        tapStateRef.current[msgId] = { count, lastTapMs: now };
        if (count >= 2) {
          tapStateRef.current[msgId] = { count: 0, lastTapMs: 0 };
          setLikedMap((prev) => {
            const nextLiked = !prev[msgId];
            if (nextLiked) {
              revealSecret(msgId);
            } else {
              hideSecret(msgId);
            }
            return { ...prev, [msgId]: nextLiked };
          });
        }
        return;
      }

      if (revealRule.triggerType !== 'multi_click' && revealRule.triggerType !== 'double_click') {
        return;
      }

      if (revealedMap[msgId]) {
        hideSecret(msgId);
        return;
      }

      const required = revealRule.triggerType === 'double_click' ? 2 : Math.max(1, revealRule.requiredCount);
      if (required === 1) {
        revealSecret(msgId);
        return;
      }

      const now = Date.now();
      const prevTap = tapStateRef.current[msgId];
      const count = prevTap && now - prevTap.lastTapMs < 1500 ? prevTap.count + 1 : 1;
      tapStateRef.current[msgId] = { count, lastTapMs: now };

      if (count >= required) {
        tapStateRef.current[msgId] = { count: 0, lastTapMs: 0 };
        revealSecret(msgId);
      }
    },
    [revealRule, revealedMap, revealSecret, hideSecret]
  );

  const handleLikeToggle = useCallback(
    (msgId: string) => {
      setLikedMap((prev) => {
        const nextLiked = !prev[msgId];
        if (nextLiked) {
          revealSecret(msgId);
        } else {
          hideSecret(msgId);
        }
        return { ...prev, [msgId]: nextLiked };
      });
    },
    [revealSecret, hideSecret]
  );

  const handleHoldStart = useCallback(
    (msgId: string) => {
      if (revealRule.triggerType !== 'long_press') return;
      if (holdTimersRef.current[msgId]) {
        window.clearTimeout(holdTimersRef.current[msgId]);
      }
      holdTimersRef.current[msgId] = window.setTimeout(() => {
        delete holdTimersRef.current[msgId];
        if (revealedMap[msgId]) {
          hideSecret(msgId);
        } else {
          revealSecret(msgId);
        }
      }, Math.max(350, revealRule.holdMs || 1200));
    },
    [revealRule.triggerType, revealRule.holdMs, revealedMap, revealSecret, hideSecret]
  );

  const handleHoldEnd = useCallback((msgId: string) => {
    if (holdTimersRef.current[msgId]) {
      window.clearTimeout(holdTimersRef.current[msgId]);
      delete holdTimersRef.current[msgId];
    }
  }, []);

  const handleTimestampTap = useCallback(
    (msgId: string) => {
      if (revealRule.triggerType !== 'timestamp_click') return;
      if (revealedMap[msgId]) {
        hideSecret(msgId);
        return;
      }
      const required = Math.max(1, revealRule.requiredCount);
      const now = Date.now();
      const prevTap = timestampTapRef.current[msgId];
      const count = prevTap && now - prevTap.lastTapMs < 1500 ? prevTap.count + 1 : 1;
      timestampTapRef.current[msgId] = { count, lastTapMs: now };
      if (count >= required) {
        timestampTapRef.current[msgId] = { count: 0, lastTapMs: 0 };
        revealSecret(msgId);
      }
    },
    [revealRule.triggerType, revealRule.requiredCount, revealedMap, revealSecret, hideSecret]
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawSecretText = textInput.trim();
    if (!rawSecretText) return;

    if (onSecretKeywordInput?.(rawSecretText)) {
      setTextInput('');
      return;
    }

    if (!activeChatEmail || isSending) return;

    if (!isDbConfigured) {
      const msg = 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.';
      onSupabaseError(`Message Send Failed: ${msg}`);
      return;
    }

    const cleanSender = currentUser.email.trim().toLowerCase();
    const cleanRecipient = activeChatEmail.trim().toLowerCase();
    const recentHistory = messages
      .slice(-24)
      .filter((m) => Boolean(m.cover_message && m.cover_message.trim()))
      .map((m) => {
        const sender = String(m.sender_email).trim().toLowerCase();
        const isMine = sender === cleanSender;
        const ts = m.created_at
          ? new Date(m.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })
          : undefined;
        return {
          role: (isMine ? 'me' : 'them') as 'me' | 'them',
          text: m.cover_message.trim(),
          senderName: isGroupChat ? resolveSenderDisplay(sender) : undefined,
          timestamp: ts,
          createdAtIso: m.created_at || undefined,
        };
      });

    setIsSending(true);

    try {
      const groupMemberNames = isGroupChat
        ? resolvedGroupMembers
            .filter((m) => m !== cleanSender)
            .map((m) => resolveSenderDisplay(m))
        : undefined;

      const generatedCoverText = chatMaskingConfig.enabled
        ? await generateMchatCoverMessage(
            rawSecretText,
            recentHistory,
            currentUser.gemini_api_key,
            {
              maskingPersona: chatMaskingConfig.personaPrompt,
              senderLabel:
                currentUser.username ||
                currentUser.display_name ||
                'User',
              partnerLabel: activeChatDisplayName || 'Contact',
              toneStyle: chatMaskingConfig.toneStyle,
              ageProfile: chatMaskingConfig.ageProfile,
              regionHint: chatMaskingConfig.regionHint,
              isGroup: isGroupChat,
              groupMemberNames,
            }
          )
        : rawSecretText;

      if (isGroupChat) {
        const otherRecipients = resolvedGroupMembers.filter((m) => m !== cleanSender);
        const targets = otherRecipients.length > 0 ? otherRecipients : [cleanSender];
        const storedGroupPayload = serializeGroupPayload(rawSecretText, {
          id: cleanRecipient,
          name: activeChatDisplayName || 'Group Chat',
          members: resolvedGroupMembers,
        });

        const rowsToInsert = targets.map((recipient) => ({
          sender_email: cleanSender,
          recipient_email: recipient,
          cover_message: generatedCoverText,
          secret_payload: storedGroupPayload,
        }));

        const { data, error } = await supabase
          .from('messages')
          .insert(rowsToInsert)
          .select();

        if (error) {
          onSupabaseError(`Message Send Failed: ${error.message}`);
          return;
        }

        if (!data || data.length === 0) {
          onSupabaseError('Message Send Failed: No row returned from Supabase insert.');
          return;
        }

        onMessageAppended(data[0] as MchatMessage);
        setTextInput('');
        return;
      }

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
        return;
      }

      if (!data) {
        const msg = 'No row returned from Supabase insert.';
        onSupabaseError(`Message Send Failed: ${msg}`);
        return;
      }

      onMessageAppended(data as MchatMessage);
      setTextInput('');
    } catch (err: any) {
      const msg = err?.message || 'Unexpected error while sending message.';
      onSupabaseError(`Message Send Failed: ${msg}`);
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
          <h2 className="text-base font-semibold text-white">Select a HYEON conversation</h2>
          <p className="text-sm text-slate-400">
            Choose a contact on the left or enter a mail ID under New Chat.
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
            {isGroupChat ? (
              <Users className="w-4 h-4" />
            ) : (
              (activeChatDisplayName || 'C').charAt(0).toUpperCase()
            )}
          </div>

          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white truncate">
              {activeChatDisplayName}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {isGroupChat ? `${resolvedGroupMembers.length} members · ` : ''}
              {showSecurityControls
                ? chatMaskingConfig.enabled
                  ? `${chatMaskingConfig.presetLabel || 'LLM Masked'} · ${revealRule.summary}`
                  : 'Normal chat (unmasked)'
                : 'Messages synced via Supabase'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {showSecurityControls && onOpenMaskingSetup && (
            <button
              type="button"
              data-tour="masking-btn"
              onClick={onOpenMaskingSetup}
              title="Configure how messages in this chat are masked"
              className="min-h-[36px] px-2.5 sm:px-3 py-1 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-purple-300 shrink-0" />
              <span className="hidden sm:inline">
                {chatMaskingConfig.enabled
                  ? chatMaskingConfig.presetLabel || 'Masking On'
                  : 'Masking Off'}
              </span>
              <span className="sm:hidden">Mask</span>
            </button>
          )}

          {showSecurityControls && (
            <>
              <button
                type="button"
                data-tour="reveal-rule-btn"
                onClick={onOpenRevealRule}
                title="Customize how hidden messages open or appear"
                className="min-h-[36px] px-2.5 sm:px-3 py-1 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MousePointerClick className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                <span className="hidden sm:inline">Reveal Rule</span>
                <span className="sm:hidden">Rule</span>
              </button>

              <button
                type="button"
                data-tour="api-key-btn"
                onClick={onOpenApiKey}
                title="Change your personal Gemini API key"
                className="min-h-[36px] px-2.5 sm:px-3 py-1 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                <span className="hidden sm:inline">Change API Key</span>
                <span className="sm:hidden">API Key</span>
              </button>
            </>
          )}

          <span className="hidden lg:inline text-xs font-mono text-slate-400 tabular-nums shrink-0">
            {messages.length} {messages.length === 1 ? 'message' : 'messages'}
          </span>
        </div>
      </div>

      <div data-tour="chat-stream" className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center p-6">
            <p className="text-sm max-w-sm text-slate-400">
              No messages with{' '}
              <span className="font-semibold text-slate-200">
                {activeChatDisplayName}
              </span>{' '}
              yet. Send a message below.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const msgId = String(msg.id);
            const senderEmail = String(msg.sender_email).trim().toLowerCase();
            const isSent = senderEmail === me;
            const decoded = parseStoredPayload(msg);
            const hasHiddenPayload = decoded.hasHiddenPayload;
            const isRevealed = Boolean(revealedMap[msgId]) && hasHiddenPayload;
            const isLiked = Boolean(likedMap[msgId]);
            const isLikeMode = revealRule.triggerType === 'like_reaction' && hasHiddenPayload;
            const LikeIcon = revealRule.likeIcon === 'thumbsup' ? ThumbsUp : Heart;
            const incomingSenderLabel =
              isGroupChat && !isSent ? resolveSenderDisplay(senderEmail) : null;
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
                  {incomingSenderLabel && (
                    <span className="text-[11px] font-medium text-purple-300/90 mb-0.5 px-1">
                      {incomingSenderLabel}
                    </span>
                  )}
                  <div className={`flex items-end gap-2 ${isSent ? 'flex-row-reverse' : 'flex-row'}`}>
                    <button
                      type="button"
                      onClick={() => handleMessageTap(msgId)}
                      onPointerDown={() => handleHoldStart(msgId)}
                      onPointerUp={() => handleHoldEnd(msgId)}
                      onPointerLeave={() => handleHoldEnd(msgId)}
                      onPointerCancel={() => handleHoldEnd(msgId)}
                      className={`text-left px-4 py-2.5 rounded-2xl transition-all duration-200 select-text ${
                        hasHiddenPayload ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        isSent
                          ? 'bg-[#3b1d6e] text-white rounded-br-sm'
                          : 'bg-[#1e232d] text-slate-200 rounded-bl-sm'
                      } ${
                        isRevealed
                          ? 'ring-2 ring-purple-400 shadow-[0_0_22px_rgba(168,85,247,0.45)]'
                          : hasHiddenPayload
                          ? 'hover:brightness-110'
                          : ''
                      }`}
                    >
                      {isRevealed ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-mono text-purple-200">
                            <Lock className="w-3 h-3" />
                            <span>
                              Secret payload
                              {revealRule.revealDurationMs > 0
                                ? ` (${Math.round(revealRule.revealDurationMs / 1000)}s)`
                                : ''}
                            </span>
                          </div>
                          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-white">
                            {decoded.secretText}
                          </p>
                        </div>
                      ) : (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {msg.cover_message}
                        </p>
                      )}
                    </button>

                    {isLikeMode && (
                      <button
                        type="button"
                        onClick={() => handleLikeToggle(msgId)}
                        aria-label={isLiked ? 'Unlike message' : 'Like message'}
                        className={`min-h-[34px] min-w-[34px] rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                          isLiked
                            ? 'bg-rose-500/20 border-rose-400/70 text-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.35)] scale-105'
                            : 'bg-[#121620] border-white/10 text-slate-400 hover:text-rose-300 hover:border-rose-400/40'
                        }`}
                      >
                        <LikeIcon className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                      </button>
                    )}
                  </div>

                  {timeLabel && (
                    <button
                      type="button"
                      onClick={() => handleTimestampTap(msgId)}
                      className={`text-[11px] font-mono text-slate-500 mt-1 px-1 tabular-nums ${
                        revealRule.triggerType === 'timestamp_click'
                          ? 'hover:text-purple-300 cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      {timeLabel}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={scrollAnchorRef} />
      </div>

      <div data-tour="composer-bar" className="border-t border-white/10 bg-[#0f121a] p-3 sm:p-4 shrink-0 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <form onSubmit={handleSend} className="flex flex-wrap sm:flex-nowrap items-center gap-2 max-w-5xl mx-auto">
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={
              hideMessage
                ? 'Typing concealed message...'
                : chatMaskingConfig.enabled && showSecurityControls
                ? 'Type your secret message...'
                : 'Type a message...'
            }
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
