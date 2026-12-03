import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

  const me = currentUser ? currentUser.email.trim().toLowerCase() : '';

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

  const fetchAllMessages = useCallback(async () => {
    if (!me || !isDbConfigured) return;

    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_email.ilike.${me},recipient_email.ilike.${me}`)
      .order('created_at', { ascending: true });

    if (error) {
      setErrorToast(`Supabase error (Fetch Messages): ${error.message}`);
      return;
    }

    if (Array.isArray(data)) {
      mergeMessages(data as MchatMessage[]);
    }
  }, [me, mergeMessages]);

  // Permanent history sync: immediate fetch + 2.5s interval + Supabase Realtime subscription
  useEffect(() => {
    if (!me || !isDbConfigured) return;

    fetchAllMessages();

    const intervalId = window.setInterval(() => {
      fetchAllMessages();
    }, 2500);

    const channel = supabase
      .channel('mchat-messages-live')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const row = payload?.new as MchatMessage | undefined;
          if (!row) return;
          const s = String(row.sender_email || '').trim().toLowerCase();
          const r = String(row.recipient_email || '').trim().toLowerCase();
          if (s === me || r === me) {
            mergeMessages([row]);
          }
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
  }, [me, fetchAllMessages, mergeMessages]);

  const contacts: MchatContact[] = useMemo(() => {
    if (!me) return [];
    const map = new Map<string, MchatContact>();

    for (const email of manualContacts) {
      const clean = email.trim().toLowerCase();
      if (clean && clean !== me) {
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
      const partner = s === me ? r : r === me ? s : '';
      if (!partner || !partner.endsWith('@gmail.com')) continue;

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
  }, [me, messages, manualContacts]);

  const activeMessages = useMemo(() => {
    if (!me || !activeChatEmail) return [];
    const partner = activeChatEmail.trim().toLowerCase();
    return messages.filter((msg) => {
      const s = String(msg.sender_email || '').trim().toLowerCase();
      const r = String(msg.recipient_email || '').trim().toLowerCase();
      return (s === me && r === partner) || (s === partner && r === me);
    });
  }, [me, activeChatEmail, messages]);

  const handleAuthSuccess = (user: MchatUser) => {
    setCurrentUser(user);
    setErrorToast(
      isDbConfigured
        ? null
        : 'Missing Vite environment keys: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  };

  const handleLogout = () => {
    localStorage.removeItem('mchat_user');
    setCurrentUser(null);
    setMessages([]);
    setManualContacts([]);
    setActiveChatEmail(null);
  };

  const handleStartNewChat = (email: string) => {
    const clean = email.trim().toLowerCase();
    if (!clean.endsWith('@gmail.com')) return;
    setManualContacts((prev) => (prev.includes(clean) ? prev : [clean, ...prev]));
    setActiveChatEmail(clean);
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
            onSelectContact={(email) => setActiveChatEmail(email)}
            onStartNewChat={handleStartNewChat}
            hideOnMobile={Boolean(activeChatEmail)}
          />

          <ChatWindow
            currentUser={currentUser}
            activeChatEmail={activeChatEmail}
            messages={activeMessages}
            onBackToContacts={() => setActiveChatEmail(null)}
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
