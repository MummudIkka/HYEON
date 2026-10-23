import React, { useState, useEffect } from 'react';
import { OnboardingScreen } from './components/OnboardingScreen';
import { LockScreen } from './components/LockScreen';
import { Dashboard } from './components/Dashboard';
import { ChatRoom } from './components/ChatRoom';
import { DecoyChatView } from './components/DecoyChatView';
import { StandardMessagingView } from './components/StandardMessagingView';
import { PersonaConfigModal } from './components/PersonaConfigModal';
import { NetworkInspectorModal } from './components/NetworkInspectorModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { IncomingChatRequestModal } from './components/IncomingChatRequestModal';
import { 
  DEFAULT_PERSONA, 
  DEFAULT_SETTINGS, 
  INITIAL_CHAT_THREADS, 
  INITIAL_SECRET_MESSAGES 
} from './data/mockData';
import { 
  AuthRoutingProfile, 
  ChatRequest,
  ChatThread, 
  PersonaConfig, 
  ProtocolSettings, 
  SecretMessage,
  UserProfile 
} from './types';
import { fetchConfigStatus, generateSteganoCover } from './services/geminiService';
import { 
  loadUserGestureRules, 
  sendPuterRoomMessage, 
  subscribePuterRoom, 
  subscribeUserInbox,
  sendReadReceipt,
  isRealWorldNetworkUser 
} from './services/puterService';
import { enclaveMemoryManager } from './utils/enclaveMemoryManager';
import { supabase, MessageRowPayload } from './services/supabaseClient';
import { ShieldCheck, Lock } from 'lucide-react';

export default function App() {
  // Check if onboarding is completed from persistent client storage
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean>(() => {
    return localStorage.getItem('mchat_onboarding_completed') === 'true';
  });

  // Persistent User Profile & Partition Traits
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => {
    const cached = localStorage.getItem('mchat_user_profile');
    if (cached) {
      try { return JSON.parse(cached); } catch {}
    }
    return null;
  });

  // Gateway Routing Profile: Mandatory Onboarding Blocker if not completed
  const [authProfile, setAuthProfile] = useState<AuthRoutingProfile>(() => {
    const isDone = localStorage.getItem('mchat_onboarding_completed') === 'true';
    return isDone ? 'locked' : 'onboarding';
  });

  // Protocol Settings
  const [settings, setSettings] = useState<ProtocolSettings>(DEFAULT_SETTINGS);
  const [persona, setPersona] = useState<PersonaConfig>(DEFAULT_PERSONA);

  // Secure Enclave Operational Chat Tables (Usual chats shown on home page, real secure chat completely blank initially)
  const [threads, setThreads] = useState<ChatThread[]>(INITIAL_CHAT_THREADS);
  const [selectedChatId, setSelectedChatId] = useState<string>(() => INITIAL_CHAT_THREADS.length > 0 ? INITIAL_CHAT_THREADS[0].id : '');
  const [secretMessages, setSecretMessages] = useState<SecretMessage[]>(INITIAL_SECRET_MESSAGES);

  // Volatile Memory Scrub Audit Tracking
  const [lastPurgeInfo, setLastPurgeInfo] = useState<{ timestamp: number | null; purgedBytes: number }>({
    timestamp: null,
    purgedBytes: 0,
  });

  // Incoming Chat Request & Cover Profile Configuration State
  const [pendingIncomingRequest, setPendingIncomingRequest] = useState<ChatRequest | null>(null);

  // Modals for Secure Enclave
  const [isPersonaModalOpen, setIsPersonaModalOpen] = useState(false);
  const [isNetworkModalOpen, setIsNetworkModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);

  // Gemini Free Tier Status
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [modelName, setModelName] = useState('gemini-3.8-flash');

  // Permanently Blocked Users List (Loaded from localStorage & synced with server)
  const [blockedUsers, setBlockedUsers] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem('mchat_blocked_users');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  // Accepted Contacts List (Loaded from localStorage)
  const [acceptedContacts, setAcceptedContacts] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem('mchat_accepted_contacts');
      return cached ? JSON.parse(cached) : ['operator', 'founder', 'rahul', 'jordan', 'alex', 'soccer'];
    } catch {
      return ['operator', 'founder', 'rahul', 'jordan', 'alex', 'soccer'];
    }
  });

  // Fetch API status, load Puter.js serverless KV gesture rules, and sync blocked users on mount
  useEffect(() => {
    fetchConfigStatus().then(status => {
      setGeminiConfigured(status.geminiConfigured);
      setModelName(status.model);
    });

    loadUserGestureRules().then(rules => {
      if (rules) {
        setSettings(prev => ({
          ...prev,
          gesture_trigger_protocol: rules,
          microGestureType: rules.mode === 'interaction' && (rules.action === 'double-click' || rules.action === 'double-tap')
            ? 'double-tap'
            : 'long-press',
        }));
      }
    });

    const currentUsername = userProfile?.username || 'operator';
    fetch(`/api/blocked-users?user=${encodeURIComponent(currentUsername)}`)
      .then(res => res.json())
      .then(data => {
        if (data.blocked && Array.isArray(data.blocked)) {
          setBlockedUsers(prev => [...new Set([...prev, ...data.blocked])]);
        }
      })
      .catch(() => {});
  }, [userProfile]);

  // Synchronize steganographic target thread recipient with current logged in session
  useEffect(() => {
    const currentUsername = (userProfile?.username || 'operator').toLowerCase();
    const peer = currentUsername === 'operator' ? 'founder' : 'operator';
    setThreads(prev => prev.map(t => {
      if (t.isSteganoTarget) {
        return {
          ...t,
          senderIdentifier: currentUsername,
          recipientIdentifier: t.recipientIdentifier && t.recipientIdentifier !== currentUsername ? t.recipientIdentifier : peer,
        };
      }
      return t;
    }));
  }, [userProfile]);

  // Actively poll for incoming chat requests addressed to current user's real username or email
  useEffect(() => {
    if (authProfile !== 'secure' && authProfile !== 'standard' && authProfile !== 'locked') return;

    const currentUsername = userProfile?.username || 'operator';
    const currentEmail = userProfile?.email || '';

    const checkPendingRequests = async () => {
      try {
        const res = await fetch(`/api/chat-requests/pending?user=${encodeURIComponent(currentUsername)}&email=${encodeURIComponent(currentEmail)}`);
        const data = await res.json();
        if (data.requests && Array.isArray(data.requests) && data.requests.length > 0) {
          // Find the first pending request not created by ourselves and NOT from a blocked user
          const incoming = data.requests.find((r: ChatRequest) => {
            const sender = (r.fromRealEmail || r.fromRealUsername || '').toLowerCase();
            return sender !== currentUsername.toLowerCase() &&
              sender !== currentEmail.toLowerCase() &&
              !blockedUsers.includes(sender);
          });
          if (incoming) {
            setPendingIncomingRequest(incoming);
          }
        }
      } catch (err) {
        // Silently handle transient errors
      }
    };

    checkPendingRequests();
    const interval = setInterval(checkPendingRequests, 3000);
    return () => clearInterval(interval);
  }, [authProfile, userProfile, blockedUsers]);

  // Universal Real-Time Broadcast Listeners for Unknown Users & New Contacts
  // Application-wide global real-time subscription channel using the Supabase Realtime .channel() instance
  // The channel monitors the 'messages' table for native INSERT events.
  // Filters and matches "recipient_email" column value with currently logged-in user's email address.
  // The instant a database insert query executes on ANY device targeting their email, the listener triggers
  // an immediate UI update on the recipient's screen without requiring page refreshes or preexisting contact connections.
  useEffect(() => {
    if (authProfile !== 'secure') return;
    const currentUserEmail = (userProfile?.email || 'operator@mchat.network').trim().toLowerCase();
    const defaultPeerEmail = currentUserEmail === 'operator@mchat.network' ? 'founder@mchat.network' : 'operator@mchat.network';

    const activeThread = threads.find(t => t.id === selectedChatId) || (threads.length > 0 ? threads[0] : null);
    const targetRecipient = (activeThread?.recipient_email || activeThread?.recipientIdentifier || activeThread?.contactName || defaultPeerEmail).trim().toLowerCase();

    // Handler for any incoming message from the serverless network stream or Supabase Realtime
    const handleIncomingMessage = (incoming: any) => {
      if (!incoming) return;

      // Handle Read Receipts: If the other user read our message
      if (incoming.type === 'read_receipt' || incoming.status === 'read') {
        setSecretMessages(prev => prev.map(m => {
          if (m.id === incoming.id) {
            return { ...m, status: 'read' };
          }
          return m;
        }));
        return;
      }

      const senderEmail = String(incoming.sender_email || incoming.sender_id || incoming.sender || '').trim().toLowerCase();
      const recipientEmail = String(incoming.recipient_email || incoming.recipient_id || incoming.receiver || '').trim().toLowerCase();

      // Ignore messages sent by ourselves
      if (senderEmail === currentUserEmail) {
        return;
      }

      // Drop if sender is permanently blocked
      if (blockedUsers.includes(senderEmail)) {
        return;
      }

      const effectiveCover = String(
        incoming.cover_message !== undefined ? incoming.cover_message : 
        (incoming.coverText !== undefined ? incoming.coverText : (incoming.text || 'Message received'))
      ).trim();
      const effectivePayload = String(
        incoming.secret_payload !== undefined ? incoming.secret_payload : 
        (incoming.truePayload !== undefined ? incoming.truePayload : (incoming.text || ''))
      );

      const msgId = incoming.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const timestamp = incoming.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // Check if this sender matches an established thread
      setThreads(prev => {
        const matchingThread = prev.find(t => 
          (t.recipient_email && t.recipient_email.toLowerCase() === senderEmail) ||
          (t.recipientIdentifier && t.recipientIdentifier.toLowerCase() === senderEmail) ||
          t.contactName.toLowerCase() === senderEmail ||
          (t.isSteganoTarget && (
            (senderEmail === 'founder@mchat.network' && currentUserEmail === 'operator@mchat.network') ||
            (senderEmail === 'operator@mchat.network' && currentUserEmail === 'founder@mchat.network') ||
            senderEmail === 'founder' || senderEmail === 'operator'
          )) ||
          t.id === incoming.chatId
        );

        const effectiveChatId = matchingThread ? matchingThread.id : (incoming.chatId || `sec-thread-${senderEmail.replace(/[^a-z0-9]/g, '-')}`);

        const incomingMsg: SecretMessage = {
          id: msgId,
          chatId: effectiveChatId,
          sender: 'contact',
          senderIdentifier: senderEmail,
          sender_email: senderEmail,
          receiver: currentUserEmail,
          recipient_email: currentUserEmail,
          sender_id: senderEmail,
          recipient_id: currentUserEmail,
          cover_message: effectiveCover,
          secret_payload: effectivePayload,
          coverText: effectiveCover,
          truePayload: effectivePayload,
          timestamp,
          status: 'delivered',
          urgencyLevel: 'medium',
          isMasked: incoming.isMasked !== false,
          reactions: incoming.reactions || [],
        };

        // If user is currently viewing this conversation, dispatch read receipt
        if (selectedChatId === effectiveChatId) {
          sendReadReceipt(msgId, currentUserEmail, senderEmail);
        }

        setSecretMessages(prevMsgs => {
          if (prevMsgs.some(m => m.id === incomingMsg.id)) return prevMsgs;
          return [...prevMsgs, incomingMsg];
        });

        if (matchingThread) {
          return prev.map(t => {
            if (t.id === matchingThread.id) {
              return {
                ...t,
                recipientIdentifier: senderEmail,
                recipient_email: senderEmail,
                lastMessage: incomingMsg.coverText,
                lastTimestamp: incomingMsg.timestamp,
              };
            }
            return t;
          });
        }

        // Unknown sender or new email contact:
        // Automatically instantiate the thread and immediately render the inbound cover text bubble!
        const derivedMaskedName = senderEmail.includes('@') ? senderEmail.split('@')[0] : senderEmail;
        const capitalizedName = derivedMaskedName.charAt(0).toUpperCase() + derivedMaskedName.slice(1);

        const newThread: ChatThread = {
          id: effectiveChatId,
          contactName: capitalizedName,
          masked_name: capitalizedName,
          recipientIdentifier: senderEmail,
          recipient_email: senderEmail,
          senderIdentifier: currentUserEmail,
          sender_email: currentUserEmail,
          avatarSeed: senderEmail.replace(/[^a-z0-9]/g, '') || 'contact',
          roleOrBio: 'Direct Real-Time Enclave Link',
          lastMessage: incomingMsg.coverText,
          lastTimestamp: incomingMsg.timestamp,
          unreadCount: 0,
          isSteganoTarget: true,
          decoyMessages: [],
          category: 'direct',
          persona: {
            displayName: capitalizedName,
            relationship: 'Secure Contact',
            traits: 'Direct transmission partner',
            location: 'Remote Node',
            writingStyle: 'Direct message',
            backgroundDossier: 'Authenticated real-time peer',
          },
        };

        // Auto-select newly created conversation thread so recipient immediately sees the chat bubble
        setSelectedChatId(curr => curr || effectiveChatId);

        return [newThread, ...prev];
      });
    };

    // 1. Supabase Realtime .channel() subscription monitoring 'messages' table for native INSERT events
    const supabaseChannel = supabase
      .channel(`messages-${currentUserEmail}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `recipient_email=eq.${currentUserEmail}`,
        },
        (payload) => {
          if (payload?.new) {
            handleIncomingMessage(payload.new);
          }
        }
      )
      .subscribe();

    // 2. Puter.js / Local relay fallback subscribers
    const cleanupInbox = subscribeUserInbox(currentUserEmail, currentUserEmail, handleIncomingMessage);
    const cleanupActive = subscribePuterRoom(currentUserEmail, targetRecipient, handleIncomingMessage);

    return () => {
      supabaseChannel.unsubscribe();
      cleanupInbox();
      cleanupActive();
    };
  }, [authProfile, userProfile, selectedChatId, blockedUsers]);

  // Dispatch read receipts when actively viewing a conversation in secure enclave
  useEffect(() => {
    if (!selectedChatId || authProfile !== 'secure') return;
    const currentUsername = userProfile?.username || 'operator';
    const activeThread = threads.find(t => t.id === selectedChatId);
    if (!activeThread) return;
    const contactId = (activeThread.recipientIdentifier || activeThread.contactName || '').toLowerCase();

    secretMessages.forEach(m => {
      const isThisThread = m.chatId === selectedChatId || 
        (m.sender && m.sender.toLowerCase() === contactId);
      if (isThisThread && m.sender !== 'user' && m.status !== 'read') {
        sendReadReceipt(m.id, currentUsername, contactId);
      }
    });
  }, [selectedChatId, authProfile, secretMessages, threads, userProfile]);

  /**
   * Complete memory wipe of true message variables from temporary runtime cache (RAM)
   * whenever exiting the Secure Enclave to prevent cross-contamination.
   */
  const executeStrictEnclaveWipe = () => {
    if (authProfile === 'secure') {
      const purgeResult = enclaveMemoryManager.purgeEnclaveRam(secretMessages);
      setLastPurgeInfo({
        timestamp: Date.now(),
        purgedBytes: purgeResult.purgedBytes,
      });
      // Zero out state reference in React RAM
      setSecretMessages([]);
    }
  };

  /**
   * Router Transition Handler
   * Enforces strict state separation and memory isolation between the three routing profiles.
   */
  const handleAuthenticate = (targetProfile: Exclude<AuthRoutingProfile, 'locked' | 'onboarding'>) => {
    if (authProfile === 'secure') {
      executeStrictEnclaveWipe();
    }
    setAuthProfile(targetProfile);
  };

  const handleLockApp = () => {
    executeStrictEnclaveWipe();
    setAuthProfile('locked');
  };

  // Onboarding Completion Handler
  const handleOnboardingComplete = (createdUser: UserProfile) => {
    setUserProfile(createdUser);
    setHasCompletedOnboarding(true);
    setAuthProfile('locked');
  };

  /**
   * Add Contact & Start Conversation
   * Accepts recipient's real username or email to start chatting immediately.
   */
  const handleAddEnclaveContact = async (contactData: { 
    recipientIdentifier: string;
    name: string; 
    behavioralInstructions: string; 
    sampleStyle: string 
  }) => {
    const cleanRecipient = contactData.recipientIdentifier.trim().toLowerCase();
    const currentUsername = userProfile?.username || 'operator';

    // If recipient was previously blocked, unblock them since user explicitly initiated chat
    if (blockedUsers.includes(cleanRecipient)) {
      setBlockedUsers(prev => {
        const next = prev.filter(u => u !== cleanRecipient);
        localStorage.setItem('mchat_blocked_users', JSON.stringify(next));
        return next;
      });
      try {
        await fetch('/api/blocked-users/unblock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ blocker: currentUsername, unblocked: cleanRecipient }),
        });
      } catch {}
    }

    // Add to accepted contacts
    setAcceptedContacts(prev => {
      const next = [...new Set([...prev, cleanRecipient])];
      localStorage.setItem('mchat_accepted_contacts', JSON.stringify(next));
      return next;
    });

    // Check if thread with this recipient already exists
    const existingThread = threads.find(
      t => (t.recipientIdentifier && t.recipientIdentifier.toLowerCase() === cleanRecipient) ||
           t.contactName.toLowerCase() === cleanRecipient
    );

    if (existingThread) {
      setSelectedChatId(existingThread.id);
      return;
    }

    const newPersona: PersonaConfig = {
      displayName: contactData.name, // Display Name
      relationship: 'Covered Contact',
      traits: contactData.behavioralInstructions,
      location: 'Relay Network',
      writingStyle: contactData.sampleStyle,
      backgroundDossier: `Cover Profile: ${contactData.behavioralInstructions}`,
    };

    const currentUserEmail = (userProfile?.email || 'operator@mchat.network').toLowerCase();
    const cleanRecipientEmail = cleanRecipient.includes('@') 
      ? cleanRecipient 
      : (cleanRecipient === 'founder' ? 'founder@mchat.network' : (cleanRecipient === 'operator' ? 'operator@mchat.network' : `${cleanRecipient}@mchat.network`));

    const threadId = `sec-th-${Date.now()}`;
    const newThread: ChatThread = {
      id: threadId,
      contactName: contactData.name,
      masked_name: contactData.name || 'Alex',
      recipientIdentifier: cleanRecipientEmail,
      recipient_email: cleanRecipientEmail,
      senderIdentifier: currentUserEmail,
      sender_email: currentUserEmail,
      avatarSeed: contactData.name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'contact',
      roleOrBio: contactData.behavioralInstructions,
      lastMessage: 'Steganographic session initialized',
      lastTimestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      unreadCount: 0,
      isSteganoTarget: true,
      decoyMessages: [],
      category: 'direct',
      persona: newPersona,
    };

    setThreads(prev => [newThread, ...prev]);
    setSelectedChatId(threadId);
    // Register contact in backend contacts schema table
    try {
      await fetch('/api/contacts/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: currentUsername,
          contactUsername: cleanRecipient,
          contactEmail: `${cleanRecipient}@mchat.network`,
          maskedName: contactData.name,
          tone: contactData.behavioralInstructions,
          sampleStyle: contactData.sampleStyle,
        }),
      });
    } catch {}

    // Send the chat request to server so recipient can be notified and prompted
    try {
      await fetch('/api/chat-requests/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromRealUsername: currentUsername,
          fromRealEmail: userProfile?.email || '',
          toIdentifier: cleanRecipient,
          senderFakeName: contactData.name,
          senderTone: contactData.behavioralInstructions,
          senderSample: contactData.sampleStyle,
          initialCoverText: contactData.sampleStyle || 'Hey! Let me know when you are free.',
          initialSecretPayload: 'Secure steganographic session established.',
        }),
      });
    } catch (e) {
      console.warn('Failed to dispatch request to recipient:', e);
    }
  };

  /**
   * Recipient accepts incoming chat request:
   * Adds sender to accepted contacts and opens the thread.
   */
  const handleAcceptIncomingRequest = async (
    request: ChatRequest,
    maskingConfig: { fakeUsername: string; tone: string; sampleStyle: string }
  ) => {
    const cleanSender = (request.fromRealEmail || request.fromRealUsername || 'unknown').toLowerCase();
    const currentUsername = userProfile?.username || 'operator';

    // Mark as accepted contact
    setAcceptedContacts(prev => {
      const next = [...new Set([...prev, cleanSender])];
      localStorage.setItem('mchat_accepted_contacts', JSON.stringify(next));
      return next;
    });

    try {
      await fetch('/api/chat-requests/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: request.id,
          recipientFakeName: maskingConfig.fakeUsername,
          recipientTone: maskingConfig.tone,
          recipientSample: maskingConfig.sampleStyle,
        }),
      });
    } catch (err) {
      console.warn('Failed to accept chat request on server:', err);
    }

    const threadId = request.id || `sec-thread-${cleanSender}`;
    const newPersona: PersonaConfig = {
      displayName: maskingConfig.fakeUsername,
      relationship: 'Covered Contact',
      traits: maskingConfig.tone,
      location: 'Relay Network',
      writingStyle: maskingConfig.sampleStyle,
      backgroundDossier: `Cover Profile: ${maskingConfig.tone}`,
    };

    const newThread: ChatThread = {
      id: threadId,
      contactName: maskingConfig.fakeUsername,
      masked_name: maskingConfig.fakeUsername || 'Alex',
      recipientIdentifier: cleanSender,
      senderIdentifier: currentUsername,
      connectedRequestId: request.id,
      avatarSeed: maskingConfig.fakeUsername.toLowerCase().replace(/[^a-z0-9]/g, '') || 'contact',
      roleOrBio: maskingConfig.tone,
      lastMessage: request.initialCoverText || 'Chat accepted and connected',
      lastTimestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      unreadCount: 0,
      isSteganoTarget: true,
      decoyMessages: [],
      category: 'direct',
      persona: newPersona,
    };

    setThreads(prev => {
      const withoutExisting = prev.filter(t => t.id !== threadId && t.recipientIdentifier?.toLowerCase() !== cleanSender);
      return [newThread, ...withoutExisting];
    });

    if (request.initialCoverText) {
      const initMsg: SecretMessage = {
        id: `msg-${Date.now()}`,
        chatId: threadId,
        sender: 'contact',
        coverText: request.initialCoverText,
        truePayload: request.initialSecretPayload || request.initialPayload || 'Initial handshake transmission verified.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'delivered',
        urgencyLevel: 'medium',
        isMasked: true,
      };
      setSecretMessages(prev => {
        if (prev.some(m => m.id === initMsg.id)) return prev;
        return [...prev, initMsg];
      });
    }

    setSelectedChatId(threadId);
    setPendingIncomingRequest(null);
  };

  /**
   * Recipient rejects incoming chat request:
   * The messages sent from that particular user are blocked always.
   */
  const handleRejectIncomingRequest = async (request: ChatRequest) => {
    const sender = (request.fromRealEmail || request.fromRealUsername || 'unknown').toLowerCase();
    const currentUsername = userProfile?.username || 'operator';

    // 1. Permanently block this sender
    setBlockedUsers(prev => {
      const next = [...new Set([...prev, sender])];
      localStorage.setItem('mchat_blocked_users', JSON.stringify(next));
      return next;
    });

    // 2. Remove any messages and threads from this blocked sender always
    setSecretMessages(prev => prev.filter(m => {
      const s = (m.sender || '').toLowerCase();
      const r = (m.receiver || '').toLowerCase();
      return s !== sender && r !== sender;
    }));

    setThreads(prev => prev.filter(t => {
      const r = (t.recipientIdentifier || '').toLowerCase();
      const c = t.contactName.toLowerCase();
      return r !== sender && c !== sender;
    }));

    // 3. Sync to server backend
    try {
      await fetch('/api/blocked-users/block', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blocker: currentUsername,
          blocked: sender,
        }),
      });

      if (request.id) {
        await fetch('/api/chat-requests/reject', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestId: request.id,
            blockerUsername: currentUsername,
          }),
        });
      }
    } catch (e) {
      console.warn('Failed to register block on server:', e);
    }

    // 4. Dismiss prompt
    setPendingIncomingRequest(null);
  };

  /**
   * Unblock a previously blocked user
   */
  const handleUnblockUser = async (targetUsername: string) => {
    const cleanTarget = targetUsername.toLowerCase();
    const currentUsername = userProfile?.username || 'operator';

    setBlockedUsers(prev => {
      const next = prev.filter(u => u !== cleanTarget);
      localStorage.setItem('mchat_blocked_users', JSON.stringify(next));
      return next;
    });

    try {
      await fetch('/api/blocked-users/unblock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blocker: currentUsername,
          unblocked: cleanTarget,
        }),
      });
    } catch (e) {
      console.warn('Failed to unblock on server:', e);
    }
  };

  // Update Permanent Partition Traits in settings
  const handleUpdatePartitions = async (includeDecoy: boolean, includeStandard: boolean) => {
    if (!userProfile) return;
    const updated = {
      ...userProfile,
      includeDecoyPartition: includeDecoy,
      includeStandardPartition: includeStandard,
    };
    setUserProfile(updated);
    localStorage.setItem('mchat_user_profile', JSON.stringify(updated));

    try {
      await fetch('/api/subs/update-partitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: userProfile.username,
          includeDecoyPartition: includeDecoy,
          includeStandardPartition: includeStandard,
        }),
      });
    } catch (e) {
      console.warn('Failed to sync partition update to server:', e);
    }
  };

  // Message Reactions Toggle (Visible in both masked and secret states)
  const handleToggleReaction = (messageId: string, emoji: string) => {
    setSecretMessages(prev => prev.map(m => {
      if (m.id === messageId) {
        const existing = m.reactions || [];
        const next = existing.includes(emoji)
          ? existing.filter(e => e !== emoji)
          : [...existing, emoji];
        return { ...m, reactions: next };
      }
      return m;
    }));
  };

  // Secure Message Handler (Real Messaging Board in Enclave)
  const handleSendSecretMessage = async (newMsg: SecretMessage) => {
    const activeThread = threads.find(t => t.id === newMsg.chatId);
    const currentUserEmail = (userProfile?.email || 'operator@mchat.network').toLowerCase();
    const defaultPeerEmail = currentUserEmail === 'operator@mchat.network' ? 'founder@mchat.network' : 'operator@mchat.network';
    let targetRecipientEmail = (
      activeThread?.recipient_email || 
      activeThread?.recipientIdentifier || 
      (activeThread?.isSteganoTarget ? defaultPeerEmail : activeThread?.contactName) || 
      defaultPeerEmail
    ).trim().toLowerCase();

    if (targetRecipientEmail === 'founder') targetRecipientEmail = 'founder@mchat.network';
    if (targetRecipientEmail === 'operator') targetRecipientEmail = 'operator@mchat.network';
    if (!targetRecipientEmail.includes('@')) targetRecipientEmail = `${targetRecipientEmail}@mchat.network`;

    const transmissionPayload = {
      sender_email: currentUserEmail,
      recipient_email: targetRecipientEmail,
      cover_message: newMsg.coverText,
      secret_payload: newMsg.truePayload,
      id: newMsg.id,
      chatId: newMsg.chatId,
      sender: currentUserEmail,
      senderIdentifier: currentUserEmail,
      receiver: targetRecipientEmail,
      recipientIdentifier: targetRecipientEmail,
      coverText: newMsg.coverText,
      truePayload: newMsg.truePayload,
      timestamp: newMsg.timestamp,
      status: 'delivered' as const,
      partition: 'secure' as const,
      isMasked: newMsg.isMasked !== false,
    };

    // Database insert query targeting shared messages table on Supabase
    try {
      await supabase.from('messages').insert({
        sender_email: currentUserEmail,
        recipient_email: targetRecipientEmail,
        cover_message: newMsg.coverText,
        secret_payload: newMsg.truePayload,
        id: newMsg.id,
        chat_id: newMsg.chatId,
        status: 'delivered',
        timestamp: newMsg.timestamp,
      });
    } catch {}

    // Broadcast across Puter.js serverless cloud KV relay
    if (targetRecipientEmail) {
      await sendPuterRoomMessage(currentUserEmail, targetRecipientEmail, transmissionPayload);
    }

    setSecretMessages(prev => {
      if (prev.some(m => m.id === newMsg.id)) return prev;
      return [...prev, { 
        ...newMsg, 
        status: 'delivered', 
        senderIdentifier: currentUserEmail, 
        sender_email: currentUserEmail, 
        receiver: targetRecipientEmail,
        recipient_email: targetRecipientEmail 
      }];
    });

    setThreads(prev => prev.map(t => {
      if (t.id === newMsg.chatId) {
        return {
          ...t,
          recipientIdentifier: targetRecipientEmail,
          recipient_email: targetRecipientEmail,
          lastMessage: newMsg.coverText,
          lastTimestamp: newMsg.timestamp,
        };
      }
      return t;
    }));

    // Check if target is a real network account
    const isRealAccount = 
      targetRecipientEmail === 'founder@mchat.network' ||
      targetRecipientEmail === 'operator@mchat.network' ||
      targetRecipientEmail === 'founder' ||
      targetRecipientEmail === 'operator' ||
      (await isRealWorldNetworkUser(targetRecipientEmail));

    if (isRealAccount) {
      console.log(`[Secure Enclave] Active real account '${targetRecipientEmail}' verified. Background LLM counter-chat completely blocked. Operating strictly as real-person communication channel.`);
      return;
    }

    // Simulated responsive persona reply for standalone mock personas when NOT chatting with a real network user
    if (activeThread && activeThread.persona && !activeThread.recipientIdentifier) {
      const targetPersona = activeThread.persona;
      const recentCovers = secretMessages.map(m => m.coverText).slice(-5);
      setTimeout(async () => {
        try {
          const coverRes = await generateSteganoCover(
            `Reply naturally to: "${newMsg.truePayload}"`,
            targetPersona,
            recentCovers
          );
          const replyMsg: SecretMessage = {
            id: `reply-${Date.now()}`,
            chatId: newMsg.chatId,
            sender: 'contact',
            coverText: coverRes.coverText,
            truePayload: `Acknowledged: "${newMsg.truePayload}". Secure link maintained.`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            status: 'delivered',
            urgencyLevel: 'medium',
            isMasked: true,
          };
          setSecretMessages(prev => [...prev, replyMsg]);
          setThreads(prev => prev.map(t => {
            if (t.id === newMsg.chatId) {
              return {
                ...t,
                lastMessage: replyMsg.coverText,
                lastTimestamp: replyMsg.timestamp,
              };
            }
            return t;
          }));
        } catch {}
      }, 2500);
    }
  };

  const handleSendDecoyMessage = (text: string) => {
    const newDecoy = {
      id: `decoy-${Date.now()}`,
      sender: 'user' as const,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'delivered' as const,
    };

    setThreads(prev => prev.map(t => {
      if (t.id === selectedChatId) {
        return {
          ...t,
          decoyMessages: [...t.decoyMessages, newDecoy],
          lastMessage: text,
          lastTimestamp: newDecoy.timestamp,
        };
      }
      return t;
    }));
  };

  const selectedThread = threads.find(t => t.id === selectedChatId) || (threads.length > 0 ? threads[0] : null);

  // ==========================================
  // VIEW LAYER 1: PRE-APP ONBOARDING SCREEN
  // Mandatory gateway blocker before loading the primary application routing gate.
  // Never displays email collection interface again once completed.
  // ==========================================
  if (authProfile === 'onboarding') {
    return (
      <OnboardingScreen onComplete={handleOnboardingComplete} />
    );
  }

  // ==========================================
  // VIEW LAYER 2: PRIMARY ROUTING GATEWAY (LOGIN & RECOVERY)
  // Strictly a direct Login Interface collecting only Username and Password,
  // branching cleanly into Decoy, Standard, or Secure Enclave.
  // ==========================================
  if (authProfile === 'locked') {
    return (
      <LockScreen
        onAuthenticate={handleAuthenticate}
        userProfile={userProfile}
        onUpdateUserProfile={setUserProfile}
        lastPurgeInfo={lastPurgeInfo}
      />
    );
  }

  // ==========================================
  // VIEW LAYER 3: DECOY CHAT PARTITION
  // ==========================================
  if (authProfile === 'decoy') {
    return (
      <DecoyChatView onLockApp={handleLockApp} />
    );
  }

  // ==========================================
  // VIEW LAYER 4: STANDARD CHAT PARTITION
  // ==========================================
  if (authProfile === 'standard') {
    return (
      <StandardMessagingView 
        onLockApp={handleLockApp} 
        currentUser={userProfile?.username || 'operator'} 
      />
    );
  }

  // ==========================================
  // VIEW LAYER 5: SECURE CHAT ENCLAVE
  // Real-time steganographic protocol engine running automatically as default background engine
  // ==========================================
  return (
    <div className="h-screen w-screen flex flex-col bg-[#06080d] overflow-hidden text-slate-100 font-sans selection:bg-cyan-500/20 selection:text-cyan-200">
      {/* Main Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Operational Enclave Dashboard */}
        <div className={`w-full md:w-[380px] lg:w-[420px] shrink-0 h-full border-r border-[#151924] flex flex-col ${
          selectedChatId ? 'hidden md:flex' : 'flex'
        }`}>
          <Dashboard
            threads={threads}
            selectedChatId={selectedChatId}
            onSelectChat={(thread) => setSelectedChatId(thread.id)}
            onAddContact={handleAddEnclaveContact}
            onOpenPersonaConfig={() => setIsPersonaModalOpen(true)}
            onOpenNetworkInspector={() => setIsNetworkModalOpen(true)}
            onOpenApiKeyGuide={() => setIsApiKeyModalOpen(true)}
            onLockApp={handleLockApp}
            persona={persona}
            geminiConfigured={geminiConfigured}
            userProfile={userProfile}
            onUpdatePartitions={handleUpdatePartitions}
            blockedUsers={blockedUsers}
            onUnblockUser={handleUnblockUser}
          />
        </div>

        {/* Right Main Pane: Active Chat Room */}
        <div className={`flex-1 h-full flex flex-col ${
          !selectedChatId ? 'hidden md:flex' : 'flex'
        }`}>
          {selectedThread ? (
            <ChatRoom
              thread={selectedThread}
              persona={selectedThread.persona || persona}
              settings={settings}
              secretMessages={secretMessages.filter(m => {
                if (m.chatId === selectedThread.id) return true;
                const contactId = (selectedThread.recipientIdentifier || selectedThread.contactName || '').toLowerCase();
                const defaultPeer = (userProfile?.username || 'operator').toLowerCase() === 'operator' ? 'founder' : 'operator';
                const mSender = (m.senderIdentifier || (m.sender !== 'user' ? m.sender : '') || '').toLowerCase();
                const mReceiver = (m.receiver || '').toLowerCase();
                if (contactId && (mSender === contactId || mReceiver === contactId)) return true;
                if (selectedThread.isSteganoTarget && (mSender === defaultPeer || mReceiver === defaultPeer)) return true;
                return false;
              })}
              onBackToDashboard={() => setSelectedChatId('')}
              onSendSecretMessage={handleSendSecretMessage}
              onSendDecoyMessage={handleSendDecoyMessage}
              onToggleReaction={handleToggleReaction}
              onOpenPersonaConfig={() => setIsPersonaModalOpen(true)}
              onOpenNetworkInspector={() => setIsNetworkModalOpen(true)}
              onOpenApiKeyGuide={() => setIsApiKeyModalOpen(true)}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-500 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#0f121a] border border-[#1d2232] flex items-center justify-center text-cyan-400/80">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <p className="text-sm text-zinc-300 font-medium">No Conversation Selected</p>
              <p className="text-xs text-zinc-500 max-w-xs">
                Select an existing conversation from the left panel or click "+ Add Contact" to begin a steganographic message stream.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Persona Guidelines & Micro-Gesture Settings Modal */}
      <PersonaConfigModal
        isOpen={isPersonaModalOpen}
        onClose={() => setIsPersonaModalOpen(false)}
        persona={persona}
        onSavePersona={setPersona}
        settings={settings}
        onSaveSettings={setSettings}
      />

      {/* Network Security Rule & Handset Inspector Modal */}
      <NetworkInspectorModal
        isOpen={isNetworkModalOpen}
        onClose={() => setIsNetworkModalOpen(false)}
        persona={persona}
        messages={secretMessages}
      />

      {/* Free Tier Gemini Integration Guide Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        geminiConfigured={geminiConfigured}
        model={modelName}
      />

      {/* Incoming Secure Connection Request & Masking Setup Modal */}
      {pendingIncomingRequest && (
        <IncomingChatRequestModal
          request={pendingIncomingRequest}
          onAccept={handleAcceptIncomingRequest}
          onReject={handleRejectIncomingRequest}
        />
      )}
    </div>
  );
}
