import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { ChatWindow } from './components/ChatWindow';
import { ContactsSidebar } from './components/ContactsSidebar';
import { Header } from './components/Header';
import { QrShareModal } from './components/QrShareModal';
import { isDbConfigured, supabase } from './supabaseClient.js';
import { MchatContact, MchatMessage, MchatUser } from './types';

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

export default function App() {
  const [currentUser, setCurrentUser] = useState<MchatUser | null>(() => readStoredMchatUser());
  const [messages, setMessages] = useState<MchatMessage[]>([]);
  const [manualContacts, setManualContacts] = useState<string[]>([]);
  const [activeChatEmail, setActiveChatEmail] = useState<string | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(() =>
    isDbConfigured
      ? null
      : 'Missing Vite environment keys: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
  );

  const userPressedBackRef = useRef(false);
  const myEmail = currentUser ? currentUser.email.trim().toLowerCase() : '';

  const mergeMessages = useCallback((incoming: MchatMessage[]) => {
    setMessages((prev) => {
      const byId = new Map<string, MchatMessage>();
      for (const item of prev) {
        byId.set(String(item.id), item);
      }
      for (const item of incoming) {
        byId.set(String(item.id), item);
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
      mergeMessages(data as MchatMessage[]);
    }
  }, [myEmail, mergeMessages]);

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
          setErrorToast(`Supabase Realtime error: ${err.message}`);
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
      const s = String(msg.sender_email || '').trim().toLowerCase();
      const r = String(msg.recipient_email || '').trim().toLowerCase();
      return (s === myEmail && r === partner) || (s === partner && r === myEmail);
    });
  }, [myEmail, activeChatEmail, messages]);

  const handleAuthSuccess = (user: MchatUser) => {
    userPressedBackRef.current = false;
    setCurrentUser(user);
    setErrorToast(
      isDbConfigured
        ? null
        : 'Missing Vite environment keys: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  };

  const handleLogout = () => {
    userPressedBackRef.current = false;
    localStorage.removeItem('mchat_user');
    setCurrentUser(null);
    setMessages([]);
    setManualContacts([]);
    setActiveChatEmail(null);
  };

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

  return (
    <div className="h-[100dvh] w-screen bg-[#0b0d13] text-slate-100 flex flex-col overflow-hidden">
      <Header
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenQr={() => setIsQrModalOpen(true)}
        errorToast={errorToast}
        onDismissError={() => setErrorToast(null)}
      />

      {!currentUser ? (
        <AuthScreen
          onAuthSuccess={handleAuthSuccess}
          onSupabaseError={(msg) => setErrorToast(msg)}
        />
      ) : (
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
            onBackToContacts={handleBackToContacts}
            onMessageAppended={(msg) => mergeMessages([msg])}
            onSupabaseError={(msg) => setErrorToast(msg)}
          />
        </div>
      )}

      <QrShareModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
      />
    </div>
  );
}
