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
  // 1. STREAMLINED AUTHENTICATION STATE (Single Workflow: Locked -> Secure)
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
  // 3. UNIVERSAL SUPABASE REALTIME SUBSCRIPTION FILTER LISTENER
  // Deploy active global Supabase Realtime subscription filter on the channel
  // listener to catch INSERT actions instantly where the row's recipient_email matches
  // the active user session email, rendering new chat bubbles cross-device instantly.
  // -------------------------------------------------------------
  useEffect(() => {
    const currentUserEmail = (userProfile?.email && isValidGmail(userProfile.email) 
      ? userProfile.email 
      : 'operator@gmail.com'
    ).trim().toLowerCase();

    const sanitizedEmail = currentUserEmail.replace(/[^a-zA-Z0-9]/g, '_');

    const handleIncomingMessageRow = (newRow: SupabaseMessagePayload) => {
      if (!newRow) return;

      const senderEmail = String(newRow.sender_email || newRow.sender_name || newRow.sender || '').trim().toLowerCase();
      const recipientEmail = String(newRow.recipient_email || newRow.recipient_id || newRow.receiver || '').trim().toLowerCase();
      const senderName = String(newRow.sender_name || newRow.sender || senderEmail || 'Peer');

      // Mandate Gmail-Only: Verify incoming and sender emails end in @gmail.com
      if (!isValidGmail(recipientEmail) || !isValidGmail(senderEmail)) {
        return;
      }

      const isIncomingForMe = recipientEmail === currentUserEmail;
      const isOutboundFromMe = senderEmail === currentUserEmail;

      if (isIncomingForMe || isOutboundFromMe) {
        const partnerEmail = isIncomingForMe ? senderEmail : recipientEmail;
        const partnerDisplayName = isIncomingForMe
          ? (senderName && !senderName.includes('@') ? senderName : partnerEmail.split('@')[0])
          : partnerEmail.split('@')[0];

        const coverText = newRow.cover_message !== undefined ? newRow.cover_message : (newRow.coverText || newRow.text || '');
        const secretPayload = newRow.secret_payload !== undefined ? newRow.secret_payload : (newRow.truePayload || '');
        const timestamp = newRow.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const messageId = newRow.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

        // Dynamic Channel Instantiation: Ensure thread exists or auto-instantiate for new contacts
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
              id: `chat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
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
          if (prevMsgs.some(m => m.id === messageId)) {
            return prevMsgs;
          }

          const newMsg: SecretMessage = {
            id: messageId,
            chatId: newRow.chat_id || (threads.find(t => t.recipient_email?.toLowerCase() === partnerEmail)?.id || 'direct'),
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

    // Active global Supabase Realtime subscription filter on the channel listener to catch INSERT actions instantly
    const channel = supabase
      .channel(`realtime_${sanitizedEmail}`)
      .on(
        'postgres_changes',
        { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'messages', 
          filter: `recipient_email=eq.${currentUserEmail}` 
        },
        (payload) => {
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
        (payload) => {
          handleIncomingMessageRow(payload?.new as SupabaseMessagePayload);
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [userProfile, threads]);

  // -------------------------------------------------------------
  // 4. AUTHENTICATION HANDLERS
  // -------------------------------------------------------------
  const handleAuthenticate = () => {
    setAuthProfile('secure');
  };

  const handleUpdateUserProfile = (updatedUser: UserProfile) => {
    setUserProfile(updatedUser);
    try {
      localStorage.setItem('mchat_user_profile', JSON.stringify(updatedUser));
    } catch {}
  };

  const handleLockApp = useCallback(() => {
    // Purge volatile RAM of sensitive payloads
    const purgeResult = enclaveMemoryManager.purgeEnclaveRam(secretMessages);
    setLastPurgeInfo({
      timestamp: Date.now(),
      purgedBytes: purgeResult.purgedBytes,
    });

    setSelectedChatId(null);
    setAuthProfile('locked');
  }, [secretMessages]);

  // -------------------------------------------------------------
  // 5. DIRECT CONVERSATION INITIALIZATION BY VALIDATED GMAIL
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
      id: `chat-${Date.now()}`,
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
    setSecretMessages(prev => [...prev, newMsg]);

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

  const activeThread = threads.find(t => t.id === selectedChatId) || null;
  const activeThreadMessages = activeThread 
    ? secretMessages.filter(m => m.chatId === activeThread.id || m.recipient_email === activeThread.recipient_email)
    : [];

  // -------------------------------------------------------------
  // 6. RENDER VIEWPORT: SINGLE HIGH-SECURITY WORKFLOW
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
