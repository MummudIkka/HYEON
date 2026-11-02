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
import { DecoyChatView } from './components/DecoyChatView';
import { StandardMessagingView } from './components/StandardMessagingView';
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
  username: 'operator',
  email: 'operator@gmail.com',
  securePassword: 'secure0429',
  normalPassword: 'standard1234',
  duressPassword: 'decoy9999',
  includeDecoyPartition: true,
  includeStandardPartition: true,
  hasCompletedOnboarding: true,
  createdAt: new Date().toISOString(),
};

export default function App() {
  // -------------------------------------------------------------
  // 1. TRIPLE-LAYER AUTHENTICATION GATEWAY STATE
  // -------------------------------------------------------------
  const [authProfile, setAuthProfile] = useState<AuthRoutingProfile>('locked');
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const stored = localStorage.getItem('mchat_user_profile');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed.email === 'string' && isValidGmail(parsed.email)) {
          return parsed;
        }
      }
    } catch {}
    return DEFAULT_USER_PROFILE;
  });

  // -------------------------------------------------------------
  // 2. CHAT CHAMBER & THREADS DATA (Initially Empty)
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

  // Blocked users
  const [blockedUsers, setBlockedUsers] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('mchat_blocked_users') || '[]');
    } catch {
      return [];
    }
  });

  // Modals
  const [isPersonaModalOpen, setIsPersonaModalOpen] = useState(false);
  const [isNetworkModalOpen, setIsNetworkModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);

  // -------------------------------------------------------------
  // 3. UNIVERSAL SUPABASE REAL-TIME BROADCAST LISTENER
  // Global channel listener on 'messages' table to catch incoming INSERT
  // events for unknown users & new contacts in real time without refresh
  // -------------------------------------------------------------
  useEffect(() => {
    const currentEmail = (userProfile?.email && isValidGmail(userProfile.email) ? userProfile.email : 'operator@gmail.com').trim().toLowerCase();
    const sanitizedEmail = currentEmail.replace(/[^a-zA-Z0-9]/g, '_');

    // Universal Recipient-Targeted Real-Time Subscription
    // Dynamically listens across the 'messages' table for any incoming INSERT events where
    // recipient_email matches the active session email.
    const handleIncomingMessageRow = (newRow: SupabaseMessagePayload) => {
      if (!newRow) return;

      const senderEmail = String(newRow.sender_email || newRow.sender_name || newRow.sender || '').trim().toLowerCase();
      const recipientEmail = String(newRow.recipient_email || newRow.recipient_id || newRow.receiver || '').trim().toLowerCase();
      const senderName = String(newRow.sender_name || newRow.sender || senderEmail || 'Anonymous');

      // Mandate Gmail-Only Registration and Targeting:
      // Verify incoming message targets and senders are valid Gmail addresses
      if (!isValidGmail(recipientEmail) || !isValidGmail(senderEmail)) {
        return;
      }

      // Check if sender is blocked
      if (blockedUsers.some(b => b.toLowerCase() === senderEmail || b.toLowerCase() === senderName.toLowerCase())) {
        return;
      }

      const isIncomingForMe = recipientEmail === currentEmail;
      const isOutboundFromMe = senderEmail === currentEmail;

      // Process messages directed to or sent by this account
      if (isIncomingForMe || isOutboundFromMe) {
        const partnerEmail = isIncomingForMe ? senderEmail : recipientEmail;
        const partnerDisplayName = isIncomingForMe
          ? (senderName && !senderName.includes('@') ? senderName : (partnerEmail.includes('@') ? partnerEmail.split('@')[0] : partnerEmail))
          : (partnerEmail.includes('@') ? partnerEmail.split('@')[0] : partnerEmail);

        const coverText = newRow.cover_message !== undefined ? newRow.cover_message : (newRow.coverText || newRow.text || '');
        const secretPayload = newRow.secret_payload !== undefined ? newRow.secret_payload : (newRow.truePayload || '');
        const timestamp = newRow.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const messageId = newRow.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

        // 1. Dynamic Channel Instantiation: Ensure thread exists or auto-instantiate for new contacts / unknown users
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
            // Auto-create thread for newly messaging user on receiver's device
            const newThread: ChatThread = {
              id: `chat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              contactName: partnerDisplayName || 'Contact',
              masked_name: partnerDisplayName || 'Contact',
              recipient_email: partnerEmail,
              recipientIdentifier: partnerEmail,
              sender_email: currentEmail,
              senderIdentifier: currentEmail,
              roleOrBio: 'Direct Contact · Real-Time Network',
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

        // 2. Append message to secretMessages stream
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

    const channel = supabase
      .channel(`inbox_${sanitizedEmail}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient_email=eq.${currentEmail}` },
        (payload) => {
          handleIncomingMessageRow(payload?.new as SupabaseMessagePayload);
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `sender_email=eq.${currentEmail}` },
        (payload) => {
          handleIncomingMessageRow(payload?.new as SupabaseMessagePayload);
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [userProfile, blockedUsers, threads]);

  // -------------------------------------------------------------
  // 4. AUTHENTICATION & PARTITION ROUTING HANDLERS
  // -------------------------------------------------------------
  const handleAuthenticate = (partition: Exclude<AuthRoutingProfile, 'locked' | 'onboarding'>) => {
    setAuthProfile(partition);
  };

  const handleUpdateUserProfile = (updatedUser: UserProfile) => {
    setUserProfile(updatedUser);
    try {
      localStorage.setItem('mchat_user_profile', JSON.stringify(updatedUser));
    } catch {}
  };

  const handleLockApp = useCallback(() => {
    // Execute volatile memory scrub of secure enclave payloads
    const purgeResult = enclaveMemoryManager.purgeEnclaveRam(secretMessages);
    setLastPurgeInfo({
      timestamp: Date.now(),
      purgedBytes: purgeResult.purgedBytes,
    });

    setSelectedChatId(null);
    setAuthProfile('locked');
  }, [secretMessages]);

  const handleUpdatePartitions = (includeDecoy: boolean, includeStandard: boolean) => {
    const updated = {
      ...userProfile,
      includeDecoyPartition: includeDecoy,
      includeStandardPartition: includeStandard,
    };
    handleUpdateUserProfile(updated);
  };

  const handleUnblockUser = (userToUnblock: string) => {
    setBlockedUsers((prev) => {
      const next = prev.filter(u => u.toLowerCase() !== userToUnblock.toLowerCase());
      localStorage.setItem('mchat_blocked_users', JSON.stringify(next));
      return next;
    });
  };

  // -------------------------------------------------------------
  // 5. SECURE ENCLAVE THREAD & MESSAGE DISPATCH HANDLERS
  // -------------------------------------------------------------
  const handleAddContact = (contact: {
    recipientIdentifier: string;
    name: string;
    behavioralInstructions: string;
    sampleStyle: string;
  }) => {
    const cleanId = contact.recipientIdentifier.trim().toLowerCase();
    // Mandate Gmail-Only Registration & Targeting
    if (!isValidGmail(cleanId)) {
      console.warn('Blocked adding non-gmail contact:', cleanId);
      return;
    }

    const cleanName = contact.name.trim() || cleanId.split('@')[0];

    // Check if thread already exists
    const existing = threads.find(t => 
      (t.recipient_email && t.recipient_email.toLowerCase() === cleanId) ||
      (t.recipientIdentifier && t.recipientIdentifier.toLowerCase() === cleanId)
    );

    if (existing) {
      setSelectedChatId(existing.id);
      return;
    }

    const currentSender = userProfile?.email || 'operator@gmail.com';

    const newThread: ChatThread = {
      id: `chat-${Date.now()}`,
      contactName: cleanName,
      masked_name: cleanName,
      recipient_email: cleanId,
      recipientIdentifier: cleanId,
      sender_email: currentSender,
      senderIdentifier: currentSender,
      roleOrBio: contact.behavioralInstructions || 'Direct Contact · Enclave Sync',
      avatarSeed: cleanId,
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

    // Update active thread lastMessage summary
    if (selectedChatId) {
      setThreads(prev => prev.map(t => {
        if (t.id === selectedChatId) {
          return {
            ...t,
            lastMessage: newMsg.coverText,
            lastTimestamp: newMsg.timestamp,
          };
        }
        return t;
      }));
    }
  };

  const handleSendDecoyMessage = (text: string) => {
    if (!selectedChatId) return;
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setThreads(prev => prev.map(t => {
      if (t.id === selectedChatId) {
        return {
          ...t,
          lastMessage: text,
          lastTimestamp: now,
          decoyMessages: [
            ...t.decoyMessages,
            {
              id: `dec-${Date.now()}`,
              sender: 'user',
              text,
              timestamp: now,
              status: 'sent',
            },
          ],
        };
      }
      return t;
    }));
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    setSecretMessages(prev => prev.map(m => {
      if (m.id === messageId) {
        const reactions = m.reactions || [];
        const nextReactions = reactions.includes(emoji)
          ? reactions.filter(r => r !== emoji)
          : [...reactions, emoji];
        return { ...m, reactions: nextReactions };
      }
      return m;
    }));
  };

  const activeThread = threads.find(t => t.id === selectedChatId) || null;
  const activeThreadMessages = activeThread 
    ? secretMessages.filter(m => m.chatId === activeThread.id || m.recipient_email === activeThread.recipient_email)
    : [];

  // -------------------------------------------------------------
  // 6. RENDER VIEWPORT BY ACTIVE PARTITION
  // -------------------------------------------------------------

  // Gate 1: Mandatory Pre-App Login Gate (Triple-Password Branching Gateway)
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

  // Partition 1: Duress Password -> Decoy Chat Partition
  if (authProfile === 'decoy') {
    return (
      <DecoyChatView
        onLockApp={handleLockApp}
      />
    );
  }

  // Partition 2: Normal Password -> Standard Chat Partition
  if (authProfile === 'standard') {
    return (
      <StandardMessagingView
        onLockApp={handleLockApp}
        currentUser={userProfile?.username || 'operator'}
      />
    );
  }

  // Partition 3: True Secure Password -> Secure Chat Enclave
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
          onSendDecoyMessage={handleSendDecoyMessage}
          onToggleReaction={handleToggleReaction}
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
          onUpdatePartitions={handleUpdatePartitions}
          blockedUsers={blockedUsers}
          onUnblockUser={handleUnblockUser}
        />
      )}

      {/* Global Enclave Modals */}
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
