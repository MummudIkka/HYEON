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
import { 
  DEFAULT_PERSONA, 
  DEFAULT_SETTINGS, 
  INITIAL_CHAT_THREADS, 
  INITIAL_SECRET_MESSAGES 
} from './data/mockData';
import { 
  AuthRoutingProfile, 
  ChatThread, 
  PersonaConfig, 
  ProtocolSettings, 
  SecretMessage,
  UserProfile 
} from './types';
import { fetchConfigStatus } from './services/geminiService';
import { enclaveMemoryManager } from './utils/enclaveMemoryManager';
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

  // Secure Enclave Operational Chat Tables (Empty by default upon initialization)
  const [threads, setThreads] = useState<ChatThread[]>(INITIAL_CHAT_THREADS);
  const [selectedChatId, setSelectedChatId] = useState<string>('');
  const [secretMessages, setSecretMessages] = useState<SecretMessage[]>(INITIAL_SECRET_MESSAGES);

  // Volatile Memory Scrub Audit Tracking
  const [lastPurgeInfo, setLastPurgeInfo] = useState<{ timestamp: number | null; purgedBytes: number }>({
    timestamp: null,
    purgedBytes: 0,
  });

  // Modals for Secure Enclave
  const [isPersonaModalOpen, setIsPersonaModalOpen] = useState(false);
  const [isNetworkModalOpen, setIsNetworkModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);

  // Gemini Free Tier Status
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [modelName, setModelName] = useState('gemini-3.8-flash');

  // Fetch API status on mount
  useEffect(() => {
    fetchConfigStatus().then(status => {
      setGeminiConfigured(status.geminiConfigured);
      setModelName(status.model);
    });
  }, []);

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

  // Add Contact inside Secure Enclave
  const handleAddEnclaveContact = (contactData: { name: string; behavioralInstructions: string; sampleStyle: string }) => {
    const newPersona: PersonaConfig = {
      displayName: contactData.name,
      relationship: 'Active contact',
      traits: contactData.behavioralInstructions,
      location: 'Relay network',
      writingStyle: contactData.sampleStyle,
      backgroundDossier: contactData.behavioralInstructions,
    };

    const newThread: ChatThread = {
      id: `sec-th-${Date.now()}`,
      contactName: contactData.name,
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
    setSelectedChatId(newThread.id);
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
  const handleSendSecretMessage = (newMsg: SecretMessage) => {
    setSecretMessages(prev => [...prev, newMsg]);
    setThreads(prev => prev.map(t => {
      if (t.id === newMsg.chatId) {
        return {
          ...t,
          lastMessage: newMsg.coverText,
          lastTimestamp: newMsg.timestamp,
        };
      }
      return t;
    }));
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
      <StandardMessagingView onLockApp={handleLockApp} />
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
              secretMessages={secretMessages.filter(m => m.chatId === selectedThread.id)}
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
    </div>
  );
}
