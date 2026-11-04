import React, { useState, useEffect, useCallback } from 'react';
import { 
  AuthRoutingProfile, 
  UserProfile, 
  ChatThread, 
  SecretMessage, 
  PersonaConfig, 
  ProtocolSettings 
} from './types';
import { 
  DEFAULT_PERSONA, 
  DEFAULT_SETTINGS, 
  INITIAL_CHAT_THREADS, 
  INITIAL_SECRET_MESSAGES 
} from './data/mockData';
import { LockScreen } from './components/LockScreen';
import { Dashboard } from './components/Dashboard';
import { ChatRoom } from './components/ChatRoom';
import { PersonaConfigModal } from './components/PersonaConfigModal';
import { NetworkInspectorModal } from './components/NetworkInspectorModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { supabase, SupabaseMessagePayload } from './services/supabaseClient';
import { enclaveMemoryManager } from './utils/enclaveMemoryManager';
import { isValidGmail } from './utils/validation';

const DEFAULT_USER_PROFILE: UserProfile = {
  id: 'sub-operator',
  displayName: 'Operator Alpha',
  username: 'operator',
  email: 'operator@gmail.com',
  password: 'secure0429',
  createdAt: new Date().toISOString(),
};

export default function App() {
  // -------------------------------------------------------------
  // 1. STREAMLINED AUTHENTICATION STATE
  // -------------------------------------------------------------
  const [authProfile, setAuthProfile] = useState<AuthRoutingProfile>('locked');
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const stored = localStorage.getItem('mchat_user_profile');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed.email === 'string' && isValidGmail(parsed.email)) {
          return {
            ...parsed,
            displayName: parsed.displayName || parsed.display_name || parsed.username || 'Operator',
          };
        }
      }
    } catch {}
    return DEFAULT_USER_PROFILE;
  });

  // -------------------------------------------------------------
  // 2. ENCRYPTED CHAT CHAMBER & THREADS DATA
  // -------------------------------------------------------------
  const [threads, setThreads] = useState<ChatThread[]>(INITIAL_CHAT_THREADS);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [secretMessages, setSecretMessages] = useState<SecretMessage[]>(INITIAL_SECRET_MESSAGES);

  // Settings & Persona State
  const [persona, setPersona] = useState<PersonaConfig>(DEFAULT_PERSONA);
  const [settings, setSettings] = useState<ProtocolSettings>(DEFAULT_SETTINGS);

  // Volatile Memory Scrub tracking
  const [lastPurgeInfo, setLastPurgeInfo] = useState<{ timestamp: number | null; purgedBytes: number }>(
    enclaveMemoryManager.getLastPurgeInfo()
  );

  // Modals
  const [isPersonaModalOpen, setIsPersonaModalOpen] = useState(false);
  const [isNetworkModalOpen, setIsNetworkModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);

  // -------------------------------------------------------------
  // 3. FLAWLESS HISTORICAL MESSAGE RETRIEVAL ON ENTRY
  // The exact second a user logs back into their profile session (even after 9+ hours),
  // execute an asynchronous SELECT query targeting live 'messages' table:
  // Reconstructs all past messages and threads dynamically from Supabase database.
  // -------------------------------------------------------------
  const loadUserHistory = useCallback(async (targetEmail?: string) => {
    const email = (targetEmail || userProfile?.email || 'operator@gmail.com').trim().toLowerCase();
    if (!isValidGmail(email)) return;

    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`sender_email.eq.${email},recipient_email.eq.${email}`)
        .order('created_at', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const mappedMessages: SecretMessage[] = data.map((row: any) => {
          const s = String(row.sender_email || row.sender_name || row.sender || '').trim().toLowerCase();
          const r = String(row.recipient_email || row.recipient_id || row.receiver || '').trim().toLowerCase();
          const isUser = s === email;
          const coverText = row.cover_message !== undefined ? row.cover_message : (row.coverText || row.text || '');
          const secretPayload = row.secret_payload !== undefined ? row.secret_payload : (row.truePayload || '');
          const timestamp = row.timestamp || (row.created_at ? new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

          return {
            id: String(row.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
            chatId: row.chat_id || 'direct',
            sender: isUser ? 'user' : 'contact',
            senderIdentifier: s,
            sender_email: s,
            receiver: r,
            recipient_email: r,
            cover_message: coverText,
            secret_payload: secretPayload,
            coverText: coverText,
            truePayload: secretPayload,
            timestamp: timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            status: 'delivered',
            urgencyLevel: secretPayload.length > 50 ? 'high' : 'medium',
            isMasked: true,
          };
        });

        // Set messages directly in state
        setSecretMessages(prev => {
          const idMap = new Map<string, SecretMessage>();
          prev.forEach(m => { if (m.id) idMap.set(String(m.id), m); });
          mappedMessages.forEach(m => { if (m.id) idMap.set(String(m.id), m); });
          return Array.from(idMap.values());
        });

        // Reconstruct threads dynamically from historical database records so rows never vanish
        setThreads(prevThreads => {
          const threadMap = new Map<string, ChatThread>();
          prevThreads.forEach(t => {
            const key = (t.recipient_email || t.recipientIdentifier || '').toLowerCase();
            if (key) threadMap.set(key, t);
          });

          mappedMessages.forEach(msg => {
            const partnerEmail = msg.sender_email === email ? msg.recipient_email : msg.sender_email;
            if (!partnerEmail || !isValidGmail(partnerEmail)) return;
            const cleanPartner = partnerEmail.toLowerCase();
            const partnerDisplayName = cleanPartner.split('@')[0];

            const existing = threadMap.get(cleanPartner);
            if (existing) {
              threadMap.set(cleanPartner, {
                ...existing,
                lastMessage: msg.cover_message || msg.coverText,
                lastTimestamp: msg.timestamp,
              });
            } else {
              threadMap.set(cleanPartner, {
                id: `chat-${cleanPartner.replace(/[^a-zA-Z0-9]/g, '_')}`,
                contactName: partnerDisplayName,
                masked_name: partnerDisplayName,
                recipient_email: cleanPartner,
                recipientIdentifier: cleanPartner,
                sender_email: email,
                senderIdentifier: email,
                roleOrBio: 'Encrypted Real-Time Partner',
                avatarSeed: cleanPartner,
                lastMessage: msg.cover_message || msg.coverText,
                lastTimestamp: msg.timestamp,
                unreadCount: 0,
                isSteganoTarget: true,
                category: 'direct',
                decoyMessages: [],
                persona: {
                  ...DEFAULT_PERSONA,
                  displayName: partnerDisplayName,
                },
              });
            }
          });

          return Array.from(threadMap.values());
        });
      }
    } catch (err) {
      console.warn('[Historical Messages Loader] Notice:', err);
    }
  }, [userProfile?.email]);

  // Load history whenever the user unlocks or enters secure session
  useEffect(() => {
    if (authProfile === 'secure') {
      loadUserHistory();
    }
  }, [authProfile, loadUserHistory]);

  // -------------------------------------------------------------
  // 4. GLOBAL REAL-TIME EMAIL BROADCAST LISTENERS
  // Global real-time subscription channel using native Supabase Realtime '.channel()' framework.
  // Monitors entire messages table globally for any incoming 'INSERT' events matching recipient_email.
  // Appends to view dynamically without page refreshes.
  // -------------------------------------------------------------
  useEffect(() => {
    if (authProfile !== 'secure') return;

    const currentUserEmail = (userProfile?.email && isValidGmail(userProfile.email) 
      ? userProfile.email 
      : 'operator@gmail.com'
    ).trim().toLowerCase();

    const handleIncomingMessageRow = (newRow: SupabaseMessagePayload) => {
      if (!newRow) return;

      const senderEmail = String(newRow.sender_email || newRow.sender_name || newRow.sender || '').trim().toLowerCase();
      const recipientEmail = String(newRow.recipient_email || newRow.recipient_id || newRow.receiver || '').trim().toLowerCase();
      const senderName = String(newRow.sender_name || newRow.sender || senderEmail.split('@')[0] || 'Peer');

      // Mandate Gmail-Only: Verify incoming and sender emails end in @gmail.com
      if (!isValidGmail(recipientEmail) || !isValidGmail(senderEmail)) {
        return;
      }

      const isIncomingForMe = recipientEmail === currentUserEmail;
      const isOutboundFromMe = senderEmail === currentUserEmail;

      if (isIncomingForMe || isOutboundFromMe) {
        const partnerEmail = isIncomingForMe ? senderEmail : recipientEmail;
        const partnerDisplayName = partnerEmail.split('@')[0];

        const coverText = newRow.cover_message !== undefined ? newRow.cover_message : (newRow.coverText || newRow.text || '');
        const secretPayload = newRow.secret_payload !== undefined ? newRow.secret_payload : (newRow.truePayload || '');
        const timestamp = newRow.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const messageId = String(newRow.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`);

        // Dynamic Channel Instantiation: Ensure thread exists or auto-instantiate for new/unknown contacts
        setThreads((prevThreads) => {
          const existingIdx = prevThreads.findIndex(t => 
            (t.recipient_email && t.recipient_email.toLowerCase() === partnerEmail) ||
            (t.recipientIdentifier && t.recipientIdentifier.toLowerCase() === partnerEmail) ||
            (t.contactName.toLowerCase() === partnerDisplayName.toLowerCase())
          );

          if (existingIdx >= 0) {
            const updated = [...prevThreads];
            updated[existingIdx] = {
              ...updated[existingIdx],
              lastMessage: coverText,
              lastTimestamp: timestamp,
              unreadCount: isIncomingForMe ? updated[existingIdx].unreadCount + 1 : updated[existingIdx].unreadCount,
            };
            return updated;
          } else {
            // Auto-create thread container dynamically on the screen
            const newThread: ChatThread = {
              id: `chat-${partnerEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
              contactName: partnerDisplayName || 'Partner',
              masked_name: partnerDisplayName || 'Partner',
              recipient_email: partnerEmail,
              recipientIdentifier: partnerEmail,
              sender_email: currentUserEmail,
              senderIdentifier: currentUserEmail,
              roleOrBio: 'Encrypted Real-Time Partner',
              avatarSeed: partnerEmail,
              lastMessage: coverText,
              lastTimestamp: timestamp,
              unreadCount: isIncomingForMe ? 1 : 0,
              isSteganoTarget: true,
              category: 'direct',
              decoyMessages: [],
              persona: {
                ...DEFAULT_PERSONA,
                displayName: partnerDisplayName,
              },
            };
            return [newThread, ...prevThreads];
          }
        });

        // Append message to secretMessages stream for instant bubble render
        setSecretMessages((prevMsgs) => {
          if (prevMsgs.some(m => String(m.id) === messageId)) {
            return prevMsgs;
          }

          const newMsg: SecretMessage = {
            id: messageId,
            chatId: newRow.chat_id || `chat-${partnerEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
            sender: isOutboundFromMe ? 'user' : 'contact',
            sender_email: senderEmail,
            recipient_email: recipientEmail,
            senderIdentifier: senderEmail,
            receiver: recipientEmail,
            cover_message: coverText,
            secret_payload: secretPayload,
            coverText: coverText,
            truePayload: secretPayload,
            timestamp: timestamp,
            status: 'delivered',
            urgencyLevel: secretPayload.length > 50 ? 'high' : 'medium',
            isMasked: true,
          };

          return [...prevMsgs, newMsg];
        });
      }
    };

    // Global real-time subscription channel using native Supabase Realtime '.channel()' framework
    const globalChannel = supabase
      .channel('global_messages_feed')
      .on(
        'postgres_changes',
        { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'messages', 
          filter: `recipient_email=eq.${currentUserEmail}` 
        },
        (payload: any) => {
          handleIncomingMessageRow(payload?.new as SupabaseMessagePayload);
        }
      )
      .on(
        'postgres_changes',
        { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'messages', 
          filter: `sender_email=eq.${currentUserEmail}` 
        },
        (payload: any) => {
          handleIncomingMessageRow(payload?.new as SupabaseMessagePayload);
        }
      )
      .subscribe();

    return () => {
      globalChannel.unsubscribe();
    };
  }, [authProfile, userProfile?.email]);

  // -------------------------------------------------------------
  // 5. AUTHENTICATION & SESSION HANDLERS
  // -------------------------------------------------------------
  const handleAuthenticate = () => {
    setAuthProfile('secure');
    loadUserHistory();
  };

  const handleUpdateUserProfile = (updatedUser: UserProfile) => {
    setUserProfile(updatedUser);
    try {
      localStorage.setItem('mchat_user_profile', JSON.stringify(updatedUser));
    } catch {}
  };

  const handleLockApp = useCallback(() => {
    // Purge volatile RAM of sensitive payloads without corrupting persistent database logs
    const purgeResult = enclaveMemoryManager.purgeEnclaveRam([...secretMessages]);
    setLastPurgeInfo({
      timestamp: Date.now(),
      purgedBytes: purgeResult.purgedBytes,
    });

    setSecretMessages([]);
    setSelectedChatId(null);
    setAuthProfile('locked');
  }, [secretMessages]);

  // -------------------------------------------------------------
  // 6. DIRECT CONVERSATION INITIALIZATION BY VALIDATED GMAIL
  // -------------------------------------------------------------
  const handleAddContact = (contact: {
    recipientIdentifier: string;
    name: string;
    behavioralInstructions: string;
    sampleStyle: string;
  }) => {
    const cleanEmail = contact.recipientIdentifier.trim().toLowerCase();
    if (!isValidGmail(cleanEmail)) {
      console.warn('Blocked adding non-gmail contact:', cleanEmail);
      return;
    }

    const cleanName = contact.name.trim() || cleanEmail.split('@')[0];

    // Check if thread already exists
    const existing = threads.find(t => 
      (t.recipient_email && t.recipient_email.toLowerCase() === cleanEmail) ||
      (t.recipientIdentifier && t.recipientIdentifier.toLowerCase() === cleanEmail)
    );

    if (existing) {
      setSelectedChatId(existing.id);
      return;
    }

    const currentUserEmail = userProfile?.email || 'operator@gmail.com';

    const newThread: ChatThread = {
      id: `chat-${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
      contactName: cleanName,
      masked_name: cleanName,
      recipient_email: cleanEmail,
      recipientIdentifier: cleanEmail,
      sender_email: currentUserEmail,
      senderIdentifier: currentUserEmail,
      roleOrBio: contact.behavioralInstructions || 'Encrypted Real-Time Partner',
      avatarSeed: cleanEmail,
      lastMessage: 'Secure channel initialized',
      lastTimestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      unreadCount: 0,
      isSteganoTarget: true,
      category: 'direct',
      decoyMessages: [],
      persona: {
        ...DEFAULT_PERSONA,
        displayName: cleanName,
        relationship: contact.behavioralInstructions || DEFAULT_PERSONA.relationship,
        writingStyle: contact.sampleStyle || DEFAULT_PERSONA.writingStyle,
      },
    };

    setThreads(prev => [newThread, ...prev]);
    setSelectedChatId(newThread.id);
  };

  const handleSendSecretMessage = (newMsg: SecretMessage) => {
    setSecretMessages(prev => {
      if (prev.some(m => String(m.id) === String(newMsg.id))) return prev;
      return [...prev, newMsg];
    });

    // Update active thread lastMessage snippet
    if (selectedChatId) {
      setThreads(prev => prev.map(t => {
        if (t.id === selectedChatId) {
          return {
            ...t,
            lastMessage: newMsg.cover_message || newMsg.coverText,
            lastTimestamp: newMsg.timestamp,
          };
        }
        return t;
      }));
    }
  };

  const handleLoadHistoricalMessages = useCallback((loadedMsgs: SecretMessage[]) => {
    if (!loadedMsgs || loadedMsgs.length === 0) return;
    setSecretMessages(prev => {
      const idMap = new Map<string, SecretMessage>();
      prev.forEach(m => { if (m.id) idMap.set(String(m.id), m); });
      loadedMsgs.forEach(m => { if (m.id) idMap.set(String(m.id), m); });
      return Array.from(idMap.values());
    });
  }, []);

  const activeThread = threads.find(t => t.id === selectedChatId) || null;
  const activeThreadMessages = activeThread 
    ? secretMessages.filter(m => {
        if (m.chatId && m.chatId === activeThread.id) return true;
        const partner = (activeThread.recipient_email || activeThread.recipientIdentifier || '').toLowerCase();
        const s = (m.sender_email || m.senderIdentifier || '').toLowerCase();
        const r = (m.recipient_email || m.receiver || '').toLowerCase();
        return (partner && (s === partner || r === partner));
      })
    : [];

  // -------------------------------------------------------------
  // 7. RENDER VIEWPORT: SINGLE HIGH-SECURITY WORKFLOW
  // -------------------------------------------------------------

  // View 1: Initial Lockscreen / Gateway Overlay
  if (authProfile === 'locked') {
    return (
      <LockScreen
        onAuthenticate={handleAuthenticate}
        userProfile={userProfile}
        onUpdateUserProfile={handleUpdateUserProfile}
        lastPurgeInfo={lastPurgeInfo}
      />
    );
  }

  // View 2: Streamlined Direct Secure Chat Window
  return (
    <div className="h-screen w-screen bg-[#07090e] text-slate-100 flex flex-col overflow-hidden font-sans select-none">
      {activeThread ? (
        <ChatRoom
          thread={activeThread}
          persona={persona}
          settings={settings}
          secretMessages={activeThreadMessages}
          onBackToDashboard={() => setSelectedChatId(null)}
          onSendSecretMessage={handleSendSecretMessage}
          onLoadHistoricalMessages={handleLoadHistoricalMessages}
          onOpenPersonaConfig={() => setIsPersonaModalOpen(true)}
          onOpenNetworkInspector={() => setIsNetworkModalOpen(true)}
          onOpenApiKeyGuide={() => setIsApiKeyModalOpen(true)}
        />
      ) : (
        <Dashboard
          threads={threads}
          selectedChatId={selectedChatId}
          onSelectChat={(thread) => setSelectedChatId(thread.id)}
          onAddContact={handleAddContact}
          onOpenPersonaConfig={() => setIsPersonaModalOpen(true)}
          onOpenNetworkInspector={() => setIsNetworkModalOpen(true)}
          onOpenApiKeyGuide={() => setIsApiKeyModalOpen(true)}
          onLockApp={handleLockApp}
          persona={persona}
          geminiConfigured={true}
          userProfile={userProfile}
        />
      )}

      {/* Global Modals */}
      <PersonaConfigModal
        isOpen={isPersonaModalOpen}
        onClose={() => setIsPersonaModalOpen(false)}
        persona={persona}
        onSavePersona={setPersona}
        settings={settings}
        onSaveSettings={setSettings}
      />

      <NetworkInspectorModal
        isOpen={isNetworkModalOpen}
        onClose={() => setIsNetworkModalOpen(false)}
        persona={persona}
        messages={secretMessages}
      />

      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        geminiConfigured={true}
        model="gemini-3.8-flash"
      />
    </div>
  );
}
