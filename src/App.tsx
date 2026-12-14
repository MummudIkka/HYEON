import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { AuthScreen } from './components/AuthScreen';
import { ChatMaskingSetupModal } from './components/ChatMaskingSetupModal';
import { ChatWindow } from './components/ChatWindow';
import { CinematicIntro } from './components/CinematicIntro';
import { ContactsSidebar } from './components/ContactsSidebar';
import { DriftWorkspace } from './components/DriftWorkspace';
import { GameTutorialOverlay } from './components/GameTutorialOverlay';
import { Header } from './components/Header';
import { QrShareModal } from './components/QrShareModal';
import { RevealRuleModal } from './components/RevealRuleModal';
import { SecurityCamouflageModal } from './components/SecurityCamouflageModal';
import { isDbConfigured, supabase } from './supabaseClient.js';
import {
  ChatMaskingConfig,
  ControlsHideRuleConfig,
  DEFAULT_CONTROLS_HIDE_RULE,
  DEFAULT_REVEAL_RULE,
  KnownPersonProfile,
  MchatAccountVault,
  MchatContact,
  MchatMessage,
  MchatUiMode,
  MchatUser,
  RevealRuleConfig,
} from './types';
import {
  extractLatestVaultFromMessages,
  isVaultMessage,
  persistAccountVault,
} from './utils/accountVault';
import {
  buildGroupChatId,
  isGroupChatId,
  normalizeGroupMembers,
  parseStoredPayload,
} from './utils/groupMessages';

function readStoredMchatUser(): MchatUser | null {
  try {
    const raw = localStorage.getItem('mchat_user');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.email === 'string' &&
      parsed.email.trim().toLowerCase().endsWith('@gmail.com')
    ) {
      const normalizedEmail = parsed.email.trim().toLowerCase();
      return {
        ...parsed,
        email: normalizedEmail,
        username: parsed.username || parsed.display_name || normalizedEmail.split('@')[0],
        display_name: parsed.display_name || parsed.username || normalizedEmail.split('@')[0],
      };
    }
  } catch {
    // Ignore malformed storage entry
  }
  return null;
}

function readStoredControlsHideRule(): ControlsHideRuleConfig {
  try {
    const raw = localStorage.getItem('mchat_controls_hide_rule');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.triggerType && parsed.summary) {
        return parsed as ControlsHideRuleConfig;
      }
    }
  } catch {
    // Ignore malformed storage entry
  }
  return DEFAULT_CONTROLS_HIDE_RULE;
}

function readStoredChatMaskingConfigs(): Record<string, ChatMaskingConfig> {
  try {
    const raw = localStorage.getItem('mchat_chat_masking_configs');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, ChatMaskingConfig>;
      }
    }
  } catch {
    // Ignore malformed storage entry
  }
  return {};
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<MchatUser | null>(() => readStoredMchatUser());
  const [messages, setMessages] = useState<MchatMessage[]>([]);
  const [manualContacts, setManualContacts] = useState<string[]>([]);
  const [knownProfiles, setKnownProfiles] = useState<KnownPersonProfile[]>([]);
  const [activeChatEmail, setActiveChatEmail] = useState<string | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isCamouflageModalOpen, setIsCamouflageModalOpen] = useState(false);
  const [isRevealRuleModalOpen, setIsRevealRuleModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [chatMaskingConfigs, setChatMaskingConfigs] = useState<Record<string, ChatMaskingConfig>>(
    () => readStoredChatMaskingConfigs()
  );
  const [maskingModalState, setMaskingModalState] = useState<{
    isOpen: boolean;
    email: string;
    initialMode: 'direct' | 'group';
    isEditingExisting: boolean;
  }>({ isOpen: false, email: '', initialMode: 'direct', isEditingExisting: false });
  const [uiMode, setUiMode] = useState<MchatUiMode>(() => {
    const saved = localStorage.getItem('mchat_ui_mode');
    return saved === 'drift' ? 'drift' : 'normal';
  });
  const [revealRule, setRevealRule] = useState<RevealRuleConfig>(() => {
    try {
      const raw = localStorage.getItem('mchat_reveal_rule');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.triggerType && parsed.summary) {
          return parsed as RevealRuleConfig;
        }
      }
    } catch {
      // Ignore malformed storage
    }
    return DEFAULT_REVEAL_RULE;
  });
  const [controlsHideRule, setControlsHideRule] = useState<ControlsHideRuleConfig>(() =>
    readStoredControlsHideRule()
  );
  const [areControlsRevealed, setAreControlsRevealed] = useState<boolean>(
    () => !readStoredControlsHideRule().hiddenByDefault
  );
  const [camouflagePrompt, setCamouflagePrompt] = useState<string>(
    () => localStorage.getItem('mchat_camouflage_prompt') || ''
  );
  const [savedCamouflageHtml, setSavedCamouflageHtml] = useState<string>(
    () => localStorage.getItem('mchat_custom_camouflage_html') || ''
  );
  const [isCamouflageActive, setIsCamouflageActive] = useState<boolean>(() => {
    const active = localStorage.getItem('mchat_camouflage_active') === 'true';
    const html = localStorage.getItem('mchat_custom_camouflage_html') || '';
    return active && Boolean(html);
  });
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const active = localStorage.getItem('mchat_camouflage_active') === 'true';
    const html = localStorage.getItem('mchat_custom_camouflage_html') || '';
    return active && Boolean(html);
  });
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    const storedUser = readStoredMchatUser();
    const active = localStorage.getItem('mchat_camouflage_active') === 'true';
    const html = localStorage.getItem('mchat_custom_camouflage_html') || '';
    return !(storedUser && active && Boolean(html));
  });
  const [errorToast, setErrorToast] = useState<string | null>(() =>
    isDbConfigured
      ? null
      : 'Missing Vite environment keys: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  );
  const [tutorialMode, setTutorialMode] = useState<'closed' | 'prompt' | 'active'>('closed');
  const [driftTutorialPaneSignal, setDriftTutorialPaneSignal] = useState<{
    pane: 'reels' | 'stream' | 'branch';
    nonce: number;
  } | null>(null);

  const userPressedBackRef = useRef(false);
  const tutorialPromptedThisSessionRef = useRef<string | null>(null);
  const lastVaultUpdatedAtMsRef = useRef<number>((() => {
    const raw = localStorage.getItem('mchat_vault_updated_at');
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  })());
  const brandTapRef = useRef<{ count: number; lastTapMs: number }>({ count: 0, lastTapMs: 0 });
  const brandHoldTimerRef = useRef<number | null>(null);
  const myEmail = currentUser ? currentUser.email.trim().toLowerCase() : '';
  const showSecurityControls = !controlsHideRule.hiddenByDefault || areControlsRevealed;
  const uiShowSecurityControls = showSecurityControls || tutorialMode === 'active';

  const markTutorialHandled = useCallback(() => {
    if (myEmail) {
      localStorage.setItem(`hyeon_tutorial_done:${myEmail}`, 'true');
    }
    setTutorialMode('closed');
  }, [myEmail]);

  const handleOpenTutorial = useCallback(() => {
    setTutorialMode('active');
  }, []);

  // Automatically offer the game tutorial prompt once for unseen signed-in users after intro & when unlocked
  useEffect(() => {
    if (!myEmail || showIntro || isLocked) {
      if (isLocked) {
        setTutorialMode('closed');
      }
      return;
    }

    if (tutorialPromptedThisSessionRef.current === myEmail) {
      return;
    }

    const alreadyDone = localStorage.getItem(`hyeon_tutorial_done:${myEmail}`) === 'true';
    tutorialPromptedThisSessionRef.current = myEmail;
    if (alreadyDone) return;

    const timer = window.setTimeout(() => {
      setTutorialMode((prev) => (prev === 'closed' ? 'prompt' : prev));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [myEmail, showIntro, isLocked]);

  const toggleControlsRevealed = useCallback(() => {
    setAreControlsRevealed((prev) => !prev);
  }, []);

  const applyVault = useCallback((vault: MchatAccountVault, allowLock: boolean) => {
    if (vault.updatedAt) {
      const parsedMs = new Date(vault.updatedAt).getTime();
      if (!Number.isNaN(parsedMs) && parsedMs > lastVaultUpdatedAtMsRef.current) {
        lastVaultUpdatedAtMsRef.current = parsedMs;
        localStorage.setItem('mchat_vault_updated_at', String(parsedMs));
      }
    }

    if (vault.geminiApiKey) {
      setCurrentUser((prev) => {
        if (!prev || prev.gemini_api_key === vault.geminiApiKey) return prev;
        const nextUser = { ...prev, gemini_api_key: vault.geminiApiKey };
        localStorage.setItem('mchat_user', JSON.stringify(nextUser));
        return nextUser;
      });
    }

    if (vault.uiMode === 'drift' || vault.uiMode === 'normal') {
      setUiMode(vault.uiMode);
      localStorage.setItem('mchat_ui_mode', vault.uiMode);
    }

    if (vault.revealRule) {
      setRevealRule(vault.revealRule);
      localStorage.setItem('mchat_reveal_rule', JSON.stringify(vault.revealRule));
    }

    if (vault.controlsHideRule) {
      const nextRule = vault.controlsHideRule;
      setControlsHideRule((prevRule) => {
        if (JSON.stringify(prevRule) !== JSON.stringify(nextRule)) {
          setAreControlsRevealed(!nextRule.hiddenByDefault);
        }
        return nextRule;
      });
      localStorage.setItem('mchat_controls_hide_rule', JSON.stringify(nextRule));
      if (allowLock) {
        setAreControlsRevealed(!nextRule.hiddenByDefault);
      }
    }

    if (typeof vault.camouflagePrompt === 'string') {
      setCamouflagePrompt(vault.camouflagePrompt);
      localStorage.setItem('mchat_camouflage_prompt', vault.camouflagePrompt);
    }

    if (typeof vault.camouflageHtml === 'string') {
      setSavedCamouflageHtml(vault.camouflageHtml);
      localStorage.setItem('mchat_custom_camouflage_html', vault.camouflageHtml);
    }

    if (vault.chatMaskingConfigs && typeof vault.chatMaskingConfigs === 'object') {
      setChatMaskingConfigs(vault.chatMaskingConfigs);
      localStorage.setItem(
        'mchat_chat_masking_configs',
        JSON.stringify(vault.chatMaskingConfigs)
      );
    }

    const active = Boolean(vault.camouflageActive && vault.camouflageHtml);
    setIsCamouflageActive(active);
    localStorage.setItem('mchat_camouflage_active', active ? 'true' : 'false');

    if (allowLock && active) {
      setIsLocked(true);
    }
  }, []);

  const syncVaultToDb = useCallback(
    async (overrides: Partial<MchatAccountVault>): Promise<{ error: any }> => {
      if (!myEmail || !isDbConfigured) return { error: null };
      const nowMs = Math.max(Date.now(), lastVaultUpdatedAtMsRef.current + 1);
      const updatedAt = new Date(nowMs).toISOString();
      lastVaultUpdatedAtMsRef.current = nowMs;
      localStorage.setItem('mchat_vault_updated_at', String(nowMs));
      const nextVault: MchatAccountVault = {
        geminiApiKey: overrides.geminiApiKey ?? currentUser?.gemini_api_key ?? '',
        uiMode: overrides.uiMode ?? uiMode,
        revealRule: overrides.revealRule ?? revealRule,
        controlsHideRule: overrides.controlsHideRule ?? controlsHideRule,
        camouflagePrompt: overrides.camouflagePrompt ?? camouflagePrompt,
        camouflageHtml: overrides.camouflageHtml ?? savedCamouflageHtml,
        camouflageActive: overrides.camouflageActive ?? isCamouflageActive,
        chatMaskingConfigs: overrides.chatMaskingConfigs ?? chatMaskingConfigs,
        updatedAt,
      };
      try {
        const res = await persistAccountVault(myEmail, nextVault);
        if (res.error) {
          console.warn('Account vault sync warning:', res.error);
        }
        return res;
      } catch (err) {
        console.warn('Account vault sync warning:', err);
        return { error: err };
      }
    },
    [
      myEmail,
      currentUser?.gemini_api_key,
      uiMode,
      revealRule,
      controlsHideRule,
      camouflagePrompt,
      savedCamouflageHtml,
      isCamouflageActive,
      chatMaskingConfigs,
    ]
  );

  // Listen for secret unlock postMessage from the camouflage iframe + emergency & hidden-control shortcuts
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data === 'UNLOCK_MCHAT') {
        setIsLocked(false);
      }
    };

    let escCount = 0;
    let lastEscTime = 0;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isLocked) {
        if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'u') {
          event.preventDefault();
          setIsLocked(false);
          return;
        }
        if (event.key === 'Escape') {
          const now = Date.now();
          escCount = now - lastEscTime < 2000 ? escCount + 1 : 1;
          lastEscTime = now;
          if (escCount >= 5) {
            escCount = 0;
            setIsLocked(false);
          }
        }
        return;
      }

      if (
        currentUser &&
        controlsHideRule.hiddenByDefault &&
        controlsHideRule.triggerType === 'keyboard_shortcut'
      ) {
        const expectedKey = (controlsHideRule.shortcutKey || 'h').toLowerCase();
        if (
          (event.ctrlKey || event.metaKey) &&
          event.shiftKey &&
          event.key.toLowerCase() === expectedKey
        ) {
          event.preventDefault();
          toggleControlsRevealed();
        }
      }
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLocked, currentUser, controlsHideRule, toggleControlsRevealed]);

  useEffect(() => {
    return () => {
      if (brandHoldTimerRef.current) {
        window.clearTimeout(brandHoldTimerRef.current);
      }
    };
  }, []);

  const mergeMessages = useCallback((incoming: MchatMessage[]) => {
    const filtered = incoming.filter((item) => !isVaultMessage(item));
    if (filtered.length === 0) return;

    setMessages((prev) => {
      const byId = new Map<string, MchatMessage>();
      for (const item of prev) {
        if (!isVaultMessage(item)) {
          byId.set(String(item.id), item);
        }
      }
      let changed = false;
      for (const item of filtered) {
        const key = String(item.id);
        const existing = byId.get(key);
        if (
          !existing ||
          existing.cover_message !== item.cover_message ||
          existing.secret_payload !== item.secret_payload
        ) {
          changed = true;
        }
        byId.set(key, item);
      }
      if (!changed && byId.size === prev.length) {
        return prev;
      }
      const list = Array.from(byId.values());
      list.sort((a, b) => {
        const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
        return ta - tb;
      });
      return list;
    });
  }, []);

  const fetchAllMyMessages = useCallback(async () => {
    if (!myEmail || !isDbConfigured) return;

    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_email.eq.${myEmail},recipient_email.eq.${myEmail}`)
      .order('created_at', { ascending: true });

    if (error) {
      setErrorToast(`Supabase error (Fetch Messages): ${error.message}`);
      return;
    }

    if (Array.isArray(data)) {
      const rows = data as MchatMessage[];
      const remoteVault = extractLatestVaultFromMessages(rows, myEmail);
      if (remoteVault && remoteVault.updatedAt) {
        const remoteMs = new Date(remoteVault.updatedAt).getTime();
        if (!Number.isNaN(remoteMs) && remoteMs > lastVaultUpdatedAtMsRef.current) {
          applyVault(remoteVault, false);
        }
      }
      mergeMessages(rows);
    }
  }, [myEmail, mergeMessages, applyVault]);

  const fetchKnownProfiles = useCallback(async () => {
    if (!myEmail || !isDbConfigured) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('email, username');

    if (error || !Array.isArray(data)) {
      return;
    }

    const seen = new Set<string>();
    const list: KnownPersonProfile[] = [];
    for (const row of data as Array<{ email?: string; username?: string }>) {
      const cleanEmail = String(row.email || '').trim().toLowerCase();
      if (!cleanEmail || seen.has(cleanEmail)) continue;
      seen.add(cleanEmail);
      const cleanName = String(row.username || '').trim() || cleanEmail.split('@')[0];
      list.push({ email: cleanEmail, name: cleanName });
    }
    list.sort((a, b) => a.name.localeCompare(b.name));
    setKnownProfiles(list);
  }, [myEmail]);

  // Permanent history sync: immediate fetch + every 2 seconds + Realtime INSERT subscription
  useEffect(() => {
    if (!myEmail || !isDbConfigured) return;

    fetchAllMyMessages();
    fetchKnownProfiles();

    const intervalId = window.setInterval(() => {
      fetchAllMyMessages();
    }, 2000);

    const profilesIntervalId = window.setInterval(() => {
      fetchKnownProfiles();
    }, 10000);

    const channel = supabase
      .channel('public:messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => {
          fetchAllMyMessages();
        }
      )
      .subscribe((_status, err) => {
        if (err) {
          console.warn('Supabase Realtime warning (2s polling active):', err.message);
        }
      });

    return () => {
      window.clearInterval(intervalId);
      window.clearInterval(profilesIntervalId);
      supabase.removeChannel(channel);
    };
  }, [myEmail, fetchAllMyMessages, fetchKnownProfiles]);

  const profileNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const person of knownProfiles) {
      map[person.email.trim().toLowerCase()] = person.name;
    }
    return map;
  }, [knownProfiles]);

  const formatFallbackRealName = useCallback(
    (partnerEmail: string): string => {
      const clean = partnerEmail.trim().toLowerCase();
      if (profileNameMap[clean]) {
        return profileNameMap[clean];
      }
      if (clean.endsWith('@mchat.local')) {
        const handle = clean.slice(0, -'@mchat.local'.length);
        const stripped = handle.replace(/\.[a-z0-9]{4,}$/, '').replace(/\./g, ' ').trim();
        if (stripped) {
          return stripped.replace(/\b\w/g, (c) => c.toUpperCase());
        }
      }
      return clean.split('@')[0] || 'Contact';
    },
    [profileNameMap]
  );

  const discoveredGroups = useMemo(() => {
    const groups: Record<string, { id: string; name: string; members: string[] }> = {};

    for (const [key, cfg] of Object.entries(chatMaskingConfigs)) {
      const cleanId = key.trim().toLowerCase();
      if (isGroupChatId(cleanId) || cfg?.isGroup) {
        groups[cleanId] = {
          id: cleanId,
          name: cfg?.displayName?.trim() || 'Group Chat',
          members: normalizeGroupMembers(cfg?.groupMembers || [], myEmail),
        };
      }
    }

    for (const msg of messages) {
      if (isVaultMessage(msg)) continue;
      const decoded = parseStoredPayload(msg);
      if (!decoded.group) continue;
      const gid = decoded.group.id;
      const existing = groups[gid];
      const mergedMembers = normalizeGroupMembers(
        [
          ...(existing?.members || []),
          ...decoded.group.members,
          String(msg.sender_email || ''),
          String(msg.recipient_email || ''),
        ],
        myEmail
      );
      groups[gid] = {
        id: gid,
        name: chatMaskingConfigs[gid]?.displayName?.trim() || existing?.name || decoded.group.name,
        members: mergedMembers,
      };
    }

    return groups;
  }, [chatMaskingConfigs, messages, myEmail]);

  const resolveContactDisplayName = useCallback(
    (partnerEmail: string): string => {
      const clean = partnerEmail.trim().toLowerCase();
      if (!clean) return 'Contact';
      if (isGroupChatId(clean)) {
        return (
          chatMaskingConfigs[clean]?.displayName?.trim() ||
          discoveredGroups[clean]?.name ||
          'Group Chat'
        );
      }
      const config = chatMaskingConfigs[clean];
      const isMasked = config ? config.enabled : showSecurityControls;
      if (isMasked) {
        return config?.displayName?.trim() || 'Masked Contact';
      }
      return formatFallbackRealName(clean);
    },
    [chatMaskingConfigs, discoveredGroups, showSecurityControls, formatFallbackRealName]
  );

  const contacts: MchatContact[] = useMemo(() => {
    if (!myEmail) return [];
    const map = new Map<string, MchatContact>();

    for (const email of manualContacts) {
      const clean = email.trim().toLowerCase();
      if (clean && clean !== myEmail) {
        const groupInfo = discoveredGroups[clean];
        map.set(clean, {
          email: clean,
          displayName: resolveContactDisplayName(clean),
          lastCoverMessage: '',
          lastTimestamp: '',
          lastCreatedAtMs: 0,
          isGroup: isGroupChatId(clean) || Boolean(groupInfo),
          groupMembers: groupInfo?.members,
        });
      }
    }

    for (const groupInfo of Object.values(discoveredGroups)) {
      if (!map.has(groupInfo.id)) {
        map.set(groupInfo.id, {
          email: groupInfo.id,
          displayName: resolveContactDisplayName(groupInfo.id),
          lastCoverMessage: '',
          lastTimestamp: '',
          lastCreatedAtMs: 0,
          isGroup: true,
          groupMembers: groupInfo.members,
        });
      }
    }

    for (const msg of messages) {
      if (isVaultMessage(msg)) continue;
      const decoded = parseStoredPayload(msg);
      const ms = msg.created_at ? new Date(msg.created_at).getTime() : 0;
      const timeLabel = msg.created_at
        ? new Date(msg.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '';

      if (decoded.group) {
        const gid = decoded.group.id;
        const groupInfo = discoveredGroups[gid];
        const existing = map.get(gid);
        if (!existing || ms >= existing.lastCreatedAtMs) {
          map.set(gid, {
            email: gid,
            displayName: resolveContactDisplayName(gid),
            lastCoverMessage: msg.cover_message || '',
            lastTimestamp: timeLabel,
            lastCreatedAtMs: ms,
            isGroup: true,
            groupMembers: groupInfo?.members || decoded.group.members,
          });
        }
        continue;
      }

      const s = String(msg.sender_email || '').trim().toLowerCase();
      const r = String(msg.recipient_email || '').trim().toLowerCase();
      const partner = s === myEmail ? r : r === myEmail ? s : '';
      if (!partner || partner === myEmail) continue;

      const existing = map.get(partner);
      if (!existing || ms >= existing.lastCreatedAtMs) {
        map.set(partner, {
          email: partner,
          displayName: resolveContactDisplayName(partner),
          lastCoverMessage: msg.cover_message || '',
          lastTimestamp: timeLabel,
          lastCreatedAtMs: ms,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.lastCreatedAtMs - a.lastCreatedAtMs
    );
  }, [myEmail, messages, manualContacts, discoveredGroups, resolveContactDisplayName]);

  // Automatically open the latest active conversation when messages arrive for a user with no open chat
  useEffect(() => {
    if (!myEmail || activeChatEmail || userPressedBackRef.current) return;
    if (contacts.length > 0) {
      setActiveChatEmail(contacts[0].email);
    }
  }, [myEmail, activeChatEmail, contacts]);

  const activeMessages = useMemo(() => {
    if (!myEmail || !activeChatEmail) return [];
    const partner = activeChatEmail.trim().toLowerCase();
    if (isGroupChatId(partner)) {
      const seenGroupMsgIds = new Set<string>();
      const out: MchatMessage[] = [];
      for (const msg of messages) {
        if (isVaultMessage(msg)) continue;
        const decoded = parseStoredPayload(msg);
        if (!decoded.group || decoded.group.id !== partner) continue;
        const dedupKey = decoded.group.msgId
          ? `${partner}:${decoded.group.msgId}`
          : String(msg.id);
        if (seenGroupMsgIds.has(dedupKey)) continue;
        seenGroupMsgIds.add(dedupKey);
        out.push(msg);
      }
      return out;
    }

    return messages.filter((msg) => {
      if (isVaultMessage(msg)) return false;
      const decoded = parseStoredPayload(msg);
      if (decoded.group) return false;
      const s = String(msg.sender_email || '').trim().toLowerCase();
      const r = String(msg.recipient_email || '').trim().toLowerCase();
      return (s === myEmail && r === partner) || (s === partner && r === myEmail);
    });
  }, [myEmail, activeChatEmail, messages]);

  const activeChatDisplayName = useMemo(() => {
    if (!activeChatEmail) return '';
    return resolveContactDisplayName(activeChatEmail);
  }, [activeChatEmail, resolveContactDisplayName]);

  const activeGroupMembers = useMemo(() => {
    if (!activeChatEmail) return [];
    const clean = activeChatEmail.trim().toLowerCase();
    return discoveredGroups[clean]?.members || chatMaskingConfigs[clean]?.groupMembers || [];
  }, [activeChatEmail, discoveredGroups, chatMaskingConfigs]);

  const activeChatMaskingConfig: ChatMaskingConfig = useMemo(() => {
    if (!activeChatEmail) {
      return { enabled: false, personaPrompt: '' };
    }
    const cleanPartner = activeChatEmail.trim().toLowerCase();
    const explicit = chatMaskingConfigs[cleanPartner];
    if (explicit) {
      return explicit;
    }
    if (!showSecurityControls) {
      return {
        enabled: false,
        presetLabel: isGroupChatId(cleanPartner) ? 'Normal Group' : 'Normal Chat',
        personaPrompt: '',
        isGroup: isGroupChatId(cleanPartner),
      };
    }
    return {
      enabled: true,
      presetLabel: 'LLM Masked',
      personaPrompt: '',
      isGroup: isGroupChatId(cleanPartner),
    };
  }, [activeChatEmail, chatMaskingConfigs, showSecurityControls]);

  const handleAuthSuccess = (
    user: MchatUser,
    vault?: MchatAccountVault | null,
    options?: { lockImmediately?: boolean }
  ) => {
    userPressedBackRef.current = false;
    lastVaultUpdatedAtMsRef.current = 0;
    localStorage.removeItem('mchat_vault_updated_at');
    setCurrentUser(user);
    if (vault) {
      applyVault(vault, Boolean(options?.lockImmediately));
    } else {
      setControlsHideRule(DEFAULT_CONTROLS_HIDE_RULE);
      setAreControlsRevealed(true);
      setRevealRule(DEFAULT_REVEAL_RULE);
      setCamouflagePrompt('');
      setSavedCamouflageHtml('');
      setIsCamouflageActive(false);
      setIsLocked(false);
      setChatMaskingConfigs({});
    }
    setErrorToast(
      isDbConfigured
        ? null
        : 'Missing Vite environment keys: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  };

  const handleLogout = useCallback(() => {
    userPressedBackRef.current = false;
    lastVaultUpdatedAtMsRef.current = 0;
    localStorage.removeItem('mchat_user');
    localStorage.removeItem('mchat_vault_updated_at');
    localStorage.removeItem('mchat_reveal_rule');
    localStorage.removeItem('mchat_controls_hide_rule');
    localStorage.removeItem('mchat_camouflage_active');
    localStorage.removeItem('mchat_custom_camouflage_html');
    localStorage.removeItem('mchat_camouflage_prompt');
    localStorage.removeItem('mchat_drift_branches');
    localStorage.removeItem('mchat_chat_masking_configs');
    setCurrentUser(null);
    setMessages([]);
    setManualContacts([]);
    setKnownProfiles([]);
    setActiveChatEmail(null);
    setChatMaskingConfigs({});
    setMaskingModalState({
      isOpen: false,
      email: '',
      initialMode: 'direct',
      isEditingExisting: false,
    });
    setRevealRule(DEFAULT_REVEAL_RULE);
    setControlsHideRule(DEFAULT_CONTROLS_HIDE_RULE);
    setAreControlsRevealed(true);
    setCamouflagePrompt('');
    setSavedCamouflageHtml('');
    setIsCamouflageActive(false);
    setIsLocked(false);
    setTutorialMode('closed');
    tutorialPromptedThisSessionRef.current = null;
  }, []);

  // Verify any cached browser user still exists in public.profiles; if the DB was wiped, open Create Account screen
  useEffect(() => {
    if (!myEmail || !isDbConfigured) return;
    let cancelled = false;

    (async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email')
        .ilike('email', myEmail)
        .maybeSingle();

      if (!cancelled && !error && !data) {
        handleLogout();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [myEmail, handleLogout]);

  const handleSelectContact = (email: string) => {
    userPressedBackRef.current = false;
    setActiveChatEmail(email.trim().toLowerCase());
  };

  const handleStartNewChat = (email: string, mode: 'direct' | 'group' = 'direct') => {
    const clean = email.trim().toLowerCase();
    if (showSecurityControls) {
      setMaskingModalState({
        isOpen: true,
        email: mode === 'group' ? '' : clean,
        initialMode: mode,
        isEditingExisting: false,
      });
      return;
    }

    if (!clean || !clean.includes('@') || clean === myEmail) return;
    userPressedBackRef.current = false;
    setChatMaskingConfigs((prev) => {
      if (prev[clean]) return prev;
      const plainConfig: ChatMaskingConfig = {
        enabled: false,
        presetId: 'plain',
        presetLabel: 'Normal Chat',
        personaPrompt: '',
        updatedAt: new Date().toISOString(),
      };
      const next = { ...prev, [clean]: plainConfig };
      localStorage.setItem('mchat_chat_masking_configs', JSON.stringify(next));
      syncVaultToDb({ chatMaskingConfigs: next });
      return next;
    });
    setManualContacts((prev) => (prev.includes(clean) ? prev : [clean, ...prev]));
    setActiveChatEmail(clean);
  };

  const handleCreateNormalGroup = (groupName: string, memberEmails: string[]) => {
    const cleanName = groupName.trim();
    if (!cleanName || !myEmail) return;
    const normalizedMembers = normalizeGroupMembers(memberEmails, myEmail);
    if (normalizedMembers.length < 2) return;

    const groupId = buildGroupChatId(cleanName);
    const plainGroupConfig: ChatMaskingConfig = {
      enabled: false,
      displayName: cleanName,
      presetId: 'plain',
      presetLabel: 'Normal Group',
      personaPrompt: '',
      isGroup: true,
      groupMembers: normalizedMembers,
      updatedAt: new Date().toISOString(),
    };

    userPressedBackRef.current = false;
    setChatMaskingConfigs((prev) => {
      const next = { ...prev, [groupId]: plainGroupConfig };
      localStorage.setItem('mchat_chat_masking_configs', JSON.stringify(next));
      syncVaultToDb({ chatMaskingConfigs: next });
      return next;
    });
    setManualContacts((prev) => (prev.includes(groupId) ? prev : [groupId, ...prev]));
    setActiveChatEmail(groupId);
  };

  const handleConfirmChatMasking = (partnerEmailOrGroupId: string, config: ChatMaskingConfig) => {
    const clean = partnerEmailOrGroupId.trim().toLowerCase();
    if (!clean || !clean.includes('@') || clean === myEmail) return;
    userPressedBackRef.current = false;
    setChatMaskingConfigs((prev) => {
      const next = { ...prev, [clean]: config };
      localStorage.setItem('mchat_chat_masking_configs', JSON.stringify(next));
      syncVaultToDb({ chatMaskingConfigs: next });
      return next;
    });
    setManualContacts((prev) => (prev.includes(clean) ? prev : [clean, ...prev]));
    setActiveChatEmail(clean);
    setMaskingModalState({
      isOpen: false,
      email: '',
      initialMode: 'direct',
      isEditingExisting: false,
    });
  };

  const handleMessageAppended = useCallback(
    (msg: MchatMessage) => {
      mergeMessages([msg]);
      const partner = activeChatEmail?.trim().toLowerCase();
      if (partner && activeChatMaskingConfig.enabled && !chatMaskingConfigs[partner]) {
        const persisted: ChatMaskingConfig = {
          ...activeChatMaskingConfig,
          enabled: true,
          updatedAt: new Date().toISOString(),
        };
        setChatMaskingConfigs((prev) => {
          if (prev[partner]) return prev;
          const next = { ...prev, [partner]: persisted };
          localStorage.setItem('mchat_chat_masking_configs', JSON.stringify(next));
          syncVaultToDb({ chatMaskingConfigs: next });
          return next;
        });
      }
    },
    [mergeMessages, activeChatEmail, activeChatMaskingConfig, chatMaskingConfigs, syncVaultToDb]
  );

  const handleUpdateApiKey = useCallback(
    async (newKey: string): Promise<{ error: any }> => {
      const cleanKey = newKey.trim();
      if (!cleanKey) {
        return { error: new Error('API key cannot be empty.') };
      }
      setCurrentUser((prev) => {
        if (!prev) return prev;
        const nextUser = { ...prev, gemini_api_key: cleanKey };
        localStorage.setItem('mchat_user', JSON.stringify(nextUser));
        return nextUser;
      });
      return syncVaultToDb({ geminiApiKey: cleanKey });
    },
    [syncVaultToDb]
  );

  const handleBackToContacts = () => {
    userPressedBackRef.current = true;
    setActiveChatEmail(null);
  };

  const handleModeChange = (nextMode: MchatUiMode) => {
    setUiMode(nextMode);
    localStorage.setItem('mchat_ui_mode', nextMode);
    if (currentUser) {
      syncVaultToDb({ uiMode: nextMode });
    }
  };

  const handleLockScreen = () => {
    if (isCamouflageActive && savedCamouflageHtml) {
      setIsLocked(true);
    } else {
      setIsCamouflageModalOpen(true);
    }
  };

  const handleBrandClick = useCallback(() => {
    if (!controlsHideRule.hiddenByDefault || controlsHideRule.triggerType !== 'brand_multi_click') {
      return;
    }
    const now = Date.now();
    const prev = brandTapRef.current;
    const count = now - prev.lastTapMs < 1500 ? prev.count + 1 : 1;
    brandTapRef.current = { count, lastTapMs: now };
    const required = Math.max(1, controlsHideRule.requiredCount || 3);
    if (count >= required) {
      brandTapRef.current = { count: 0, lastTapMs: 0 };
      toggleControlsRevealed();
    }
  }, [controlsHideRule, toggleControlsRevealed]);

  const handleBrandHoldStart = useCallback(() => {
    if (!controlsHideRule.hiddenByDefault || controlsHideRule.triggerType !== 'brand_long_press') {
      return;
    }
    if (brandHoldTimerRef.current) {
      window.clearTimeout(brandHoldTimerRef.current);
    }
    brandHoldTimerRef.current = window.setTimeout(() => {
      brandHoldTimerRef.current = null;
      toggleControlsRevealed();
    }, Math.max(400, controlsHideRule.holdMs || 1200));
  }, [controlsHideRule, toggleControlsRevealed]);

  const handleBrandHoldEnd = useCallback(() => {
    if (brandHoldTimerRef.current) {
      window.clearTimeout(brandHoldTimerRef.current);
      brandHoldTimerRef.current = null;
    }
  }, []);

  const handleHeaderDoubleClick = useCallback(() => {
    if (!controlsHideRule.hiddenByDefault || controlsHideRule.triggerType !== 'header_double_click') {
      return;
    }
    toggleControlsRevealed();
  }, [controlsHideRule, toggleControlsRevealed]);

  const handleSecretKeywordInput = useCallback(
    (text: string): boolean => {
      if (!controlsHideRule.hiddenByDefault || controlsHideRule.triggerType !== 'secret_keyword') {
        return false;
      }
      const target = (controlsHideRule.secretPhrase || '/controls').trim().toLowerCase();
      if (!target) return false;
      if (text.trim().toLowerCase() === target) {
        toggleControlsRevealed();
        return true;
      }
      return false;
    },
    [controlsHideRule, toggleControlsRevealed]
  );

  const handleSaveControlsRule = (nextRule: ControlsHideRuleConfig) => {
    setControlsHideRule(nextRule);
    localStorage.setItem('mchat_controls_hide_rule', JSON.stringify(nextRule));
    setAreControlsRevealed(!nextRule.hiddenByDefault);
    syncVaultToDb({ controlsHideRule: nextRule });
  };

  return (
    <div className="h-[100dvh] w-screen bg-[#0b0d13] text-slate-100 flex flex-col overflow-hidden">
      {!currentUser ? (
        <>
          <Header
            currentUser={null}
            onLogout={handleLogout}
            onOpenQr={() => setIsQrModalOpen(true)}
            isCamouflageActive={isCamouflageActive}
            onOpenCamouflage={() => setIsCamouflageModalOpen(true)}
            onLockScreen={handleLockScreen}
            errorToast={errorToast}
            onDismissError={() => setErrorToast(null)}
          />
          <AuthScreen
            selectedMode={uiMode}
            onModeChange={handleModeChange}
            onAuthSuccess={handleAuthSuccess}
            onSupabaseError={(msg) => setErrorToast(msg)}
          />
        </>
      ) : uiMode === 'drift' ? (
        <DriftWorkspace
          currentUser={currentUser}
          contacts={contacts}
          knownProfiles={knownProfiles}
          activeChatEmail={activeChatEmail}
          activeChatDisplayName={activeChatDisplayName}
          activeGroupMembers={activeGroupMembers}
          messages={activeMessages}
          revealRule={revealRule}
          chatMaskingConfig={activeChatMaskingConfig}
          isCamouflageActive={isCamouflageActive}
          showSecurityControls={uiShowSecurityControls}
          errorToast={errorToast}
          onDismissError={() => setErrorToast(null)}
          onSelectContact={handleSelectContact}
          onStartNewChat={handleStartNewChat}
          onCreateNormalGroup={handleCreateNormalGroup}
          onMessageAppended={handleMessageAppended}
          onSupabaseError={(msg) => setErrorToast(msg)}
          onOpenRevealRule={() => setIsRevealRuleModalOpen(true)}
          onOpenApiKey={() => setIsApiKeyModalOpen(true)}
          onOpenMaskingSetup={() => {
            if (activeChatEmail) {
              setMaskingModalState({
                isOpen: true,
                email: activeChatEmail,
                initialMode: isGroupChatId(activeChatEmail) ? 'group' : 'direct',
                isEditingExisting: true,
              });
            }
          }}
          onOpenCamouflage={() => setIsCamouflageModalOpen(true)}
          onLockScreen={handleLockScreen}
          onOpenQr={() => setIsQrModalOpen(true)}
          onSwitchToNormal={() => handleModeChange('normal')}
          onOpenTutorial={handleOpenTutorial}
          tutorialPaneSignal={driftTutorialPaneSignal}
          onLogout={handleLogout}
          onBrandClick={handleBrandClick}
          onBrandHoldStart={handleBrandHoldStart}
          onBrandHoldEnd={handleBrandHoldEnd}
          onHeaderDoubleClick={handleHeaderDoubleClick}
          onSecretKeywordInput={handleSecretKeywordInput}
        />
      ) : (
        <>
          <Header
            currentUser={currentUser}
            onLogout={handleLogout}
            onOpenQr={() => setIsQrModalOpen(true)}
            isCamouflageActive={isCamouflageActive}
            showSecurityControls={uiShowSecurityControls}
            onOpenCamouflage={() => setIsCamouflageModalOpen(true)}
            onLockScreen={handleLockScreen}
            onSwitchToDrift={() => handleModeChange('drift')}
            onOpenTutorial={handleOpenTutorial}
            onBrandClick={handleBrandClick}
            onBrandHoldStart={handleBrandHoldStart}
            onBrandHoldEnd={handleBrandHoldEnd}
            onHeaderDoubleClick={handleHeaderDoubleClick}
            errorToast={errorToast}
            onDismissError={() => setErrorToast(null)}
          />
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <ContactsSidebar
              contacts={contacts}
              activeChatEmail={activeChatEmail}
              myEmail={myEmail}
              knownProfiles={knownProfiles}
              showSecurityControls={uiShowSecurityControls}
              onSelectContact={handleSelectContact}
              onStartNewChat={handleStartNewChat}
              onCreateNormalGroup={handleCreateNormalGroup}
              hideOnMobile={Boolean(activeChatEmail)}
            />

            <ChatWindow
              currentUser={currentUser}
              activeChatEmail={activeChatEmail}
              activeChatDisplayName={activeChatDisplayName}
              activeGroupMembers={activeGroupMembers}
              knownProfiles={knownProfiles}
              messages={activeMessages}
              revealRule={revealRule}
              chatMaskingConfig={activeChatMaskingConfig}
              showSecurityControls={uiShowSecurityControls}
              onSecretKeywordInput={handleSecretKeywordInput}
              onOpenRevealRule={() => setIsRevealRuleModalOpen(true)}
              onOpenApiKey={() => setIsApiKeyModalOpen(true)}
              onOpenMaskingSetup={() => {
                if (activeChatEmail) {
                  setMaskingModalState({
                    isOpen: true,
                    email: activeChatEmail,
                    initialMode: isGroupChatId(activeChatEmail) ? 'group' : 'direct',
                    isEditingExisting: true,
                  });
                }
              }}
              onBackToContacts={handleBackToContacts}
              onMessageAppended={handleMessageAppended}
              onSupabaseError={(msg) => setErrorToast(msg)}
            />
          </div>
        </>
      )}

      <ChatMaskingSetupModal
        isOpen={maskingModalState.isOpen}
        initialEmail={maskingModalState.email}
        initialMode={maskingModalState.initialMode}
        myEmail={myEmail}
        knownProfiles={knownProfiles}
        uiMode={uiMode}
        existingConfig={
          maskingModalState.email
            ? chatMaskingConfigs[maskingModalState.email.trim().toLowerCase()] || null
            : null
        }
        isEditingExisting={maskingModalState.isEditingExisting}
        onClose={() =>
          setMaskingModalState({
            isOpen: false,
            email: '',
            initialMode: 'direct',
            isEditingExisting: false,
          })
        }
        onConfirm={handleConfirmChatMasking}
      />

      <QrShareModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
      />

      <RevealRuleModal
        isOpen={isRevealRuleModalOpen}
        currentRule={revealRule}
        userApiKey={currentUser?.gemini_api_key}
        onClose={() => setIsRevealRuleModalOpen(false)}
        onSaveRule={(rule) => {
          setRevealRule(rule);
          syncVaultToDb({ revealRule: rule });
        }}
      />

      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        userEmail={myEmail}
        currentApiKey={currentUser?.gemini_api_key}
        uiMode={uiMode}
        onClose={() => setIsApiKeyModalOpen(false)}
        onApiKeySaved={handleUpdateApiKey}
      />

      <SecurityCamouflageModal
        isOpen={isCamouflageModalOpen}
        isCamouflageActive={isCamouflageActive}
        userApiKey={currentUser?.gemini_api_key}
        controlsHideRule={controlsHideRule}
        onSaveControlsRule={handleSaveControlsRule}
        onClose={() => setIsCamouflageModalOpen(false)}
        onActivated={(html, promptUsed) => {
          setCamouflagePrompt(promptUsed);
          setSavedCamouflageHtml(html);
          setIsCamouflageActive(true);
          setIsCamouflageModalOpen(false);
          setIsLocked(true);
          syncVaultToDb({
            camouflagePrompt: promptUsed,
            camouflageHtml: html,
            camouflageActive: true,
          });
        }}
        onDisabled={() => {
          setIsCamouflageActive(false);
          setIsLocked(false);
          setIsCamouflageModalOpen(false);
          syncVaultToDb({
            camouflageActive: false,
          });
        }}
      />

      {currentUser && !showIntro && !(isCamouflageActive && isLocked && savedCamouflageHtml) && (
        <GameTutorialOverlay
          mode={tutorialMode}
          uiMode={uiMode}
          hasActiveChat={Boolean(activeChatEmail)}
          controlsHiddenByDefault={!showSecurityControls}
          revealRuleSummary={revealRule.summary}
          controlsHideSummary={controlsHideRule.summary}
          onStartTutorial={() => setTutorialMode('active')}
          onSkipTutorial={markTutorialHandled}
          onFinishTutorial={markTutorialHandled}
          onRequestDriftPane={(pane) =>
            setDriftTutorialPaneSignal({ pane, nonce: Date.now() })
          }
        />
      )}

      {showIntro && !(currentUser && isCamouflageActive && isLocked && savedCamouflageHtml) && (
        <CinematicIntro onComplete={() => setShowIntro(false)} />
      )}

      {currentUser && isCamouflageActive && isLocked && savedCamouflageHtml && (
        <iframe
          title="Security Camouflage"
          srcDoc={savedCamouflageHtml}
          sandbox="allow-scripts allow-forms allow-modals"
          className="fixed inset-0 w-screen h-screen border-0 z-[9999] bg-black"
        />
      )}
    </div>
  );
}
