import React, { useState } from 'react';
import { 
  Users, 
  Send, 
  Lock, 
  Search, 
  GraduationCap, 
  MessageSquare, 
  ArrowLeft,
  CheckCheck,
  Paperclip,
  Smile
} from 'lucide-react';
import { StandardChatThread, StandardMessage } from '../types';
import { INITIAL_STANDARD_THREADS } from '../data/mockData';
import { standard_partition_text } from '../constants/partitionDescriptions';

interface StandardMessagingViewProps {
  onLockApp: () => void;
}

export const StandardMessagingView: React.FC<StandardMessagingViewProps> = ({ onLockApp }) => {
  const [threads, setThreads] = useState<StandardChatThread[]>(INITIAL_STANDARD_THREADS);
  const [selectedThreadId, setSelectedThreadId] = useState<string>(INITIAL_STANDARD_THREADS[0].id);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'school-group' | 'friends'>('all');

  const selectedThread = threads.find(t => t.id === selectedThreadId) || threads[0];

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !selectedThread) return;

    const newMsg: StandardMessage = {
      id: `std-m-${Date.now()}`,
      sender: 'user',
      senderName: 'You',
      text: inputText.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isUser: true,
    };

    setThreads(prev => prev.map(t => {
      if (t.id === selectedThread.id) {
        return {
          ...t,
          messages: [...t.messages, newMsg],
          lastMessage: `You: ${newMsg.text}`,
          lastTimestamp: newMsg.timestamp,
        };
      }
      return t;
    }));

    setInputText('');
  };

  const filteredThreads = threads.filter(t => {
    const matchSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        t.lastMessage.toLowerCase().includes(searchQuery.toLowerCase());
    const matchCat = categoryFilter === 'all' || t.category === categoryFilter;
    return matchSearch && matchCat;
  });

  return (
    <div className="h-screen w-screen flex flex-col bg-[#07090e] text-slate-100 select-none overflow-hidden font-sans">
      {/* Main Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Regular Chats & School Group Streams */}
        <div className={`w-full md:w-[380px] border-r border-[#151a26] flex flex-col bg-[#0b0e15] shrink-0 ${
          selectedThreadId ? 'hidden md:flex' : 'flex'
        }`}>
          {/* Header & Search */}
          <div className="p-3.5 border-b border-[#161c28] space-y-2.5 bg-[#0d1017]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-blue-400" />
                <span>Conversations</span>
              </h2>
              <button
                onClick={onLockApp}
                className="p-1.5 rounded-lg bg-[#161d2b] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 transition-colors"
                title="Lock"
              >
                <Lock className="w-4 h-4" />
              </button>
            </div>

            {/* Category Filter */}
            <div className="flex items-center gap-1 bg-[#10141e] p-0.5 rounded-lg border border-[#1b2232]">
              <button
                onClick={() => setCategoryFilter('all')}
                className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors ${
                  categoryFilter === 'all' ? 'bg-[#1c2436] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All Chats
              </button>
              <button
                onClick={() => setCategoryFilter('school-group')}
                className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors ${
                  categoryFilter === 'school-group' ? 'bg-[#1c2436] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                School Groups
              </button>
              <button
                onClick={() => setCategoryFilter('friends')}
                className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors ${
                  categoryFilter === 'friends' ? 'bg-[#1c2436] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Direct
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search school group streams or chats..."
                className="w-full pl-9 pr-3 py-1.5 bg-[#121622] border border-[#1f2638] rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500/50"
              />
            </div>
          </div>

          {/* Traditional Thread List */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#121622]">
            {filteredThreads.map((thread) => {
              const isSelected = selectedThreadId === thread.id;
              const isSchoolGroup = thread.category === 'school-group';

              return (
                <div
                  key={thread.id}
                  onClick={() => setSelectedThreadId(thread.id)}
                  className={`p-3.5 cursor-pointer transition-colors flex items-center gap-3 ${
                    isSelected ? 'bg-[#151c2a]' : 'hover:bg-[#0f131c]'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                    isSchoolGroup
                      ? 'bg-blue-950/70 border border-blue-800/50 text-blue-300'
                      : 'bg-[#1b2234] border border-[#29344e] text-zinc-300'
                  }`}>
                    {isSchoolGroup ? <Users className="w-4 h-4" /> : thread.title.charAt(0)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-xs text-white truncate">
                        {thread.title}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {thread.lastTimestamp}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-zinc-400 truncate">
                        {thread.lastMessage}
                      </p>
                      {thread.unreadCount > 0 && (
                        <span className="shrink-0 px-1.5 py-0.2 rounded-full bg-blue-500 text-white text-[10px] font-bold">
                          {thread.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Main Panel: Traditional Message List (Zero Context-Masking, Zero Hidden Layers) */}
        <div className={`flex-1 flex flex-col bg-[#07090e] ${
          !selectedThreadId ? 'hidden md:flex' : 'flex'
        }`}>
          {selectedThread ? (
            <>
              {/* Header */}
              <div className="h-16 border-b border-[#161c28] px-4 flex items-center justify-between bg-[#0a0d14] shrink-0">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSelectedThreadId('')}
                    className="md:hidden p-1.5 rounded-lg hover:bg-[#151926] text-zinc-400 hover:text-white"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <div className="w-9 h-9 rounded-full bg-blue-950/60 border border-blue-800/40 flex items-center justify-center font-bold text-xs text-blue-300">
                    {selectedThread.category === 'school-group' ? <Users className="w-4 h-4" /> : selectedThread.title.charAt(0)}
                  </div>

                  <div>
                    <h3 className="font-semibold text-xs text-white truncate max-w-sm">
                      {selectedThread.title}
                    </h3>
                    <p className="text-[10px] text-zinc-400">
                      {selectedThread.category === 'school-group'
                        ? `${selectedThread.participantsCount || 6} participants · School Group Stream`
                        : 'Active · Regular Chat'}
                    </p>
                  </div>
                </div>

                <div className="text-[11px] font-mono text-zinc-400 bg-[#121622] px-2.5 py-1 rounded border border-[#21293a]">
                  TRADITIONAL MESSAGING · OVER-THE-SHOULDER VISIBLE
                </div>
              </div>

              {/* Message List (Zero Steganography, Zero Micro-Gestures, Plain Text Only) */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="flex justify-center my-2">
                  <div className="px-3 py-1 rounded-full bg-[#10141e] border border-[#1b2232] text-[10px] font-mono text-zinc-400">
                    STANDARD STREAM // NO CONTEXT-MASKING // NO HIDDEN LAYERS
                  </div>
                </div>

                {selectedThread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.isUser ? 'items-end' : 'items-start'} my-2`}
                  >
                    <div className="flex items-center gap-1.5 px-1 mb-1 text-[10px] font-mono text-zinc-500">
                      <span>{m.senderName}</span>
                      <span>·</span>
                      <span>{m.timestamp}</span>
                    </div>

                    <div
                      className={`max-w-[85%] sm:max-w-[70%] rounded-2xl p-3.5 text-xs leading-relaxed ${
                        m.isUser
                          ? 'bg-blue-600/25 border border-blue-500/30 text-white'
                          : 'bg-[#121622] border border-[#202738] text-slate-200'
                      }`}
                    >
                      <p>{m.text}</p>
                    </div>

                    {m.isUser && (
                      <div className="flex items-center gap-1 px-1 mt-0.5 text-[10px] text-zinc-500">
                        <span>Delivered</span>
                        <CheckCheck className="w-3 h-3 text-blue-400" />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Regular Messaging Input Bar */}
              <div className="border-t border-[#161c28] p-3.5 bg-[#0a0d14] shrink-0">
                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={`Message ${selectedThread.title}...`}
                    className="flex-1 bg-[#121622] border border-[#1f2638] rounded-xl px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium rounded-xl transition-colors flex items-center gap-1.5"
                  >
                    <span>Send</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-zinc-500 text-xs">
              Select a chat thread or school group to view messages.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
