import React, { useState, useEffect, useRef } from 'react';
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
  SecretMessage 
} from './types';
import { fetchConfigStatus } from './services/geminiService';
import { enclaveMemoryManager } from './utils/enclaveMemoryManager';
import { secure_enclave_text } from './constants/partitionDescriptions';
import { ShieldCheck, Lock } from 'lucide-react';

export default function App() {
  // Triple-Layer PIN Gateway State Routing Profile ('locked' | 'decoy' | 'standard' | 'secure')
  const [authProfile, setAuthProfile] = useState<AuthRoutingProfile>('locked');

  // Protocol Settings & User-Defined PIN Configurations
  const [settings, setSettings] = useState<ProtocolSettings>(DEFAULT_SETTINGS);
  const [persona, setPersona] = useState<PersonaConfig>(DEFAULT_PERSONA);

  // Secure Enclave Operational Chat Tables (Strictly unmounted outside 'secure' profile)
  const [threads, setThreads] = useState<ChatThread[]>(INITIAL_CHAT_THREADS);
  const [selectedChatId, setSelectedChatId] = useState<string>('rahul-main');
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

  // Fetch API status on initial mount
  useEffect(() => {
    fetchConfigStatus().then(status => {
      setGeminiConfigured(status.geminiConfigured);
      setModelName(status.model);
    });
  }, []);

  // Update target thread display name when persona display name changes
  useEffect(() => {
    setThreads(prev => prev.map(t => {
      if (t.isSteganoTarget) {
        return {
          ...t,
          contactName: persona.displayName,
          roleOrBio: `${persona.relationship} · ${persona.location}`,
        };
      }
      return t;
    }));
  }, [persona]);

  /**
   * Complete memory wipe of true message variables from the temporary runtime cache (RAM)
   * whenever exiting the Secure PIN view to prevent cross-contamination.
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
  const handleAuthenticate = (targetProfile: Exclude<AuthRoutingProfile, 'locked'>) => {
    // If coming from secure view, scrub RAM first
    if (authProfile === 'secure') {
      executeStrictEnclaveWipe();
    }

    // If entering secure enclave fresh, rehydrate initial active enclave instances
    if (targetProfile === 'secure') {
      setSecretMessages(INITIAL_SECRET_MESSAGES.map(m => ({ ...m })));
    }

    setAuthProfile(targetProfile);
  };

  const handleLockApp = () => {
    // Scrub memory upon lock
    executeStrictEnclaveWipe();
    setAuthProfile('locked');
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

  const selectedThread = threads.find(t => t.id === selectedChatId) || threads[0];

  // ==========================================
  // VIEW LAYER 1: GATEWAY LOCKSCREEN
  // ==========================================
  if (authProfile === 'locked') {
    return (
      <LockScreen
        onAuthenticate={handleAuthenticate}
        pins={settings.pins}
        lastPurgeInfo={lastPurgeInfo}
      />
    );
  }

  // ==========================================
  // VIEW LAYER 2: DECOY PIN ROUTING
  // Instantly unmounts operational chat tables and loads interactive decoy interface layout
  // with automated log of realistic, mundane mock chat rows generated from user prompts.
  // ==========================================
  if (authProfile === 'decoy') {
    return (
      <DecoyChatView onLockApp={handleLockApp} />
    );
  }

  // ==========================================
  // VIEW LAYER 3: STANDARD PIN ROUTING
  // Traditional messaging display panel containing regular chats and school group text streams.
  // Zero context-masking, zero steganographic filters, and zero hidden UI layers.
  // ==========================================
  if (authProfile === 'standard') {
    return (
      <StandardMessagingView onLockApp={handleLockApp} />
    );
  }

  // ==========================================
  // VIEW LAYER 4: SECURE PIN ROUTING (SECURE ENCLAVE)
  // Grants access to the secure messaging enclave database instance with active steganography
  // and ephemeral micro-gesture state hooks (Long Press / Double-Tap).
  // ==========================================
  return (
    <div className="h-screen w-screen flex flex-col bg-[#06080d] overflow-hidden text-slate-100 font-sans selection:bg-cyan-500/20 selection:text-cyan-200">
      {/* Main Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Operational Common Dashboard & Thread List */}
        <div className={`w-full md:w-[380px] lg:w-[420px] shrink-0 h-full border-r border-[#151924] flex flex-col ${
          selectedChatId ? 'hidden md:flex' : 'flex'
        }`}>
          <Dashboard
            threads={threads}
            selectedChatId={selectedChatId}
            onSelectChat={(thread) => setSelectedChatId(thread.id)}
            onOpenPersonaConfig={() => setIsPersonaModalOpen(true)}
            onOpenNetworkInspector={() => setIsNetworkModalOpen(true)}
            onOpenApiKeyGuide={() => setIsApiKeyModalOpen(true)}
            onLockApp={handleLockApp}
            persona={persona}
            geminiConfigured={geminiConfigured}
          />
        </div>

        {/* Right Main Pane: Active Chat Room with Real Messaging Board & Micro-Gestures */}
        <div className={`flex-1 h-full flex flex-col ${
          !selectedChatId ? 'hidden md:flex' : 'flex'
        }`}>
          {selectedThread ? (
            <ChatRoom
              thread={selectedThread}
              persona={persona}
              settings={settings}
              secretMessages={secretMessages.filter(m => m.chatId === selectedThread.id)}
              onBackToDashboard={() => setSelectedChatId('')}
              onSendSecretMessage={handleSendSecretMessage}
              onSendDecoyMessage={handleSendDecoyMessage}
              onOpenPersonaConfig={() => setIsPersonaModalOpen(true)}
              onOpenNetworkInspector={() => setIsNetworkModalOpen(true)}
              onOpenApiKeyGuide={() => setIsApiKeyModalOpen(true)}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500">
              <p className="text-sm">Select an active conversation to inspect the steganographic stream.</p>
            </div>
          )}
        </div>
      </div>

      {/* Persona Guidelines & TTL Setup Modal */}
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
