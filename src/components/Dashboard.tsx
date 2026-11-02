import React, { useState } from 'react';
import { 
  Search, 
  CheckSquare, 
  Square, 
  MessageSquare, 
  Phone, 
  Archive, 
  User, 
  Sliders, 
  Lock, 
  ShieldCheck, 
  ShieldAlert,
  Plus,
  Settings,
  X,
  Sparkles,
  Check,
  Radio,
  ExternalLink,
  Ban,
  ChevronDown,
  ChevronUp,
  UserCheck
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
  onUpdatePartitions?: (includeDecoy: boolean, includeStandard: boolean) => void;
  onSwitchUser?: (newUser: UserProfile) => void;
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
  onUpdatePartitions,
  onSwitchUser,
  blockedUsers = [],
  onUnblockUser,
}) => {
  const [activeTab, setActiveTab] = useState<'chats' | 'calls' | 'archive' | 'profile'>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'direct' | 'work' | 'groups'>('all');
  const [selectedThreadIds, setSelectedThreadIds] = useState<string[]>([]);
  const [showDecoyListingModal, setShowDecoyListingModal] = useState(false);

  // Add Contact Modal State (Recipient Username/Email + Masking Cover Profile)
  const [isAddContactOpen, setIsAddContactOpen] = useState(false);
  const [recipientIdentifier, setRecipientIdentifier] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);
  const [newContactName, setNewContactName] = useState('Alex');
  const [newBehavioralInstructions, setNewBehavioralInstructions] = useState('Casual everyday friend, talks about work, coffee, and weekend sports');
  const [newSampleStyle, setNewSampleStyle] = useState('Hey, did you catch the game earlier? Free for a quick coffee?');
  const [registeredUsers, setRegisteredUsers] = useState<Array<{ username: string; email: string }>>([]);
  const [selectedPreset, setSelectedPreset] = useState<'casual' | 'study' | 'work' | 'custom'>('casual');

  // Load registered users from subs table when modal opens
  React.useEffect(() => {
    if (isAddContactOpen) {
      setContactError(null);
      fetch('/api/subs/list')
        .then(res => res.json())
        .then(data => {
          if (data.users && Array.isArray(data.users)) {
            setRegisteredUsers(data.users);
          }
        })
        .catch(() => {});
    }
  }, [isAddContactOpen]);

  // Settings / Partition Traits Modal State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [decoyEnabled, setDecoyEnabled] = useState(userProfile?.includeDecoyPartition !== false);
  const [standardEnabled, setStandardEnabled] = useState(userProfile?.includeStandardPartition !== false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const presets = [
    {
      id: 'casual' as const,
      name: 'Casual Friend',
      fakeName: 'Alex',
      instructions: 'Casual everyday friend, talks about sports, coffee, and weekend road trips',
      sample: 'Hey, did you catch the match highlights? Free for a quick coffee later?',
    },
    {
      id: 'study' as const,
      name: 'Study Partner',
      fakeName: 'Jordan',
      instructions: 'Campus study partner, talks about assignments, lectures, and exams',
      sample: 'Did you review those slide notes for tomorrow? Meeting at the library after lunch?',
    },
    {
      id: 'work' as const,
      name: 'Colleague',
      fakeName: 'Taylor',
      instructions: 'Tech colleague texting style, brief notes on code reviews and sync times',
      sample: 'Quick heads up: the design sync is moved to 3:30 PM. Let me know if that works.',
    },
  ];

  const handleApplyPreset = (p: typeof presets[0]) => {
    setSelectedPreset(p.id);
    setNewContactName(p.fakeName);
    setNewBehavioralInstructions(p.instructions);
    setNewSampleStyle(p.sample);
  };

  const filteredThreads = threads.filter(thread => {
    const matchesSearch = thread.contactName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          thread.lastMessage.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = filterCategory === 'all' || thread.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  const allSelected = threads.length > 0 && selectedThreadIds.length === threads.length;

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectedThreadIds([]);
    } else {
      setSelectedThreadIds(threads.map(t => t.id));
      setShowDecoyListingModal(true);
    }
  };

  const handleToggleThreadSelection = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSelectedThreadIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const [showAdvancedDisguise, setShowAdvancedDisguise] = useState(false);

  const handleCreateContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    const cleanId = recipientIdentifier.trim().toLowerCase();
    if (!cleanId) return;

    // Mandate Gmail-Only Registration & Targeting
    if (!isValidGmail(cleanId)) {
      setContactError(GMAIL_ERROR_MESSAGE);
      return;
    }

    // A user can simply type their Gmail address to start chatting
    const derivedName = (newContactName.trim() && newContactName.trim() !== 'Alex')
      ? newContactName.trim()
      : cleanId.split('@')[0];

    onAddContact({
      recipientIdentifier: cleanId,
      name: derivedName,
      behavioralInstructions: newBehavioralInstructions.trim() || 'Casual everyday friend, talks about work, coffee, and weekend sports',
      sampleStyle: newSampleStyle.trim() || 'Hey, did you catch the game earlier? Free for a quick coffee?',
    });

    setRecipientIdentifier('');
    setContactError(null);
    setNewContactName('Alex');
    setNewBehavioralInstructions('');
    setNewSampleStyle('');
    setShowAdvancedDisguise(false);
    setIsAddContactOpen(false);
  };

  const handleSavePartitionTraits = () => {
    onUpdatePartitions?.(decoyEnabled, standardEnabled);
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2000);
  };

  return (
    <div className="flex flex-col h-full bg-[#090b10] text-slate-100 select-none relative">
      {/* Top Application Bar */}
      <div className="h-14 border-b border-[#1b1f2b] px-4 flex items-center justify-between bg-[#0c0e14]/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/30 flex items-center justify-center font-mono font-bold text-xs text-cyan-300">
            MC
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm tracking-tight text-white">Mchat Enclave</span>
              <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/20">
                SECURE
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">{threads.length} conversations</p>
          </div>
        </div>

        {/* Global Toolbar Actions */}
        <div className="flex items-center gap-2">
          {/* Prominent "Add Contact" / "Start New Thread" Button in Header */}
          <button
            onClick={() => setIsAddContactOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-medium transition-all shadow-sm"
            title="Add Contact / Start New Thread"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Contact</span>
          </button>

          {/* App Settings Header Layout: Update partition environment traits */}
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="p-2 rounded-lg bg-[#121520] hover:bg-[#1a2030] border border-[#1f2536] text-zinc-400 hover:text-white transition-colors"
            title="Partition Settings & Traits"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Lock App */}
          <button
            onClick={onLockApp}
            className="p-2 rounded-lg bg-[#121520] hover:bg-rose-500/20 border border-[#1f2536] hover:border-rose-500/30 text-zinc-400 hover:text-rose-300 transition-colors"
            title="Lock Session"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Tab Bar & Search Strip */}
      <div className="p-3 border-b border-[#171a24] bg-[#0a0c12] space-y-2.5 shrink-0">
        {/* Navigation Tabs */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1 bg-[#10131c] p-1 rounded-lg border border-[#1b202e]">
            <button
              onClick={() => setActiveTab('chats')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                activeTab === 'chats'
                  ? 'bg-[#1b2132] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chats</span>
            </button>
            <button
              onClick={() => setActiveTab('calls')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                activeTab === 'calls'
                  ? 'bg-[#1b2132] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Calls</span>
            </button>
            <button
              onClick={() => setActiveTab('archive')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                activeTab === 'archive'
                  ? 'bg-[#1b2132] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archive</span>
            </button>
            <button
              onClick={() => setActiveTab('profile')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                activeTab === 'profile'
                  ? 'bg-[#1b2132] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Profile</span>
            </button>
          </div>

          {/* Select All Button */}
          {threads.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleSelectAll}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                  allSelected
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-[0_0_12px_rgba(6,182,212,0.15)]'
                    : 'bg-[#121622] text-zinc-300 border-[#222a3d] hover:bg-[#181d2c] hover:border-cyan-500/30 hover:text-white'
                }`}
                title="Select all threads to inspect standard harmless decoy chat listings"
              >
                {allSelected ? (
                  <CheckSquare className="w-4 h-4 text-cyan-400" />
                ) : (
                  <Square className="w-4 h-4 text-zinc-400" />
                )}
                <span className="font-semibold">Select All</span>
              </button>
            </div>
          )}
        </div>

        {/* Search & Category Filter */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full bg-[#11141c] border border-[#1d2230] rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-500/50"
            />
          </div>

          <div className="flex items-center gap-1 bg-[#10131c] p-0.5 rounded-lg border border-[#1c2230]">
            {(['all', 'direct', 'work', 'groups'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCategory(cat)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded capitalize transition-colors ${
                  filterCategory === cat
                    ? 'bg-[#1e2436] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Thread List or Empty Chamber State */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#131620]">
        {filteredThreads.length === 0 ? (
          searchQuery.trim() ? (
            <div className="flex flex-col items-center justify-center p-8 text-center my-auto space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#121622] border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-xl">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-xs">
                <h3 className="font-semibold text-sm text-white">No active thread for "{searchQuery}"</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Start an instant real-time conversation directly with this recipient email.
                </p>
              </div>
              <button
                onClick={() => {
                  const clean = searchQuery.trim().toLowerCase();
                  if (!isValidGmail(clean)) {
                    setRecipientIdentifier(clean);
                    setContactError(GMAIL_ERROR_MESSAGE);
                    setIsAddContactOpen(true);
                    return;
                  }
                  onAddContact({
                    recipientIdentifier: clean,
                    name: clean.split('@')[0],
                    behavioralInstructions: 'Direct Contact · Real-Time Network',
                    sampleStyle: 'Hey, are you free for a quick chat?'
                  });
                  setSearchQuery('');
                }}
                className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Instant Message {searchQuery}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-8 text-center my-auto space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#121622] border border-[#1f2638] flex items-center justify-center text-cyan-400 shadow-xl">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-xs">
                <h3 className="font-semibold text-sm text-white">Secure Enclave Initialized</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Initial chamber state is empty. Start a new steganographic thread to begin masked messaging.
                </p>
              </div>
              <button
                onClick={() => setIsAddContactOpen(true)}
                className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold text-xs rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Contact / Start Thread</span>
              </button>
            </div>
          )
        ) : (
          filteredThreads.map((thread) => {
            const isSelected = selectedThreadIds.includes(thread.id);
            const isActive = selectedChatId === thread.id;

            return (
              <div
                key={thread.id}
                onClick={() => onSelectChat(thread)}
                className={`group flex items-center gap-3.5 px-4 py-3.5 cursor-pointer transition-colors relative ${
                  isActive ? 'bg-[#141926]' : 'hover:bg-[#0f121a]'
                }`}
              >
                {selectedThreadIds.length > 0 && (
                  <button
                    onClick={(e) => handleToggleThreadSelection(e, thread.id)}
                    className="text-zinc-500 hover:text-cyan-400 transition-colors p-0.5"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-4 h-4 text-cyan-400" />
                    ) : (
                      <Square className="w-4 h-4 group-hover:text-zinc-400" />
                    )}
                  </button>
                )}

                <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs bg-[#171c2a] border border-[#232b3e] text-zinc-300 shrink-0">
                  {thread.contactName.charAt(0)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-xs text-white truncate">{thread.contactName}</span>
                    <span className="text-[10px] font-mono text-zinc-500">{thread.lastTimestamp}</span>
                  </div>
                  <p className="text-xs text-zinc-400 truncate">{thread.lastMessage || 'Encrypted cover active'}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Prominent Floating Action Button (FAB) for Add Contact */}
      <div className="absolute bottom-5 right-5 z-20">
        <button
          onClick={() => {
            setContactError(null);
            setIsAddContactOpen(true);
          }}
          className="w-12 h-12 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black flex items-center justify-center shadow-2xl transition-transform hover:scale-110 active:scale-95 border border-cyan-400/50"
          title="Add Contact / Start New Thread"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>
      </div>

      {/* Add Contact Modal inside Secure Enclave (Prompting masking parameters) */}
      {isAddContactOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0d1017] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fade-in text-left">
            <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#111520]">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-cyan-400" />
                <h3 className="font-semibold text-sm text-white">Start a New Chat</h3>
              </div>
              <button
                onClick={() => {
                  setContactError(null);
                  setIsAddContactOpen(false);
                }}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a2132] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateContactSubmit} className="p-5 space-y-4 text-xs">
              {/* Technical Error Message Layout */}
              {contactError && (
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-rose-950/40 via-[#181119] to-rose-950/30 border border-rose-500/50 shadow-[0_0_20px_rgba(244,63,94,0.18)] text-left animate-in fade-in slide-in-from-top-1 duration-200">
                  <div className="flex items-start gap-3">
                    <div className="p-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-400 mt-0.5 shrink-0">
                      <ShieldAlert className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-rose-400 font-bold">
                        <span>Partition Protocol Security Alert</span>
                        <span className="px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 text-[9px] border border-rose-500/30">
                          GMAIL-ONLY-ENCLAVE
                        </span>
                      </div>
                      <p className="text-xs text-rose-200 mt-1 font-mono leading-relaxed">
                        {contactError}
                      </p>
                      <div className="mt-2 pt-2 border-t border-rose-500/20 flex items-center justify-between text-[10px] font-mono text-zinc-400">
                        <span className="text-zinc-500">Allowed Domain:</span>
                        <span className="text-cyan-300 bg-cyan-950/50 px-1.5 py-0.5 rounded border border-cyan-500/30 font-semibold">@gmail.com</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Recipient User Email (Used strictly for delivery routing) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-mono text-cyan-300 uppercase tracking-wider">
                    Recipient Gmail Address *
                  </label>
                  <span className="text-[10px] font-mono text-zinc-500">Gmail Gateway</span>
                </div>
                <input
                  type="email"
                  required
                  autoFocus
                  value={recipientIdentifier}
                  onChange={(e) => {
                    setRecipientIdentifier(e.target.value);
                    if (contactError) setContactError(null);
                  }}
                  placeholder="e.g. founder@gmail.com, operator@gmail.com, or user@gmail.com"
                  className="w-full px-3.5 py-2.5 bg-[#121622] border border-[#222a3d] focus:border-cyan-500/60 rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none"
                />

                <p className="text-[11px] text-zinc-400 leading-relaxed font-mono">
                  Enter the Gmail address of the person you want to chat with. Only verified <code className="text-cyan-300">@gmail.com</code> accounts are permitted.
                </p>

                {/* Registered Network Users Quick Pill selector */}
                {registeredUsers.length > 0 && (
                  <div className="pt-1">
                    <span className="text-[10px] text-zinc-500 font-mono">Quick-Select Registered Accounts:</span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {registeredUsers
                        .map(u => {
                          const rawEmail = u.email || `${u.username}@gmail.com`;
                          return rawEmail.toLowerCase().endsWith('@gmail.com') ? rawEmail.toLowerCase() : `${rawEmail.split('@')[0]}@gmail.com`;
                        })
                        .filter(isValidGmail)
                        .slice(0, 8)
                        .map((targetEmail) => (
                          <button
                            key={targetEmail}
                            type="button"
                            onClick={() => {
                              setRecipientIdentifier(targetEmail);
                              if (contactError) setContactError(null);
                            }}
                            className={`px-2 py-0.5 text-[10px] rounded-md font-mono border transition-all ${
                              recipientIdentifier.toLowerCase() === targetEmail.toLowerCase()
                                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                                : 'bg-[#10141f] text-zinc-400 border-[#1f2738] hover:text-white'
                            }`}
                          >
                            {targetEmail}
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Collapsible: Custom Cover Disguise */}
              <div className="pt-2 border-t border-[#1b2234]">
                <button
                  type="button"
                  onClick={() => setShowAdvancedDisguise(!showAdvancedDisguise)}
                  className="flex items-center justify-between w-full py-1 text-zinc-400 hover:text-white transition-colors text-[11px] font-mono"
                >
                  <span>Optional: Customize Steganographic Cover Disguise</span>
                  {showAdvancedDisguise ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {showAdvancedDisguise && (
                  <div className="pt-3 space-y-3">
                    {/* Quick Presets */}
                    <div className="grid grid-cols-3 gap-2">
                      {presets.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleApplyPreset(p)}
                          className={`p-2 rounded-xl text-left border transition-all ${
                            selectedPreset === p.id
                              ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                              : 'bg-[#121622] border-[#202738] text-zinc-400 hover:text-white hover:bg-[#181d2c]'
                          }`}
                        >
                          <div className="font-semibold text-[11px]">{p.name}</div>
                          <div className="text-[10px] text-zinc-500 truncate">{p.fakeName}</div>
                        </button>
                      ))}
                    </div>

                    <div>
                      <label className="block text-[11px] font-mono text-zinc-300 uppercase tracking-wider mb-1">
                        Fake Username / Display Name (Displayed in UI)
                      </label>
                      <input
                        type="text"
                        value={newContactName}
                        onChange={(e) => {
                          setNewContactName(e.target.value);
                          setSelectedPreset('custom');
                        }}
                        placeholder="e.g. Alex, Maya, Study Partner"
                        className="w-full px-3.5 py-2.5 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-cyan-500/60"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-mono text-zinc-300 uppercase tracking-wider mb-1">
                        Behavioral Instructions & Tone
                      </label>
                      <textarea
                        rows={2}
                        value={newBehavioralInstructions}
                        onChange={(e) => {
                          setNewBehavioralInstructions(e.target.value);
                          setSelectedPreset('custom');
                        }}
                        placeholder="e.g. College sports buddy, writes concisely with casual everyday slang"
                        className="w-full px-3.5 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-cyan-500/60"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#1b2234]">
                <button
                  type="button"
                  onClick={() => setIsAddContactOpen(false)}
                  className="px-3.5 py-2 bg-[#141926] hover:bg-[#1a2132] text-zinc-400 hover:text-white rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold rounded-xl shadow-lg transition-all flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Start Chatting</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* App Settings Modal (Update Partition Traits & Blocked Users) */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0d1017] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fade-in text-left max-h-[90vh]">
            <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#111520] shrink-0">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-cyan-400" />
                <h3 className="font-semibold text-sm text-white">App Settings</h3>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a2132] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <p className="text-[11px] text-zinc-400">
                Update your permanent user partition traits. Disabled partitions will be safely blocked during gateway authentication.
              </p>

              <div className="space-y-3">
                <label 
                  onClick={() => setDecoyEnabled(!decoyEnabled)}
                  className="flex items-start gap-3 p-3 rounded-xl bg-[#121622] border border-[#202738] hover:border-zinc-600 transition-colors cursor-pointer"
                >
                  <div className="mt-0.5 text-cyan-400">
                    {decoyEnabled ? <CheckSquare className="w-4 h-4 text-cyan-400" /> : <Square className="w-4 h-4 text-zinc-500" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-white">Include Decoy Chat Partition</div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Duress gateway and prompt-generated decoy rows.</p>
                  </div>
                </label>

                <label 
                  onClick={() => setStandardEnabled(!standardEnabled)}
                  className="flex items-start gap-3 p-3 rounded-xl bg-[#121622] border border-[#202738] hover:border-zinc-600 transition-colors cursor-pointer"
                >
                  <div className="mt-0.5 text-cyan-400">
                    {standardEnabled ? <CheckSquare className="w-4 h-4 text-cyan-400" /> : <Square className="w-4 h-4 text-zinc-500" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-white">Include Standard Chat Partition</div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Plain traditional messaging with zero context masking.</p>
                  </div>
                </label>
              </div>

              {/* Permanently Blocked Accounts Section */}
              <div className="pt-3 border-t border-[#1b2234]">
                <div className="flex items-center gap-1.5 text-rose-400 mb-2">
                  <Ban className="w-3.5 h-3.5" />
                  <span className="font-semibold text-xs text-white">Permanently Blocked Accounts</span>
                </div>
                {blockedUsers.length === 0 ? (
                  <p className="text-[11px] text-zinc-500">No accounts are currently blocked.</p>
                ) : (
                  <div className="space-y-1.5">
                    {blockedUsers.map((u) => (
                      <div key={u} className="flex items-center justify-between p-2 rounded-lg bg-[#11141c] border border-[#1e2436]">
                        <span className="font-mono text-zinc-300 text-[11px]">@{u}</span>
                        {onUnblockUser && (
                          <button
                            type="button"
                            onClick={() => onUnblockUser(u)}
                            className="px-2 py-0.5 text-[10px] rounded bg-[#182030] hover:bg-emerald-500/20 text-zinc-400 hover:text-emerald-300 border border-[#242e44] transition-colors"
                          >
                            Unblock
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {settingsSaved && (
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>Settings updated successfully.</span>
                </div>
              )}
            </div>

            <div className="p-4 flex items-center justify-end gap-2 border-t border-[#1b2234] bg-[#111520] shrink-0">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="px-3.5 py-2 bg-[#141926] hover:bg-[#1a2132] text-zinc-400 hover:text-white rounded-xl transition-colors text-xs"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSavePartitionTraits}
                className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-semibold rounded-xl shadow transition-all text-xs"
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
