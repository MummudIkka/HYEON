import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Eye,
  EyeOff,
  Gamepad2,
  GitBranch,
  Heart,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  MousePointerClick,
  Plus,
  QrCode,
  Shield,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { isDbConfigured, supabase } from '../supabaseClient.js';
import {
  ChatMaskingConfig,
  DriftBranchNote,
  DriftDecayHours,
  KnownPersonProfile,
  MchatContact,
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
import { isValidEmailAddress } from '../utils/personLookup';

interface DriftWorkspaceProps {
  currentUser: MchatUser;
  contacts: MchatContact[];
  knownProfiles: KnownPersonProfile[];
  activeChatEmail: string | null;
  activeChatDisplayName: string;
  activeGroupMembers?: string[];
  messages: MchatMessage[];
  revealRule: RevealRuleConfig;
  chatMaskingConfig: ChatMaskingConfig;
  isCamouflageActive: boolean;
  showSecurityControls?: boolean;
  errorToast: string | null;
  onDismissError: () => void;
  onSelectContact: (email: string) => void;
  onStartNewChat: (email: string, mode?: 'direct' | 'group') => void;
  onCreateNormalGroup?: (groupName: string, memberEmails: string[]) => void;
  onMessageAppended: (msg: MchatMessage) => void;
  onSupabaseError: (message: string) => void;
  onOpenRevealRule: () => void;
  onOpenApiKey: () => void;
  onOpenMaskingSetup?: () => void;
  onOpenCamouflage: () => void;
  onLockScreen: () => void;
  onOpenQr: () => void;
  onSwitchToNormal: () => void;
  onOpenTutorial?: () => void;
  tutorialPaneSignal?: { pane: 'reels' | 'stream' | 'branch'; nonce: number } | null;
  onLogout: () => void;
  onBrandClick?: () => void;
  onBrandHoldStart?: () => void;
  onBrandHoldEnd?: () => void;
  onHeaderDoubleClick?: () => void;
  onSecretKeywordInput?: (text: string) => boolean;
}

const BRANCH_STORAGE_KEY = 'mchat_drift_branches';

function readStoredBranches(): Record<string, DriftBranchNote[]> {
  try {
    const raw = localStorage.getItem(BRANCH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, DriftBranchNote[]>;
      }
    }
  } catch {
    // Ignore malformed storage
  }
  return {};
}

function formatRemainingTime(remainingMs: number): string {
  if (remainingMs <= 0) return 'Faded';
  const totalMinutes = Math.floor(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${Math.max(1, minutes)}m left`;
}

export const DriftWorkspace: React.FC<DriftWorkspaceProps> = ({
  currentUser,
  contacts,
  knownProfiles,
  activeChatEmail,
  activeChatDisplayName,
  activeGroupMembers = [],
  messages,
  revealRule,
  chatMaskingConfig,
  isCamouflageActive,
  showSecurityControls = true,
  errorToast,
  onDismissError,
  onSelectContact,
  onStartNewChat,
  onCreateNormalGroup,
  onMessageAppended,
  onSupabaseError,
  onOpenRevealRule,
  onOpenApiKey,
  onOpenMaskingSetup,
  onOpenCamouflage,
  onLockScreen,
  onOpenQr,
  onSwitchToNormal,
  onOpenTutorial,
  tutorialPaneSignal,
  onLogout,
  onBrandClick,
  onBrandHoldStart,
  onBrandHoldEnd,
  onHeaderDoubleClick,
  onSecretKeywordInput,
}) => {
  const [decayHours, setDecayHours] = useState<DriftDecayHours>(24);
  const [driftOffsetMinutes, setDriftOffsetMinutes] = useState<number>(0);
  const [showNewReelForm, setShowNewReelForm] = useState(false);
  const [newReelKind, setNewReelKind] = useState<'direct' | 'group'>('direct');
  const [newReelEmail, setNewReelEmail] = useState('');
  const [newReelGroupName, setNewReelGroupName] = useState('');
  const [newReelGroupMemberDraft, setNewReelGroupMemberDraft] = useState('');
  const [newReelGroupMembers, setNewReelGroupMembers] = useState<string[]>([]);
  const [newReelError, setNewReelError] = useState<string | null>(null);

  const [textInput, setTextInput] = useState('');
  const [hideMessage, setHideMessage] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({});
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [branchesByParent, setBranchesByParent] = useState<Record<string, DriftBranchNote[]>>(
    () => readStoredBranches()
  );
  const [selectedBranchMsgId, setSelectedBranchMsgId] = useState<string | null>(null);
  const [branchReplyInput, setBranchReplyInput] = useState('');
  const [hideBranchMessage, setHideBranchMessage] = useState(false);
  const [isSendingBranch, setIsSendingBranch] = useState(false);
  const [mobilePane, setMobilePane] = useState<'reels' | 'stream' | 'branch'>('stream');

  const timersRef = useRef<Record<string, number>>({});
  const holdTimersRef = useRef<Record<string, number>>({});
  const tapStateRef = useRef<Record<string, { count: number; lastTapMs: number }>>({});
  const timestampTapRef = useRef<Record<string, { count: number; lastTapMs: number }>>({});
  const streamEndRef = useRef<HTMLDivElement>(null);

  const me = currentUser.email.trim().toLowerCase();
  const myDisplayName = currentUser.username || currentUser.display_name || me.split('@')[0];
  const isGroupChat = Boolean(
    activeChatEmail && (isGroupChatId(activeChatEmail) || chatMaskingConfig.isGroup)
  );
  const resolvedGroupMembers = useMemo(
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
      if (clean === me) return myDisplayName;
      if (!isGroupChat) {
        return activeChatDisplayName || 'Contact';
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
      return matched?.name || clean.split('@')[0] || 'Member';
    },
    [me, myDisplayName, isGroupChat, activeChatDisplayName, chatMaskingConfig.enabled, resolvedGroupMembers, knownProfiles]
  );

  useEffect(() => {
    if (tutorialPaneSignal?.pane) {
      setMobilePane(tutorialPaneSignal.pane);
    }
  }, [tutorialPaneSignal]);

  useEffect(() => {
    const timers = timersRef.current;
    const holdTimers = holdTimersRef.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
      Object.values(holdTimers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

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
    setDriftOffsetMinutes(0);
  }, [decayHours]);

  // Keep a valid parent message selected for the right-hand Side-thread pane
  useEffect(() => {
    if (messages.length === 0) {
      setSelectedBranchMsgId(null);
      return;
    }
    if (!selectedBranchMsgId || !messages.some((m) => String(m.id) === selectedBranchMsgId)) {
      setSelectedBranchMsgId(String(messages[messages.length - 1].id));
    }
  }, [messages, selectedBranchMsgId]);

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: 'smooth' });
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
        const now = Date.now();
        const prevTap = tapStateRef.current[msgId];
        const count = prevTap && now - prevTap.lastTapMs < 450 ? prevTap.count + 1 : 1;
        tapStateRef.current[msgId] = { count, lastTapMs: now };
        if (count >= 2) {
          tapStateRef.current[msgId] = { count: 0, lastTapMs: 0 };
          setLikedMap((prev) => {
            const nextLiked = !prev[msgId];
            if (nextLiked) revealSecret(msgId);
            else hideSecret(msgId);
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

      const required =
        revealRule.triggerType === 'double_click' ? 2 : Math.max(1, revealRule.requiredCount);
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
        if (nextLiked) revealSecret(msgId);
        else hideSecret(msgId);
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
        if (revealedMap[msgId]) hideSecret(msgId);
        else revealSecret(msgId);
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

  const handleAddReelGroupMember = () => {
    setNewReelError(null);
    const cleaned = newReelGroupMemberDraft.trim().toLowerCase();
    if (!cleaned) return;
    if (!isValidEmailAddress(cleaned)) {
      setNewReelError('Enter a valid member mail ID.');
      return;
    }
    if (cleaned === me) {
      setNewReelError('You are included automatically.');
      return;
    }
    if (!newReelGroupMembers.includes(cleaned)) {
      setNewReelGroupMembers((prev) => [...prev, cleaned]);
    }
    setNewReelGroupMemberDraft('');
  };

  const handleCreateReel = (e: React.FormEvent) => {
    e.preventDefault();
    setNewReelError(null);

    if (newReelKind === 'group') {
      const cleanName = newReelGroupName.trim();
      if (!cleanName) {
        setNewReelError('Enter a group name.');
        return;
      }
      const pending = newReelGroupMemberDraft.trim().toLowerCase();
      const finalMembers = [...newReelGroupMembers];
      if (pending) {
        if (!isValidEmailAddress(pending)) {
          setNewReelError('Enter a valid member mail ID.');
          return;
        }
        if (pending !== me && !finalMembers.includes(pending)) {
          finalMembers.push(pending);
        }
      }
      if (finalMembers.length === 0) {
        setNewReelError('Add at least 1 member mail ID.');
        return;
      }
      onCreateNormalGroup?.(cleanName, finalMembers);
      setNewReelGroupName('');
      setNewReelGroupMemberDraft('');
      setNewReelGroupMembers([]);
      setNewReelKind('direct');
      setShowNewReelForm(false);
      setMobilePane('stream');
      return;
    }

    const cleaned = newReelEmail.trim().toLowerCase();
    if (!cleaned) {
      setNewReelError('Enter a mail ID.');
      return;
    }

    if (!isValidEmailAddress(cleaned)) {
      setNewReelError('Enter a valid mail ID (e.g. friend@gmail.com).');
      return;
    }

    if (cleaned === me) {
      setNewReelError('Cannot open a reel with yourself.');
      return;
    }

    onStartNewChat(cleaned, 'direct');
    setNewReelEmail('');
    setShowNewReelForm(false);
    setMobilePane('stream');
  };

  const handleSendNote = async (e: React.FormEvent) => {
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

    const cleanSender = me;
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
              senderLabel: myDisplayName,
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
          name: activeChatDisplayName || 'Group Reel',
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

        if (data && data.length > 0) {
          onMessageAppended(data[0] as MchatMessage);
          setTextInput('');
        }
        return;
      }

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

      if (data) {
        onMessageAppended(data as MchatMessage);
        setTextInput('');
      }
    } catch (err: any) {
      onSupabaseError(`Message Send Failed: ${err?.message || 'Unexpected error.'}`);
    } finally {
      setIsSending(false);
    }
  };

  const handleAddBranchReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawSecretText = branchReplyInput.trim();
    if (!rawSecretText) return;

    if (onSecretKeywordInput?.(rawSecretText)) {
      setBranchReplyInput('');
      return;
    }

    if (!selectedBranchMsgId || isSendingBranch) return;

    const parentId = selectedBranchMsgId;
    const parentMsg = messages.find((m) => String(m.id) === parentId);
    const existingNotes = branchesByParent[parentId] || [];

    const recentHistory: Array<{ role: 'me' | 'them'; text: string; senderName?: string }> = [];
    for (const msg of messages.slice(-10)) {
      if (msg.cover_message && msg.cover_message.trim()) {
        const sender = String(msg.sender_email).trim().toLowerCase();
        recentHistory.push({
          role: sender === me ? 'me' : 'them',
          text: msg.cover_message.trim(),
          senderName: isGroupChat ? resolveSenderDisplay(sender) : undefined,
        });
      }
    }
    if (
      parentMsg?.cover_message &&
      !messages.slice(-10).some((m) => String(m.id) === String(parentMsg.id))
    ) {
      const sender = String(parentMsg.sender_email).trim().toLowerCase();
      recentHistory.push({
        role: sender === me ? 'me' : 'them',
        text: parentMsg.cover_message.trim(),
        senderName: isGroupChat ? resolveSenderDisplay(sender) : undefined,
      });
    }
    for (const item of existingNotes.slice(-14)) {
      const text = (item.coverText || item.text || '').trim();
      if (text) {
        recentHistory.push({
          role: item.author === myDisplayName ? 'me' : 'them',
          text,
        });
      }
    }

    setIsSendingBranch(true);
    try {
      const partnerLabel = activeChatDisplayName || 'Contact';
      const groupMemberNames = isGroupChat
        ? resolvedGroupMembers.filter((m) => m !== me).map((m) => resolveSenderDisplay(m))
        : undefined;
      const generatedCoverText = chatMaskingConfig.enabled
        ? await generateMchatCoverMessage(
            rawSecretText,
            recentHistory,
            currentUser.gemini_api_key,
            {
              maskingPersona: chatMaskingConfig.personaPrompt,
              senderLabel: myDisplayName,
              partnerLabel,
              toneStyle: chatMaskingConfig.toneStyle,
              ageProfile: chatMaskingConfig.ageProfile,
              regionHint: chatMaskingConfig.regionHint,
              isGroup: isGroupChat,
              groupMemberNames,
            }
          )
        : rawSecretText;
      const note: DriftBranchNote = {
        id: `branch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        parentMessageId: parentId,
        author: myDisplayName,
        authorEmail: me,
        text: generatedCoverText,
        coverText: generatedCoverText,
        secretPayload: rawSecretText,
        createdAt: new Date().toISOString(),
      };

      setBranchesByParent((prev) => {
        const existing = prev[parentId] || [];
        const next = { ...prev, [parentId]: [...existing, note] };
        localStorage.setItem(BRANCH_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
      setBranchReplyInput('');
    } catch (err: any) {
      onSupabaseError(`Side-thread Reply Failed: ${err?.message || 'Could not mask reply.'}`);
    } finally {
      setIsSendingBranch(false);
    }
  };

  const decayWindowMs = decayHours * 60 * 60 * 1000;
  const maxSliderMinutes = decayHours * 60;
  const nowMs = Date.now() + driftOffsetMinutes * 60 * 1000;

  const visibleCount = useMemo(() => {
    return messages.filter((msg) => {
      const createdMs = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
      return nowMs - createdMs < decayWindowMs;
    }).length;
  }, [messages, nowMs, decayWindowMs]);

  const activeBranchParent = useMemo(
    () => messages.find((m) => String(m.id) === selectedBranchMsgId) || null,
    [messages, selectedBranchMsgId]
  );

  const activeBranchNotes = selectedBranchMsgId ? branchesByParent[selectedBranchMsgId] || [] : [];

  const driftPreviewLabel =
    driftOffsetMinutes === 0
      ? 'Live'
      : `+${Math.floor(driftOffsetMinutes / 60)}h ${driftOffsetMinutes % 60}m`;

  return (
    <div className="h-[100dvh] w-screen bg-[#14110f] text-[#f2ebe4] font-drift-body flex flex-col overflow-hidden">
      {errorToast && (
        <div
          role="alert"
          className="bg-rose-950/95 border-b border-rose-500/50 px-4 py-2 flex items-center justify-between gap-3 text-rose-100 text-xs shrink-0"
        >
          <span className="font-drift-mono truncate">{errorToast}</span>
          <button
            type="button"
            onClick={onDismissError}
            className="text-rose-200 hover:text-white text-xs font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile navigation bar */}
      <div
        onDoubleClick={onHeaderDoubleClick}
        className="lg:hidden border-b border-[#27201c] bg-[#14110f] px-3 py-2 flex items-center justify-between gap-2 shrink-0"
      >
        <button
          type="button"
          data-tour="drift-brand"
          onClick={onBrandClick}
          onPointerDown={onBrandHoldStart}
          onPointerUp={onBrandHoldEnd}
          onPointerLeave={onBrandHoldEnd}
          onPointerCancel={onBrandHoldEnd}
          className="font-drift-display text-lg font-bold text-[#f6f0ea] bg-transparent border-0 p-0 cursor-default select-none"
        >
          Drift
        </button>
        <div className="flex items-center gap-1.5">
          {showSecurityControls && onOpenTutorial && (
            <button
              type="button"
              onClick={onOpenTutorial}
              aria-label="Open tutorial"
              title="Open interactive tutorial"
              className="min-h-[30px] px-2 py-1 rounded-lg bg-[#1b1613] border border-[#2c2520] hover:border-[#d4532b] text-[11px] font-medium text-[#cbbeb3] flex items-center gap-1 cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#d4532b]" />
              <span>Tour</span>
            </button>
          )}
          <div className="flex items-center gap-1 bg-[#1b1613] p-1 rounded-lg border border-[#2c2520]">
            <button
              type="button"
              onClick={() => setMobilePane('reels')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                mobilePane === 'reels' ? 'bg-[#d4532b] text-white' : 'text-[#9c8f84]'
              }`}
            >
              Reels
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('stream')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                mobilePane === 'stream' ? 'bg-[#d4532b] text-white' : 'text-[#9c8f84]'
              }`}
            >
              Stream
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('branch')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                mobilePane === 'branch' ? 'bg-[#d4532b] text-white' : 'text-[#9c8f84]'
              }`}
            >
              Side-thread
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT COLUMN: Active reels, Decay window, Time drift preview */}
        <aside
          className={`${
            mobilePane === 'reels' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-[276px] shrink-0 border-r border-[#27201c] bg-[#14110f] flex-col justify-between overflow-y-auto`}
        >
          <div className="p-4 sm:p-5 space-y-6">
            {/* Brand Header */}
            <div data-tour="drift-brand" className="flex items-start justify-between gap-2">
              <div>
                <button
                  type="button"
                  onClick={onBrandClick}
                  onPointerDown={onBrandHoldStart}
                  onPointerUp={onBrandHoldEnd}
                  onPointerLeave={onBrandHoldEnd}
                  onPointerCancel={onBrandHoldEnd}
                  className="font-drift-display text-2xl font-bold text-[#f6f0ea] leading-none bg-transparent border-0 p-0 cursor-default select-none text-left"
                >
                  Drift
                </button>
                <p className="text-xs text-[#8f8277] mt-1.5">Ephemeral studio notes</p>
              </div>
              <button
                type="button"
                onClick={onSwitchToNormal}
                title="Switch to Normal HYEON Mode"
                className="w-9 h-9 rounded-full bg-[#1e1916] border border-[#2f2722] hover:border-[#d4532b] flex items-center justify-center text-[#d4532b] transition-colors cursor-pointer shrink-0"
              >
                <Moon className="w-4 h-4" />
              </button>
            </div>

            {/* Active Reels / Contacts */}
            <div data-tour="drift-reels" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9c8f84]">Active reels</span>
                <button
                  type="button"
                  onClick={() => {
                    if (showSecurityControls) {
                      setShowNewReelForm(false);
                      onStartNewChat('');
                    } else {
                      setShowNewReelForm((prev) => !prev);
                      setNewReelError(null);
                    }
                  }}
                  className="text-xs font-medium text-[#d4532b] hover:text-[#e96c45] flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New reel</span>
                </button>
              </div>

              {showNewReelForm && (
                <form
                  onSubmit={handleCreateReel}
                  className="p-2.5 rounded-xl bg-[#191411] border border-[#2e2620] space-y-2"
                >
                  <div className="grid grid-cols-2 gap-1 bg-[#120f0d] p-0.5 rounded-lg border border-[#2d2621]">
                    <button
                      type="button"
                      onClick={() => {
                        setNewReelKind('direct');
                        setNewReelError(null);
                      }}
                      className={`py-1 rounded text-[11px] font-medium cursor-pointer ${
                        newReelKind === 'direct'
                          ? 'bg-[#d4532b] text-white'
                          : 'text-[#8f8277] hover:text-[#f6f0ea]'
                      }`}
                    >
                      Direct
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewReelKind('group');
                        setNewReelError(null);
                      }}
                      className={`py-1 rounded text-[11px] font-medium cursor-pointer ${
                        newReelKind === 'group'
                          ? 'bg-[#d4532b] text-white'
                          : 'text-[#8f8277] hover:text-[#f6f0ea]'
                      }`}
                    >
                      Group
                    </button>
                  </div>

                  {newReelKind === 'group' ? (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={newReelGroupName}
                        onChange={(e) => {
                          setNewReelGroupName(e.target.value);
                          if (newReelError) setNewReelError(null);
                        }}
                        placeholder="Group name"
                        autoComplete="off"
                        className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-xs text-[#f6f0ea] placeholder-[#6c6057]"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="email"
                          value={newReelGroupMemberDraft}
                          onChange={(e) => {
                            setNewReelGroupMemberDraft(e.target.value);
                            if (newReelError) setNewReelError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ',') {
                              e.preventDefault();
                              handleAddReelGroupMember();
                            }
                          }}
                          placeholder="Member mail ID + Enter"
                          autoComplete="off"
                          className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-xs text-[#f6f0ea] placeholder-[#6c6057]"
                        />
                        <button
                          type="button"
                          onClick={handleAddReelGroupMember}
                          className="min-h-[34px] px-2 rounded-lg bg-[#241d19] border border-[#3a2f28] text-[11px] text-[#f6f0ea] cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                      {newReelGroupMembers.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {newReelGroupMembers.map((m) => (
                            <span
                              key={m}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#231b17] border border-[#3c2f27] text-[10px] text-[#e8dfd6]"
                            >
                              <span className="truncate max-w-[110px]">{m}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setNewReelGroupMembers((prev) =>
                                    prev.filter((item) => item !== m)
                                  )
                                }
                                className="cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <input
                      type="email"
                      value={newReelEmail}
                      onChange={(e) => {
                        setNewReelEmail(e.target.value);
                        if (newReelError) setNewReelError(null);
                      }}
                      placeholder="Enter mail ID (friend@gmail.com)"
                      autoComplete="off"
                      className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#120f0d] border border-[#2d2621] focus:border-[#d4532b] focus:outline-none text-xs text-[#f6f0ea] placeholder-[#6c6057]"
                    />
                  )}

                  {newReelError && <p className="text-[11px] text-rose-300">{newReelError}</p>}

                  <button
                    type="submit"
                    className="w-full min-h-[34px] rounded-lg bg-[#d4532b] hover:bg-[#e15e35] text-white text-xs font-semibold cursor-pointer"
                  >
                    {newReelKind === 'group' ? 'Open Group Reel' : 'Open Reel'}
                  </button>
                </form>
              )}

              <div className="space-y-2">
                {contacts.length === 0 ? (
                  <div className="p-3 rounded-xl border border-[#27201c] bg-[#161210] text-xs text-[#8f8277]">
                    No active reels yet. Click <span className="text-[#d4532b]">+ New reel</span> to start a stream.
                  </div>
                ) : (
                  contacts.map((contact) => {
                    const isActive = contact.email === activeChatEmail;
                    const displayLabel = contact.displayName || 'Contact';
                    return (
                      <button
                        key={contact.email}
                        type="button"
                        onClick={() => {
                          onSelectContact(contact.email);
                          setMobilePane('stream');
                        }}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#1c1613] border-[#d4532b]'
                            : 'bg-[#161210] border-[#27201c] hover:border-[#3e342e]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#f6f0ea] truncate flex items-center gap-1.5">
                            {contact.isGroup && (
                              <Users className="w-3.5 h-3.5 text-[#d4532b] shrink-0" />
                            )}
                            <span className="truncate">{displayLabel}</span>
                          </span>
                          <span className="font-drift-mono text-[11px] text-[#8f8277] shrink-0">
                            {decayHours}h
                          </span>
                        </div>
                        <p className="text-xs text-[#8f8277] truncate mt-1">
                          {contact.lastCoverMessage || 'Ready to drift'}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Decay Window */}
            <div data-tour="drift-decay" className="space-y-2 pt-2 border-t border-[#221c18]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9c8f84]">Decay window</span>
                <span className="font-drift-mono text-[#8f8277]">{decayHours}h lifespan</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 6, 24] as DriftDecayHours[]).map((hrs) => {
                  const active = decayHours === hrs;
                  return (
                    <button
                      key={hrs}
                      type="button"
                      onClick={() => setDecayHours(hrs)}
                      className={`min-h-[36px] rounded-lg border text-xs font-drift-mono transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1e1714] border-[#d4532b] text-[#f6f0ea]'
                          : 'bg-[#161210] border-[#27201c] text-[#8f8277] hover:text-[#d5c8bd]'
                      }`}
                    >
                      {hrs}h decay
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time Drift Preview Slider */}
            <div data-tour="drift-slider" className="space-y-2 pt-2 border-t border-[#221c18]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9c8f84]">Time drift preview</span>
                <span className="font-drift-mono text-[#d4532b]">{driftPreviewLabel}</span>
              </div>
              <input
                type="range"
                min={0}
                max={maxSliderMinutes}
                step={15}
                value={driftOffsetMinutes}
                onChange={(e) => setDriftOffsetMinutes(Number(e.target.value))}
                aria-label="Time drift preview"
                style={{
                  background: `linear-gradient(to right, #d4532b 0%, #d4532b ${
                    (driftOffsetMinutes / maxSliderMinutes) * 100
                  }%, #2e2620 ${(driftOffsetMinutes / maxSliderMinutes) * 100}%, #2e2620 100%)`,
                }}
                className="w-full drift-slider cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] font-drift-mono text-[#8f8277] tabular-nums">
                <span>Now</span>
                <span>{visibleCount} visible</span>
              </div>
            </div>
          </div>

          {/* Bottom Studio Utilities */}
          <div data-tour="drift-utilities" className="p-4 sm:p-5 border-t border-[#221c18] space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[#9c8f84]">
              <button
                type="button"
                onClick={onSwitchToNormal}
                className="hover:text-[#f6f0ea] flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#d4532b]" />
                <span>Normal Mode</span>
              </button>

              {showSecurityControls && (
                <>
                  {onOpenTutorial && (
                    <button
                      type="button"
                      onClick={onOpenTutorial}
                      className="hover:text-[#f6f0ea] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gamepad2 className="w-3.5 h-3.5 text-[#d4532b]" />
                      <span>Tutorial</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onOpenRevealRule}
                    className="hover:text-[#f6f0ea] flex items-center gap-1.5 cursor-pointer"
                  >
                    <MousePointerClick className="w-3.5 h-3.5 text-[#d4532b]" />
                    <span>Reveal Rule</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenApiKey}
                    className="hover:text-[#f6f0ea] flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#d4532b]" />
                    <span>Change API Key</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenCamouflage}
                    className="hover:text-[#f6f0ea] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#d4532b]" />
                    <span>Camouflage</span>
                  </button>
                </>
              )}

              {showSecurityControls && isCamouflageActive && (
                <button
                  type="button"
                  onClick={onLockScreen}
                  className="text-[#d4532b] hover:text-[#eb6e46] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenQr}
                className="hover:text-[#f6f0ea] flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#d4532b]" />
                <span>QR</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 text-[11px] font-drift-mono text-[#7d7066]">
              <span className="truncate">{myDisplayName}</span>
              <button
                type="button"
                onClick={onLogout}
                className="hover:text-[#f6f0ea] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        </aside>

        {/* CENTER COLUMN: Ephemeral Stream */}
        <main
          className={`${
            mobilePane === 'stream' ? 'flex' : 'hidden'
          } lg:flex flex-1 flex-col min-w-0 bg-[#14110f]`}
        >
          <header
            onDoubleClick={onHeaderDoubleClick}
            className="h-14 px-4 sm:px-6 border-b border-[#27201c] flex items-center justify-between gap-3 shrink-0"
          >
            <div className="min-w-0">
              <h2 className="font-drift-display text-lg sm:text-xl font-bold text-[#f6f0ea] truncate leading-tight">
                {activeChatEmail ? `Field Notes — ${activeChatDisplayName}` : 'Select a Reel'}
              </h2>
              <p className="text-[11px] font-drift-mono text-[#8f8277] truncate">
                {showSecurityControls
                  ? chatMaskingConfig.enabled
                    ? `${chatMaskingConfig.presetLabel || 'LLM Masked'} · ${revealRule.summary}`
                    : 'Normal reel (unmasked)'
                  : 'Ephemeral studio notes'}
              </p>
            </div>
            <div data-tour="drift-controls" className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {showSecurityControls && activeChatEmail && onOpenMaskingSetup && (
                <button
                  type="button"
                  onClick={onOpenMaskingSetup}
                  className="min-h-[32px] px-2.5 py-1 rounded-full border border-[#2f2722] bg-[#1a1512] hover:border-[#d4532b] text-xs text-[#cbbeb3] hover:text-[#f6f0ea] font-drift-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Configure how messages in this reel are masked"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#d4532b]" />
                  <span>
                    {chatMaskingConfig.enabled
                      ? chatMaskingConfig.presetLabel || 'Masking'
                      : 'Masking Off'}
                  </span>
                </button>
              )}
              {showSecurityControls && (
                <>
                  <button
                    type="button"
                    onClick={onOpenRevealRule}
                    className="min-h-[32px] px-2.5 py-1 rounded-full border border-[#2f2722] bg-[#1a1512] hover:border-[#d4532b] text-xs text-[#cbbeb3] hover:text-[#f6f0ea] font-drift-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    title={revealRule.summary}
                  >
                    <MousePointerClick className="w-3.5 h-3.5 text-[#d4532b]" />
                    <span>Reveal rule</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenApiKey}
                    className="min-h-[32px] px-2.5 py-1 rounded-full border border-[#2f2722] bg-[#1a1512] hover:border-[#d4532b] text-xs text-[#cbbeb3] hover:text-[#f6f0ea] font-drift-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    title="Change your personal Gemini API key"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#d4532b]" />
                    <span>Change API Key</span>
                  </button>
                </>
              )}
              <span className="font-drift-mono text-xs text-[#8f8277] whitespace-nowrap shrink-0">
                {decayHours}h decay
              </span>
            </div>
          </header>

          <div data-tour="drift-stream" className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-5">
            {!activeChatEmail ? (
              <div className="h-full flex items-center justify-center text-center">
                <p className="text-sm text-[#8f8277] max-w-sm">
                  Select an existing reel on the left or click{' '}
                  <span className="text-[#d4532b]">+ New reel</span> to start streaming.
                </p>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center">
                <p className="text-sm text-[#8f8277] max-w-sm">
                  No passing notes with{' '}
                  <span className="font-semibold text-[#f2ebe4]">{activeChatDisplayName}</span> yet.
                  Write the first note below.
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

                const senderName = resolveSenderDisplay(senderEmail);

                const createdMs = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
                const elapsedMs = Math.max(0, nowMs - createdMs);
                const decayRatio = Math.min(1, elapsedMs / decayWindowMs);
                const remainingMs = Math.max(0, decayWindowMs - elapsedMs);
                const opacity = isRevealed ? 1 : Math.max(0.22, 1 - decayRatio * 0.78);
                const blurPx = isRevealed || decayRatio < 0.35 ? 0 : (decayRatio - 0.35) * 2.4;

                const timeLabel = msg.created_at
                  ? new Date(msg.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '';

                const branchNotes = branchesByParent[msgId] || [];
                const isSelectedBranch = selectedBranchMsgId === msgId;
                const showBranchPreview = branchNotes.length > 0 || isSelectedBranch;
                const latestBranchNote = branchNotes[branchNotes.length - 1];

                return (
                  <div
                    key={msgId}
                    style={{
                      opacity,
                      filter: blurPx > 0.05 ? `blur(${blurPx.toFixed(2)}px)` : 'none',
                    }}
                    className="transition-opacity duration-200"
                  >
                    <div
                      className={`flex items-center gap-0 w-full ${
                        isSent
                          ? showBranchPreview
                            ? 'flex-row-reverse justify-start'
                            : 'justify-end'
                          : 'justify-start'
                      }`}
                    >
                      {/* Main Message Card */}
                      <div
                        className={`w-full ${
                          showBranchPreview ? 'max-w-[340px]' : 'max-w-[440px]'
                        } rounded-2xl border p-4 transition-colors ${
                          isSelectedBranch || branchNotes.length > 0
                            ? 'bg-[#1a1512] border-[#d4532b]'
                            : isSent
                            ? 'bg-[#1d1714] border-[#3d2e26] hover:border-[#5b4135]'
                            : 'bg-[#161311] border-[#2c2520] hover:border-[#423730]'
                        } ${isRevealed ? 'ring-1 ring-[#d4532b]' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className={`text-xs font-semibold ${
                              isSelectedBranch || branchNotes.length > 0
                                ? 'text-[#d4532b]'
                                : 'text-[#e8dfd6]'
                            }`}
                          >
                            {senderName}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleTimestampTap(msgId)}
                            className={`font-drift-mono text-[11px] text-[#8f8277] tabular-nums ${
                              revealRule.triggerType === 'timestamp_click'
                                ? 'hover:text-[#d4532b] cursor-pointer'
                                : 'cursor-default'
                            }`}
                          >
                            {timeLabel}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleMessageTap(msgId)}
                          onPointerDown={() => handleHoldStart(msgId)}
                          onPointerUp={() => handleHoldEnd(msgId)}
                          onPointerLeave={() => handleHoldEnd(msgId)}
                          onPointerCancel={() => handleHoldEnd(msgId)}
                          className="w-full text-left cursor-pointer"
                        >
                          {isRevealed ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-drift-mono text-[#d4532b]">
                                <Lock className="w-3 h-3" />
                                <span>Secret payload</span>
                              </div>
                              <p className="text-sm text-[#ffffff] leading-relaxed whitespace-pre-wrap break-words">
                                {decoded.secretText}
                              </p>
                            </div>
                          ) : (
                            <p className="text-sm text-[#e8dfd6] leading-relaxed whitespace-pre-wrap break-words">
                              {msg.cover_message}
                            </p>
                          )}
                        </button>

                        <div className="flex items-center justify-between gap-2 mt-3 pt-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-drift-mono text-[11px] ${
                                branchNotes.length > 0 ? 'text-[#d4532b]' : 'text-[#8f8277]'
                              }`}
                            >
                              {branchNotes.length > 0
                                ? 'Side-thread'
                                : formatRemainingTime(remainingMs)}
                            </span>

                            {isLikeMode && (
                              <button
                                type="button"
                                onClick={() => handleLikeToggle(msgId)}
                                aria-label={isLiked ? 'Unlike note' : 'Like note'}
                                className={`min-h-[26px] min-w-[26px] rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                  isLiked
                                    ? 'bg-[#d4532b]/20 border-[#d4532b] text-[#d4532b]'
                                    : 'bg-[#120f0d] border-[#2e2620] text-[#8f8277] hover:text-[#d4532b]'
                                }`}
                              >
                                <LikeIcon
                                  className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`}
                                />
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBranchMsgId(msgId);
                              setMobilePane('branch');
                            }}
                            className={`text-xs font-medium flex items-center gap-1 cursor-pointer ${
                              isSelectedBranch || branchNotes.length > 0
                                ? 'text-[#d4532b]'
                                : 'text-[#c5856c] hover:text-[#d4532b]'
                            }`}
                          >
                            <span>{branchNotes.length > 0 ? '' : 'Branch'}</span>
                            <GitBranch className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Organic Dashed Connector + Floating Branch Preview Card */}
                      {showBranchPreview && (
                        <div className="hidden sm:flex items-center shrink-0">
                          <svg
                            width="44"
                            height="32"
                            viewBox="0 0 44 32"
                            fill="none"
                            aria-hidden="true"
                            className={`shrink-0 ${isSent ? 'scale-x-[-1]' : ''}`}
                          >
                            <path
                              d="M0 16 C 14 16, 26 8, 44 16"
                              stroke="#d4532b"
                              strokeWidth="1.25"
                              strokeDasharray="4 4"
                            />
                          </svg>

                          <button
                            type="button"
                            onClick={() => setSelectedBranchMsgId(msgId)}
                            className="w-[185px] text-left rounded-2xl border border-[#5a3629] hover:border-[#d4532b] bg-[#171310] p-3 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-drift-mono mb-1">
                              <span className="text-[#d4532b] truncate">
                                {latestBranchNote ? latestBranchNote.author : senderName}
                              </span>
                              <span className="text-[#8f8277] shrink-0">
                                {latestBranchNote
                                  ? new Date(latestBranchNote.createdAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : timeLabel}
                              </span>
                            </div>
                            <p className="text-xs text-[#cbbeb3] line-clamp-2 leading-snug">
                              {latestBranchNote
                                ? revealedMap[latestBranchNote.id]
                                  ? latestBranchNote.secretPayload || latestBranchNote.text
                                  : latestBranchNote.coverText || latestBranchNote.text
                                : 'Side-thread active — add a reply in panel'}
                            </p>
                            <div className="flex items-center justify-between mt-2 text-[11px] font-drift-mono text-[#8f8277]">
                              <span>
                                {branchNotes.length > 1
                                  ? `+${branchNotes.length - 1} more`
                                  : branchNotes.length === 1
                                  ? '1 note'
                                  : 'Open'}
                              </span>
                              <span className="text-[#d4532b]">→</span>
                            </div>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={streamEndRef} />
          </div>

          {/* Bottom Passing Note Composer */}
          <div data-tour="drift-composer" className="px-4 sm:px-6 py-3.5 border-t border-[#27201c] bg-[#14110f] shrink-0">
            <form
              onSubmit={handleSendNote}
              className="max-w-2xl mx-auto rounded-full bg-[#1a1512] border border-[#2e2620] focus-within:border-[#d4532b] px-2 py-1.5 flex items-center gap-2"
            >
              <button
                type="button"
                role="switch"
                aria-checked={hideMessage}
                onClick={() => setHideMessage((prev) => !prev)}
                title={hideMessage ? 'Invisible typing ON' : 'Hide typed text'}
                className={`min-h-[36px] px-2.5 sm:px-3 rounded-full flex items-center gap-1.5 shrink-0 text-xs font-medium transition-colors cursor-pointer ${
                  hideMessage
                    ? 'bg-[#2e1c15] border border-[#d4532b]/70 text-[#f6f0ea]'
                    : 'bg-[#221c18] border border-transparent text-[#9c8f84] hover:text-[#f6f0ea]'
                }`}
              >
                {hideMessage ? (
                  <EyeOff className="w-3.5 h-3.5 text-[#d4532b] shrink-0" />
                ) : (
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline whitespace-nowrap">Hide Message</span>
                <span className="sm:hidden">Hide</span>
              </button>

              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                disabled={!activeChatEmail || isSending}
                placeholder={
                  !activeChatEmail
                    ? 'Select or create a reel first...'
                    : hideMessage
                    ? 'Typing concealed note...'
                    : `Write a passing note as ${myDisplayName}...`
                }
                autoComplete="off"
                spellCheck={false}
                style={{
                  color: hideMessage ? 'transparent' : '#f2ebe4',
                  caretColor: '#d4532b',
                }}
                className="flex-1 bg-transparent text-sm placeholder-[#7d7066] focus:outline-none min-w-0 px-1"
              />

              <button
                type="submit"
                disabled={!activeChatEmail || !textInput.trim() || isSending}
                aria-label="Send passing note"
                className="w-9 h-9 rounded-full bg-[#d4532b] hover:bg-[#e15e35] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        </main>

        {/* RIGHT COLUMN: Side-thread Branch Panel */}
        <aside
          data-tour="drift-side-thread"
          className={`${
            mobilePane === 'branch' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-[330px] shrink-0 border-l border-[#27201c] bg-[#14110f] flex-col`}
        >
          <header className="h-14 px-5 border-b border-[#27201c] flex items-center gap-2.5 shrink-0">
            <GitBranch className="w-4 h-4 text-[#d4532b] shrink-0" />
            <h2 className="font-drift-display text-base font-bold text-[#f6f0ea]">Side-thread</h2>
            <span className="font-drift-mono text-xs text-[#8f8277] tabular-nums">
              {activeBranchNotes.length} {activeBranchNotes.length === 1 ? 'note' : 'notes'}
            </span>
          </header>

          {activeBranchParent && (() => {
            const parentId = String(activeBranchParent.id);
            const decodedParent = parseStoredPayload(activeBranchParent);
            const hasParentHiddenPayload = decodedParent.hasHiddenPayload;
            const isParentRevealed = Boolean(revealedMap[parentId]) && hasParentHiddenPayload;
            const isParentLiked = Boolean(likedMap[parentId]);
            const isLikeMode =
              revealRule.triggerType === 'like_reaction' && hasParentHiddenPayload;
            const LikeIcon = revealRule.likeIcon === 'thumbsup' ? ThumbsUp : Heart;
            return (
              <div className="p-4 border-b border-[#27201c] bg-[#161210] space-y-1.5 shrink-0">
                <div className="flex items-center justify-between text-[11px] font-drift-mono">
                  <span className="text-[#d4532b]">
                    {resolveSenderDisplay(String(activeBranchParent.sender_email || ''))}
                  </span>
                  <div className="flex items-center gap-2">
                    {isLikeMode && (
                      <button
                        type="button"
                        onClick={() => handleLikeToggle(parentId)}
                        aria-label={isParentLiked ? 'Unlike note' : 'Like note'}
                        className={`min-h-[24px] min-w-[24px] rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                          isParentLiked
                            ? 'bg-[#d4532b]/20 border-[#d4532b] text-[#d4532b]'
                            : 'bg-[#120f0d] border-[#2e2620] text-[#8f8277] hover:text-[#d4532b]'
                        }`}
                      >
                        <LikeIcon className={`w-3 h-3 ${isParentLiked ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTimestampTap(parentId)}
                      className={`text-[#8f8277] ${
                        revealRule.triggerType === 'timestamp_click'
                          ? 'hover:text-[#d4532b] cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      {activeBranchParent.created_at
                        ? new Date(activeBranchParent.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleMessageTap(parentId)}
                  onPointerDown={() => handleHoldStart(parentId)}
                  onPointerUp={() => handleHoldEnd(parentId)}
                  onPointerLeave={() => handleHoldEnd(parentId)}
                  onPointerCancel={() => handleHoldEnd(parentId)}
                  className="w-full text-left cursor-pointer"
                >
                  {isParentRevealed ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-drift-mono text-[#d4532b]">
                        <Lock className="w-3 h-3" />
                        <span>Secret payload</span>
                      </div>
                      <p className="text-xs sm:text-sm text-white leading-relaxed whitespace-pre-wrap break-words">
                        {decodedParent.secretText}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-sm text-[#e8dfd6] leading-relaxed whitespace-pre-wrap break-words">
                      {activeBranchParent.cover_message}
                    </p>
                  )}
                </button>
              </div>
            );
          })()}

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {!activeBranchParent ? (
              <div className="h-full flex items-center justify-center text-center">
                <p className="text-xs text-[#7d7066]">
                  Pick a message in the stream to inspect or start a side-thread.
                </p>
              </div>
            ) : activeBranchNotes.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center px-4">
                <p className="text-xs text-[#7d7066]">
                  No branch notes yet. Add the first reply below.
                </p>
              </div>
            ) : (
              activeBranchNotes.map((note) => {
                const coverDisplay = note.coverText || note.text;
                const secretDisplay = note.secretPayload || note.text;
                const hasNoteHiddenPayload = Boolean(
                  secretDisplay && secretDisplay !== coverDisplay
                );
                const isNoteRevealed = Boolean(revealedMap[note.id]) && hasNoteHiddenPayload;
                const isNoteLiked = Boolean(likedMap[note.id]);
                const isLikeMode =
                  revealRule.triggerType === 'like_reaction' && hasNoteHiddenPayload;
                const LikeIcon = revealRule.likeIcon === 'thumbsup' ? ThumbsUp : Heart;

                const isMyBranchNote = note.authorEmail
                  ? note.authorEmail.trim().toLowerCase() === me
                  : note.author === myDisplayName;

                return (
                  <div
                    key={note.id}
                    className={`w-[90%] p-3 rounded-xl border space-y-1 transition-colors ${
                      isMyBranchNote ? 'ml-auto bg-[#1d1714]' : 'mr-auto bg-[#161311]'
                    } ${
                      isNoteRevealed
                        ? 'border-[#d4532b]'
                        : isMyBranchNote
                        ? 'border-[#3d2e26] hover:border-[#5b4135]'
                        : 'border-[#2c2520] hover:border-[#423730]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-drift-mono">
                      <span className="text-[#d4532b]">{note.author}</span>
                      <div className="flex items-center gap-2">
                        {isLikeMode && (
                          <button
                            type="button"
                            onClick={() => handleLikeToggle(note.id)}
                            aria-label={isNoteLiked ? 'Unlike reply' : 'Like reply'}
                            className={`min-h-[24px] min-w-[24px] rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                              isNoteLiked
                                ? 'bg-[#d4532b]/20 border-[#d4532b] text-[#d4532b]'
                                : 'bg-[#120f0d] border-[#2e2620] text-[#8f8277] hover:text-[#d4532b]'
                            }`}
                          >
                            <LikeIcon className={`w-3 h-3 ${isNoteLiked ? 'fill-current' : ''}`} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleTimestampTap(note.id)}
                          className={`text-[#8f8277] ${
                            revealRule.triggerType === 'timestamp_click'
                              ? 'hover:text-[#d4532b] cursor-pointer'
                              : 'cursor-default'
                          }`}
                        >
                          {new Date(note.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleMessageTap(note.id)}
                      onPointerDown={() => handleHoldStart(note.id)}
                      onPointerUp={() => handleHoldEnd(note.id)}
                      onPointerLeave={() => handleHoldEnd(note.id)}
                      onPointerCancel={() => handleHoldEnd(note.id)}
                      className="w-full text-left cursor-pointer"
                    >
                      {isNoteRevealed ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-drift-mono text-[#d4532b]">
                            <Lock className="w-3 h-3" />
                            <span>Secret payload</span>
                          </div>
                          <p className="text-xs sm:text-sm text-white leading-relaxed whitespace-pre-wrap break-words">
                            {secretDisplay}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs sm:text-sm text-[#e8dfd6] leading-relaxed whitespace-pre-wrap break-words">
                          {coverDisplay}
                        </p>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-4 py-3.5 border-t border-[#27201c] shrink-0">
            <form
              onSubmit={handleAddBranchReply}
              className="rounded-full bg-[#1a1512] border border-[#2e2620] focus-within:border-[#d4532b] px-2 py-1.5 flex items-center gap-2"
            >
              <button
                type="button"
                role="switch"
                aria-checked={hideBranchMessage}
                onClick={() => setHideBranchMessage((prev) => !prev)}
                title={hideBranchMessage ? 'Invisible typing ON' : 'Hide typed reply'}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  hideBranchMessage
                    ? 'bg-[#2e1c15] text-[#d4532b]'
                    : 'bg-[#221c18] text-[#9c8f84] hover:text-[#f6f0ea]'
                }`}
              >
                {hideBranchMessage ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <input
                type="text"
                value={branchReplyInput}
                onChange={(e) => setBranchReplyInput(e.target.value)}
                disabled={!activeBranchParent || isSendingBranch}
                placeholder={
                  hideBranchMessage ? 'Typing concealed reply...' : `Reply as ${myDisplayName}...`
                }
                autoComplete="off"
                spellCheck={false}
                style={{
                  color: hideBranchMessage ? 'transparent' : '#f2ebe4',
                  caretColor: '#d4532b',
                }}
                className="flex-1 bg-transparent text-xs sm:text-sm placeholder-[#7d7066] focus:outline-none min-w-0"
              />
              <button
                type="submit"
                disabled={!activeBranchParent || !branchReplyInput.trim() || isSendingBranch}
                aria-label="Send side-thread reply"
                className="w-8 h-8 rounded-full bg-[#d4532b] hover:bg-[#e15e35] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                {isSendingBranch ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
};
