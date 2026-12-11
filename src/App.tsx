import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { ChatWindow } from './components/ChatWindow';
import { ContactsSidebar } from './components/ContactsSidebar';
import { DriftWorkspace } from './components/DriftWorkspace';
import { Header } from './components/Header';
import { QrShareModal } from './components/QrShareModal';
import { RevealRuleModal } from './components/RevealRuleModal';
import { SecurityCamouflageModal } from './components/SecurityCamouflageModal';
import { isDbConfigured, supabase } from './supabaseClient.js';
import {
  ControlsHideRuleConfig,
  DEFAULT_CONTROLS_HIDE_RULE,
  DEFAULT_REVEAL_RULE,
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

export default function App() {
  const [currentUser, setCurrentUser] = useState<MchatUser | null>(() => readStoredMchatUser());
  const [messages, setMessages] = useState<MchatMessage[]>([]);
  const [manualContacts, setManualContacts] = useState<string[]>([]);
  const [activeChatEmail, setActiveChatEmail] = useState<string | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isCamouflageModalOpen, setIsCamouflageModalOpen] = useState(false);
  const [isRevealRuleModalOpen, setIsRevealRuleModalOpen] = useState(false);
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
  const [errorToast, setErrorToast] = useState<string | null>(() =>
    isDbConfigured
      ? null
      : 'Missing Vite environment keys: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  );

  const userPressedBackRef = useRef(false);
  const lastVaultUpdatedAtRef = useRef<string>('');
  const brandTapRef = useRef<{ count: number; lastTapMs: number }>({ count: 0, lastTapMs: 0 });
  const brandHoldTimerRef = useRef<number | null>(null);
  const myEmail = currentUser ? currentUser.email.trim().toLowerCase() : '';
  const showSecurityControls = !controlsHideRule.hiddenByDefault || areControlsRevealed;

  const toggleControlsRevealed = useCallback(() => {
    setAreControlsRevealed((prev) => !prev);
  }, []);

  const applyVault = useCallback((vault: MchatAccountVault, allowLock: boolean) => {
    if (vault.updatedAt) {
      lastVaultUpdatedAtRef.current = vault.updatedAt;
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

    const active = Boolean(vault.camouflageActive && vault.camouflageHtml);
    setIsCamouflageActive(active);
    localStorage.setItem('mchat_camouflage_active', active ? 'true' : 'false');

    if (allowLock && active) {
      setIsLocked(true);
    }
  }, []);

  const syncVaultToDb = useCallback(
    (overrides: Partial<MchatAccountVault>) => {
      if (!myEmail || !isDbConfigured) return;
      const updatedAt = new Date().toISOString();
      lastVaultUpdatedAtRef.current = updatedAt;
      const nextVault: MchatAccountVault = {
        geminiApiKey: overrides.geminiApiKey ?? currentUser?.gemini_api_key ?? '',
        uiMode: overrides.uiMode ?? uiMode,
        revealRule: overrides.revealRule ?? revealRule,
        controlsHideRule: overrides.controlsHideRule ?? controlsHideRule,
        camouflagePrompt: overrides.camouflagePrompt ?? camouflagePrompt,
        camouflageHtml: overrides.camouflageHtml ?? savedCamouflageHtml,
        camouflageActive: overrides.camouflageActive ?? isCamouflageActive,
        updatedAt,
      };
      persistAccountVault(myEmail, nextVault).catch((err) => {
        console.warn('Account vault sync warning:', err);
      });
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
      if (
        remoteVault &&
        remoteVault.updatedAt &&
        remoteVault.updatedAt !== lastVaultUpdatedAtRef.current
      ) {
        applyVault(remoteVault, false);
      }
      mergeMessages(rows);
    }
  }, [myEmail, mergeMessages, applyVault]);

  // Permanent history sync: immediate fetch + every 2 seconds + Realtime INSERT subscription
  useEffect(() => {
    if (!myEmail || !isDbConfigured) return;

    fetchAllMyMessages();

    const intervalId = window.setInterval(() => {
      fetchAllMyMessages();
    }, 2000);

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
      supabase.removeChannel(channel);
    };
  }, [myEmail, fetchAllMyMessages]);

  const contacts: MchatContact[] = useMemo(() => {
    if (!myEmail) return [];
    const map = new Map<string, MchatContact>();

    for (const email of manualContacts) {
      const clean = email.trim().toLowerCase();
      if (clean && clean !== myEmail) {
        map.set(clean, {
          email: clean,
          lastCoverMessage: '',
          lastTimestamp: '',
          lastCreatedAtMs: 0,
        });
      }
    }

    for (const msg of messages) {
      if (isVaultMessage(msg)) continue;
      const s = String(msg.sender_email || '').trim().toLowerCase();
      const r = String(msg.recipient_email || '').trim().toLowerCase();
      const partner = s === myEmail ? r : r === myEmail ? s : '';
      if (!partner || partner === myEmail) continue;

      const ms = msg.created_at ? new Date(msg.created_at).getTime() : 0;
      const timeLabel = msg.created_at
        ? new Date(msg.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '';

      const existing = map.get(partner);
      if (!existing || ms >= existing.lastCreatedAtMs) {
        map.set(partner, {
          email: partner,
          lastCoverMessage: msg.cover_message || '',
          lastTimestamp: timeLabel,
          lastCreatedAtMs: ms,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.lastCreatedAtMs - a.lastCreatedAtMs
    );
  }, [myEmail, messages, manualContacts]);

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
    return messages.filter((msg) => {
      if (isVaultMessage(msg)) return false;
      const s = String(msg.sender_email || '').trim().toLowerCase();
      const r = String(msg.recipient_email || '').trim().toLowerCase();
      return (s === myEmail && r === partner) || (s === partner && r === myEmail);
    });
  }, [myEmail, activeChatEmail, messages]);

  const handleAuthSuccess = (
    user: MchatUser,
    vault?: MchatAccountVault | null,
    options?: { lockImmediately?: boolean }
  ) => {
    userPressedBackRef.current = false;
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
    }
    setErrorToast(
      isDbConfigured
        ? null
        : 'Missing Vite environment keys: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  };

  const handleLogout = useCallback(() => {
    userPressedBackRef.current = false;
    lastVaultUpdatedAtRef.current = '';
    localStorage.removeItem('mchat_user');
    localStorage.removeItem('mchat_reveal_rule');
    localStorage.removeItem('mchat_controls_hide_rule');
    localStorage.removeItem('mchat_camouflage_active');
    localStorage.removeItem('mchat_custom_camouflage_html');
    localStorage.removeItem('mchat_camouflage_prompt');
    localStorage.removeItem('mchat_drift_branches');
    setCurrentUser(null);
    setMessages([]);
    setManualContacts([]);
    setActiveChatEmail(null);
    setRevealRule(DEFAULT_REVEAL_RULE);
    setControlsHideRule(DEFAULT_CONTROLS_HIDE_RULE);
    setAreControlsRevealed(true);
    setCamouflagePrompt('');
    setSavedCamouflageHtml('');
    setIsCamouflageActive(false);
    setIsLocked(false);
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

  const handleStartNewChat = (email: string) => {
    const clean = email.trim().toLowerCase();
    if (!clean.endsWith('@gmail.com')) return;
    userPressedBackRef.current = false;
    setManualContacts((prev) => (prev.includes(clean) ? prev : [clean, ...prev]));
    setActiveChatEmail(clean);
  };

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
          activeChatEmail={activeChatEmail}
          messages={activeMessages}
          revealRule={revealRule}
          isCamouflageActive={isCamouflageActive}
          showSecurityControls={showSecurityControls}
          errorToast={errorToast}
          onDismissError={() => setErrorToast(null)}
          onSelectContact={handleSelectContact}
          onStartNewChat={handleStartNewChat}
          onMessageAppended={(msg) => mergeMessages([msg])}
          onSupabaseError={(msg) => setErrorToast(msg)}
          onOpenRevealRule={() => setIsRevealRuleModalOpen(true)}
          onOpenCamouflage={() => setIsCamouflageModalOpen(true)}
          onLockScreen={handleLockScreen}
          onOpenQr={() => setIsQrModalOpen(true)}
          onSwitchToNormal={() => handleModeChange('normal')}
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
            showSecurityControls={showSecurityControls}
            onOpenCamouflage={() => setIsCamouflageModalOpen(true)}
            onLockScreen={handleLockScreen}
            onSwitchToDrift={() => handleModeChange('drift')}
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
              onSelectContact={handleSelectContact}
              onStartNewChat={handleStartNewChat}
              hideOnMobile={Boolean(activeChatEmail)}
            />

            <ChatWindow
              currentUser={currentUser}
              activeChatEmail={activeChatEmail}
              messages={activeMessages}
              revealRule={revealRule}
              showSecurityControls={showSecurityControls}
              onSecretKeywordInput={handleSecretKeywordInput}
              onOpenRevealRule={() => setIsRevealRuleModalOpen(true)}
              onBackToContacts={handleBackToContacts}
              onMessageAppended={(msg) => mergeMessages([msg])}
              onSupabaseError={(msg) => setErrorToast(msg)}
            />
          </div>
        </>
      )}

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
