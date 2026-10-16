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
  Radio, 
  Lock, 
  ShieldCheck, 
  ExternalLink,
  Sparkles,
  Info
} from 'lucide-react';
import { ChatThread, PersonaConfig } from '../types';

interface DashboardProps {
  threads: ChatThread[];
  selectedChatId: string | null;
  onSelectChat: (thread: ChatThread) => void;
  onOpenPersonaConfig: () => void;
  onOpenNetworkInspector: () => void;
  onOpenApiKeyGuide: () => void;
  onLockApp: () => void;
  persona: PersonaConfig;
  geminiConfigured: boolean;
}

export const Dashboard: React.FC<DashboardProps> = ({
  threads,
  selectedChatId,
  onSelectChat,
  onOpenPersonaConfig,
  onOpenNetworkInspector,
  onOpenApiKeyGuide,
  onLockApp,
  persona,
  geminiConfigured,
}) => {
  const [activeTab, setActiveTab] = useState<'chats' | 'calls' | 'archive' | 'profile'>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'direct' | 'work' | 'groups'>('all');
  const [selectedThreadIds, setSelectedThreadIds] = useState<string[]>([]);
  const [showDecoyListingModal, setShowDecoyListingModal] = useState(false);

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
      // As requested: "Clicking a prominent 'Select All' button on this dashboard displays the standard, harmless decoy chat listings."
      setShowDecoyListingModal(true);
    }
  };

  const handleToggleThreadSelection = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSelectedThreadIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex flex-col h-full bg-[#090b10] text-slate-100 select-none">
      {/* Top Application Bar */}
      <div className="h-14 border-b border-[#1b1f2b] px-4 flex items-center justify-between bg-[#0c0e14]/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/30 flex items-center justify-center font-mono font-bold text-xs text-cyan-300">
            MC
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm tracking-tight text-white">Mchat</span>
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                ONLINE
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">{threads.length} conversations</p>
          </div>
        </div>

        {/* Global Toolbar Actions */}
        <div className="flex items-center gap-2">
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

          {/* Prominent "Select All" Button (Requirement #1) */}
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
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#1c2334] text-cyan-300">
                {selectedThreadIds.length > 0 ? `${selectedThreadIds.length}/${threads.length}` : `${threads.length}`}
              </span>
            </button>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations, contacts, or logs..."
              className="w-full bg-[#11141c] border border-[#1d2230] rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-500/50"
            />
          </div>

          {/* Category Chips */}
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

      {/* Thread List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#131620]">
        {filteredThreads.map((thread) => {
          const isSelected = selectedThreadIds.includes(thread.id);
          const isActive = selectedChatId === thread.id;

          return (
            <div
              key={thread.id}
              onClick={() => onSelectChat(thread)}
              className={`group flex items-center gap-3.5 px-4 py-3.5 cursor-pointer transition-colors relative ${
                isActive
                  ? 'bg-[#141926]'
                  : 'hover:bg-[#0f121a]'
              }`}
            >
              {/* Checkbox for batch select */}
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

              {/* Avatar */}
              <div className="relative">
                <div className="w-11 h-11 rounded-full flex items-center justify-center font-medium text-sm border bg-[#161a25] border-[#242b3b] text-zinc-300">
                  {thread.contactName.charAt(0)}
                </div>
              </div>

              {/* Thread Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="font-semibold text-sm text-white truncate">
                      {thread.contactName}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500 shrink-0">
                    {thread.lastTimestamp}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-zinc-400 truncate">
                    {thread.lastMessage}
                  </p>
                  {thread.unreadCount > 0 && (
                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-cyan-500 text-[#090b10] text-[11px] font-bold">
                      {thread.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {filteredThreads.length === 0 && (
          <div className="p-8 text-center text-zinc-500 text-xs">
            No matching threads found in the active workspace.
          </div>
        )}
      </div>

      {/* Decoy Listings Modal triggered by "Select All" (Requirement #1) */}
      {showDecoyListingModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0f121a] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-4 border-b border-[#1c2232] flex items-center justify-between bg-[#131722]">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-cyan-400" />
                <div>
                  <h3 className="font-semibold text-sm text-white">All Conversations ({threads.length})</h3>
                  <p className="text-[11px] text-zinc-400">Quickly select or navigate between active conversation threads</p>
                </div>
              </div>
              <button
                onClick={() => setShowDecoyListingModal(false)}
                className="text-xs px-3 py-1 rounded bg-[#1c2234] hover:bg-[#252c42] text-zinc-300"
              >
                Close
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1 text-xs">
              <div className="space-y-2">
                {threads.map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-[#141824] border border-[#202738] flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-white">{t.contactName}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1b2132] text-zinc-400">
                          {t.category.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-zinc-400 italic">"{t.lastMessage}"</p>
                    </div>

                    <button
                      onClick={() => {
                        setShowDecoyListingModal(false);
                        onSelectChat(t);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1f2638] hover:bg-cyan-500/20 hover:text-cyan-300 border border-[#2b354e] text-xs font-medium text-white transition-all flex items-center gap-1"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 border-t border-[#1c2232] bg-[#11141e] flex items-center justify-between text-[11px] text-zinc-500 font-mono">
              <span>{threads.length} CHATS ARCHIVED</span>
              <button
                onClick={() => {
                  setSelectedThreadIds([]);
                  setShowDecoyListingModal(false);
                }}
                className="text-zinc-400 hover:text-white"
              >
                Clear Selection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
