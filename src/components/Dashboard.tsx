import React, { useState, useEffect } from 'react';
import { 
  Search, 
  MessageSquare, 
  User, 
  Lock, 
  ShieldCheck, 
  ShieldAlert, 
  Plus, 
  X, 
  Sparkles, 
  Check, 
  UserPlus, 
  ArrowRight,
  Shield,
  Activity,
  LogOut,
  Mail,
  Zap,
  Settings
} from 'lucide-react';
import { ChatThread, PersonaConfig, UserProfile } from '../types';
import { isValidGmail, GMAIL_ERROR_MESSAGE } from '../utils/validation';

interface DashboardProps {
  threads: ChatThread[];
  selectedChatId: string | null;
  onSelectChat: (thread: ChatThread) => void;
  onAddContact: (contact: { 
    recipientIdentifier: string; 
    name: string; 
    behavioralInstructions: string; 
    sampleStyle: string 
  }) => void;
  onOpenPersonaConfig: () => void;
  onOpenNetworkInspector: () => void;
  onOpenApiKeyGuide: () => void;
  onLockApp: () => void;
  persona: PersonaConfig;
  geminiConfigured: boolean;
  userProfile?: UserProfile | null;
  blockedUsers?: string[];
  onUnblockUser?: (username: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  threads,
  selectedChatId,
  onSelectChat,
  onAddContact,
  onOpenPersonaConfig,
  onOpenNetworkInspector,
  onOpenApiKeyGuide,
  onLockApp,
  persona,
  geminiConfigured,
  userProfile,
  blockedUsers = [],
  onUnblockUser,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [targetPartnerEmail, setTargetPartnerEmail] = useState('');
  const [partnerDisplayName, setPartnerDisplayName] = useState('');
  const [partnerWritingStyle, setPartnerWritingStyle] = useState('Casual peer, everyday chat style');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Registered Gmail peers available on the network
  const [registeredUsers, setRegisteredUsers] = useState<Array<{ username: string; email: string }>>([]);

  useEffect(() => {
    fetch('/api/subs/list')
      .then(res => res.json())
      .then(data => {
        if (data.users && Array.isArray(data.users)) {
          // Filter out current user and only keep valid @gmail.com accounts
          const currentUserEmail = userProfile?.email?.toLowerCase();
          const validPeers = data.users.filter((u: any) => 
            u.email && 
            isValidGmail(u.email) && 
            u.email.toLowerCase() !== currentUserEmail
          );
          setRegisteredUsers(validPeers);
        }
      })
      .catch(() => {});
  }, [userProfile]);

  // Handle initializing a new conversation via validated target Gmail
  const handleStartConversationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const cleanEmail = targetPartnerEmail.trim().toLowerCase();
    const cleanName = partnerDisplayName.trim() || cleanEmail.split('@')[0];

    // Enforce strict Gmail-only validation rule
    if (!cleanEmail) {
      setValidationError('Target partner Gmail address is required.');
      return;
    }
    if (!isValidGmail(cleanEmail)) {
      setValidationError(GMAIL_ERROR_MESSAGE);
      return;
    }

    onAddContact({
      recipientIdentifier: cleanEmail,
      name: cleanName,
      behavioralInstructions: 'Encrypted Enclave Contact',
      sampleStyle: partnerWritingStyle.trim() || 'Everyday casual chat style',
    });

    setIsNewChatModalOpen(false);
    setTargetPartnerEmail('');
    setPartnerDisplayName('');
  };

  // Quick select an existing registered Gmail peer
  const handleQuickSelectPeer = (peerEmail: string, peerName?: string) => {
    if (!isValidGmail(peerEmail)) return;
    onAddContact({
      recipientIdentifier: peerEmail,
      name: peerName || peerEmail.split('@')[0],
      behavioralInstructions: 'Direct Peer Enclave',
      sampleStyle: 'Everyday natural banter',
    });
    setIsNewChatModalOpen(false);
  };

  const filteredThreads = threads.filter(thread => {
    const search = searchQuery.toLowerCase();
    const nameMatch = thread.contactName.toLowerCase().includes(search);
    const emailMatch = (thread.recipient_email || thread.recipientIdentifier || '').toLowerCase().includes(search);
    const lastMsgMatch = thread.lastMessage.toLowerCase().includes(search);
    return nameMatch || emailMatch || lastMsgMatch;
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-[#07090e] text-slate-100 overflow-hidden font-sans select-none">
      {/* Top Application Header */}
      <header className="h-16 border-b border-[#151c2c] px-4 sm:px-6 flex items-center justify-between bg-[#0b0e17]/90 backdrop-blur-md shrink-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.15)]">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-bold text-white tracking-tight">
                shh<span className="text-cyan-400 animate-pulse">..</span>
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 font-medium">
                ENCRYPTED ENCLAVE
              </span>
            </div>
            <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>Session: <strong className="text-zinc-200">{userProfile?.displayName || userProfile?.username || 'Operator'}</strong></span>
              <span className="text-zinc-500">({userProfile?.email || 'operator@gmail.com'})</span>
            </div>
          </div>
        </div>

        {/* Global Toolbar Actions */}
        <div className="flex items-center gap-2">
          {/* Network Inspector Trigger */}
          <button
            onClick={onOpenNetworkInspector}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111726] hover:bg-[#182136] border border-[#202b42] text-xs text-zinc-300 hover:text-white transition-colors"
            title="Inspect Realtime Sync Stream"
          >
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span className="font-mono text-[11px]">Sync Stream</span>
          </button>

          {/* Persona Stegano Engine Config */}
          <button
            onClick={onOpenPersonaConfig}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111726] hover:bg-[#182136] border border-[#202b42] text-xs text-zinc-300 hover:text-white transition-colors"
            title="Configure LLM Steganographic Camouflage"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline font-mono text-[11px]">Cover Engine</span>
          </button>

          {/* Lock Session Button */}
          <button
            onClick={onLockApp}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 hover:text-rose-200 text-xs font-semibold transition-all shadow-sm"
            title="Lock session and purge volatile RAM"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="font-mono text-[11px]">Lock Enclave</span>
          </button>
        </div>
      </header>

      {/* Main Chamber Body */}
      <div className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 flex flex-col min-h-0 overflow-y-auto">
        {/* Banner: High-Security Direct Chat Enclave */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-[#0c1424] via-[#09101d] to-[#070b14] border border-cyan-500/30 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Direct Secure Chat Enclave</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  REALTIME ACTIVE
                </span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                All outbound messages are automatically masked by serverless Gemini 3.8 Flash into mundane text. 
                Keystrokes can be concealed via the mechanical <span className="text-cyan-300 font-mono">#131824</span> canvas toggle.
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setValidationError(null);
              setIsNewChatModalOpen(true);
            }}
            className="px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-[#07090e] font-semibold text-xs rounded-xl shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>New Secure Conversation</span>
          </button>
        </div>

        {/* Search & Active Threads List Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wider font-mono">
              Active Secure Channels ({filteredThreads.length})
            </h3>
            <p className="text-[11px] text-zinc-500">Select any partner to mount the primary chat window</p>
          </div>

          {/* Search Filter Bar */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search partner or Gmail..."
              className="w-full pl-8 pr-3 py-1.5 bg-[#0b0e17] border border-[#1b2336] focus:border-cyan-500 rounded-lg text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Conversation Channels List */}
        <div className="space-y-2.5 flex-1 min-h-[220px]">
          {filteredThreads.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#0b0e17]/60 border border-[#171f30] text-center my-4">
              <div className="w-12 h-12 rounded-2xl bg-[#121927] border border-[#202b40] flex items-center justify-center text-zinc-500 mx-auto mb-3">
                <MessageSquare className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-semibold text-zinc-300">No active conversations</h4>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                Initialize your first secure steganographic channel by entering your partner&apos;s verified Gmail address.
              </p>
              <button
                onClick={() => setIsNewChatModalOpen(true)}
                className="mt-4 px-4 py-2 bg-[#141b2a] hover:bg-[#1b2438] border border-cyan-500/40 text-cyan-300 text-xs font-medium rounded-xl transition-colors inline-flex items-center gap-2"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Initialize Gmail Channel</span>
              </button>
            </div>
          ) : (
            filteredThreads.map(thread => {
              const partnerEmail = thread.recipient_email || thread.recipientIdentifier || 'contact@gmail.com';
              const initial = (thread.contactName || 'C').charAt(0).toUpperCase();

              return (
                <div
                  key={thread.id}
                  onClick={() => onSelectChat(thread)}
                  className="p-3.5 rounded-xl bg-[#0b0f19] hover:bg-[#101726] border border-[#182133] hover:border-cyan-500/40 transition-all cursor-pointer flex items-center justify-between gap-4 group shadow-sm"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-950/80 to-[#101626] border border-cyan-500/30 flex items-center justify-center font-bold text-sm text-cyan-300 shrink-0 group-hover:scale-105 transition-transform">
                      {initial}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-white group-hover:text-cyan-200 transition-colors truncate">
                          {thread.contactName}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#131b2c] border border-[#1f2c46] text-zinc-400 truncate">
                          {partnerEmail}
                        </span>
                      </div>

                      <div className="text-xs text-zinc-400 truncate mt-1 flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-cyan-400/80">Cover:</span>
                        <span className="truncate italic text-zinc-300">{thread.lastMessage || 'Channel active'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <span className="text-[10px] font-mono text-zinc-500 block">
                        {thread.lastTimestamp || 'Now'}
                      </span>
                      {thread.unreadCount > 0 && (
                        <span className="inline-block mt-1 px-1.5 py-0.5 rounded-full bg-cyan-500 text-[#07090e] font-mono text-[9px] font-bold">
                          {thread.unreadCount} NEW
                        </span>
                      )}
                    </div>

                    <ArrowRight className="w-4 h-4 text-zinc-600 group-hover:text-cyan-400 group-hover:translate-x-1 transition-all" />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Quick Registered Gmail Peers Section */}
        {registeredUsers.length > 0 && (
          <div className="mt-8 pt-6 border-t border-[#151c2c]">
            <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider font-mono mb-3 flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              <span>Registered Network Peers ({registeredUsers.length})</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {registeredUsers.map(peer => (
                <button
                  key={peer.email}
                  type="button"
                  onClick={() => handleQuickSelectPeer(peer.email, peer.username)}
                  className="p-3 rounded-xl bg-[#0a0e17] hover:bg-[#111827] border border-[#162033] hover:border-cyan-500/40 text-left transition-all flex items-center justify-between group"
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="text-xs font-semibold text-zinc-200 group-hover:text-cyan-300 transition-colors truncate">
                      {peer.username || peer.email.split('@')[0]}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 truncate">
                      {peer.email}
                    </div>
                  </div>
                  <span className="px-2 py-1 bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 font-mono text-[10px] rounded-lg group-hover:bg-cyan-500 group-hover:text-black transition-colors shrink-0">
                    Connect
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MODAL: Start New Secure Conversation */}
      {isNewChatModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-[#0b0f19] border border-[#1e283d] rounded-2xl p-6 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-500 to-transparent" />

            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Initialize Secure Channel</h3>
                  <p className="text-[11px] text-zinc-400">Target a validated Gmail address</p>
                </div>
              </div>

              <button
                onClick={() => setIsNewChatModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-[#141b2a] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* High-End Technical Error Message Layout */}
            {validationError && (
              <div className="mb-4 p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/50 text-rose-300 text-xs animate-fade-in shadow-[0_0_15px_rgba(244,63,94,0.15)]">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-rose-200 text-[11px] font-mono uppercase tracking-wider">
                      VALIDATION REJECTION
                    </div>
                    <div className="text-rose-200 text-xs leading-relaxed font-medium">
                      {validationError}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleStartConversationSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Target Partner Gmail Address <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-500">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    value={targetPartnerEmail}
                    onChange={(e) => setTargetPartnerEmail(e.target.value)}
                    placeholder="partner@gmail.com"
                    required
                    autoFocus
                    className="w-full pl-9 pr-24 py-2.5 bg-[#070a11] border border-[#1d273b] focus:border-cyan-500 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none transition-colors"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                      @gmail.com
                    </span>
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500 mt-1">
                  Must end in @gmail.com. Inbound Supabase Realtime will route by this address.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Display Pseudonym (Optional)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-500">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={partnerDisplayName}
                    onChange={(e) => setPartnerDisplayName(e.target.value)}
                    placeholder="e.g. Founder, Rahul, or Jordan"
                    className="w-full pl-9 pr-3 py-2.5 bg-[#070a11] border border-[#1d273b] focus:border-cyan-500 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  LLM Steganography Camouflage Style
                </label>
                <input
                  type="text"
                  value={partnerWritingStyle}
                  onChange={(e) => setPartnerWritingStyle(e.target.value)}
                  placeholder="e.g. College buddy texting about weekend plans"
                  className="w-full px-3 py-2.5 bg-[#070a11] border border-[#1d273b] focus:border-cyan-500 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none transition-colors"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsNewChatModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs text-zinc-400 hover:text-white hover:bg-[#141b2a] transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-[#07090e] font-semibold text-xs rounded-xl shadow transition-all flex items-center gap-1.5"
                >
                  <span>Mount Channel</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
