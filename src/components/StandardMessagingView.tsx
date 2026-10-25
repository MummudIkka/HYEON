import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Send, 
  Lock, 
  Search, 
  GraduationCap, 
  MessageSquare, 
  ArrowLeft,
  CheckCheck,
  Plus,
  X,
  Smile,
  Heart,
  ThumbsUp,
  UserCheck,
  Terminal,
  Radio,
  Sparkles,
  Wifi
} from 'lucide-react';
import { StandardChatThread, StandardMessage } from '../types';
import { INITIAL_STANDARD_THREADS } from '../data/mockData';
import { sendPuterRoomMessage, subscribePuterRoom, formatPuterRoomKey } from '../services/puterService';
import { supabase } from '../services/supabaseClient';

interface StandardMessagingViewProps {
  onLockApp: () => void;
  currentUser?: string;
}

export const StandardMessagingView: React.FC<StandardMessagingViewProps> = ({ 
  onLockApp,
  currentUser = 'operator'
}) => {
  // Target Username Collection Gate: Explicitly blocks view container until user inputs Target Username
  const [targetUsername, setTargetUsername] = useState<string>('');
  const [isTargetGateOpen, setIsTargetGateOpen] = useState<boolean>(true);
  const [targetInput, setTargetInput] = useState<string>('');
  const [gateError, setGateError] = useState<string | null>(null);

  const [threads, setThreads] = useState<StandardChatThread[]>(INITIAL_STANDARD_THREADS);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    INITIAL_STANDARD_THREADS.length > 0 ? INITIAL_STANDARD_THREADS[0].id : null
  );
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'school-group' | 'friends'>('all');

  // Add Contact Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'school-group' | 'friends' | 'study'>('school-group');
  const [firstMessage, setFirstMessage] = useState('');

  // Handle Target Username Gate Submission
  const handleTargetGateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTarget = targetInput.trim().toLowerCase();
    if (!cleanTarget) {
      setGateError('Please enter a target account username (e.g. founder or operator)');
      return;
    }
    setTargetUsername(cleanTarget);
    setIsTargetGateOpen(false);
    setGateError(null);

    // Create or select direct thread for this target username
    const existingThread = threads.find(t => t.title.toLowerCase().includes(cleanTarget));
    if (existingThread) {
      setSelectedThreadId(existingThread.id);
    } else {
      const directThread: StandardChatThread = {
        id: `std-direct-${cleanTarget}`,
        title: cleanTarget,
        category: 'friends',
        participantsCount: 2,
        lastMessage: 'Puter.js direct channel connected',
        lastTimestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        unreadCount: 0,
        messages: [],
      };
      setThreads(prev => [directThread, ...prev]);
      setSelectedThreadId(directThread.id);
    }
  };

  // Puter.js Global State Listener on active shared room key
  useEffect(() => {
    if (!targetUsername) return;

    const cleanup = subscribePuterRoom(currentUser, targetUsername, (incoming) => {
      // Check if sender is permanently blocked
      try {
        const blocked: string[] = JSON.parse(localStorage.getItem('mchat_blocked_users') || '[]');
        if (blocked.includes(incoming.sender.toLowerCase())) {
          return;
        }
      } catch {}

      // If received message from the other participant
      if (incoming.sender.toLowerCase() !== currentUser.toLowerCase()) {
        const incomingText = incoming.text || incoming.coverText || incoming.truePayload || '';
        const incomingMsg: StandardMessage = {
          id: incoming.id,
          sender: incoming.sender,
          senderName: incoming.sender,
          text: incomingText,
          timestamp: incoming.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isUser: false,
        };

        setThreads(prev => prev.map(t => {
          if (t.id === `std-direct-${targetUsername}` || t.title.toLowerCase() === targetUsername.toLowerCase() || t.id === selectedThreadId) {
            // avoid duplicates
            if (t.messages.some(m => m.id === incomingMsg.id)) return t;
            return {
              ...t,
              messages: [...t.messages, incomingMsg],
              lastMessage: `${incoming.sender}: ${incomingText}`,
              lastTimestamp: incomingMsg.timestamp,
            };
          }
          return t;
        }));
      }
    });

    // Active Supabase Realtime channel listener for standard chat partition
    const channel = supabase
      .channel('public_room')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const row = payload?.new;
        if (!row) return;

        const sender = String(row.sender_name || row.sender || row.sender_email || '').toLowerCase();
        const receiver = String(row.recipient_email || row.receiver || '').toLowerCase();
        const myName = currentUser.toLowerCase();

        // Only process if intended for current user and sent by target or other user
        if ((receiver === myName || receiver === targetUsername.toLowerCase()) && sender !== myName) {
          const incomingText = row.cover_message !== undefined ? row.cover_message : (row.secret_payload || row.text || '');
          const incomingMsg: StandardMessage = {
            id: row.id || `std-sb-${Date.now()}`,
            sender: row.sender_name || sender,
            senderName: row.sender_name || sender,
            text: incomingText,
            timestamp: row.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isUser: false,
          };

          setThreads(prev => prev.map(t => {
            if (t.id === `std-direct-${targetUsername}` || t.title.toLowerCase() === sender || t.id === selectedThreadId) {
              if (t.messages.some(m => m.id === incomingMsg.id)) return t;
              return {
                ...t,
                messages: [...t.messages, incomingMsg],
                lastMessage: `${incomingMsg.senderName}: ${incomingText}`,
                lastTimestamp: incomingMsg.timestamp,
              };
            }
            return t;
          }));
        }
      })
      .subscribe();

    return () => {
      cleanup();
      channel.unsubscribe();
    };
  }, [currentUser, targetUsername, selectedThreadId]);

  const selectedThread = threads.find(t => t.id === selectedThreadId) || null;

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !selectedThread) return;

    const textPayload = inputText.trim();
    setInputText('');

    const newMsg: StandardMessage = {
      id: `std-m-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      sender: currentUser,
      senderName: 'You',
      text: textPayload,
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

    // Execute real database insert query targeting live 'messages' table on Supabase
    try {
      await supabase.from('messages').insert([{ 
        sender_name: currentUser, 
        cover_message: textPayload, 
        secret_payload: textPayload,
        sender_email: currentUser,
        recipient_email: targetUsername || selectedThread.title,
        status: 'delivered',
        partition: 'standard'
      }]);
    } catch (err) {
      console.warn('[Standard View Supabase Insert]:', err);
    }

    // Broadcast over Puter.js Key-Value bus dynamically
    if (targetUsername) {
      await sendPuterRoomMessage(currentUser, targetUsername, {
        id: newMsg.id,
        text: textPayload,
        partition: 'standard',
        timestamp: newMsg.timestamp,
      });
    }
  };

  const handleCreateThreadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newThread: StandardChatThread = {
      id: `std-th-${Date.now()}`,
      title: newTitle.trim(),
      category: newCategory,
      participantsCount: newCategory === 'school-group' ? 5 : 2,
      lastMessage: firstMessage.trim() || 'Conversation started',
      lastTimestamp: now,
      unreadCount: 0,
      messages: firstMessage.trim() ? [
        {
          id: `std-msg-${Date.now()}`,
          sender: 'user',
          senderName: 'You',
          text: firstMessage.trim(),
          timestamp: now,
          isUser: true,
        }
      ] : [],
    };

    setThreads(prev => [newThread, ...prev]);
    setSelectedThreadId(newThread.id);
    setNewTitle('');
    setFirstMessage('');
    setIsAddOpen(false);
  };

  const filteredThreads = threads.filter(t => {
    const matchSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        t.lastMessage.toLowerCase().includes(searchQuery.toLowerCase());
    const matchCat = categoryFilter === 'all' || t.category === categoryFilter;
    return matchSearch && matchCat;
  });

  // Explicitly block view container and prompt user for Target Username before rendering active message log lines
  if (isTargetGateOpen || !targetUsername) {
    return (
      <div className="h-screen w-screen flex flex-col bg-[#07090e] text-slate-100 select-none overflow-hidden font-sans">
        {/* Header Bar */}
        <div className="h-14 border-b border-[#161c28] px-4 flex items-center justify-between bg-[#0b0e15] shrink-0">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-blue-400" />
            <span className="font-semibold text-sm text-white">Standard Chat Partition</span>
            <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
              GATE ACTIVE
            </span>
          </div>
          <button
            onClick={onLockApp}
            className="p-1.5 rounded-lg bg-[#161d2b] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 transition-colors"
            title="Lock Session"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>

        {/* Blocking View Container Gate */}
        <div className="flex-1 flex items-center justify-center p-4 bg-[#07090e]">
          <div className="w-full max-w-md bg-[#0d1017] border border-[#1b2234] rounded-2xl p-6 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-500"></div>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Radio className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white tracking-tight">Standard Chat Username Collection Gate</h2>
                <p className="text-[11px] text-zinc-400">Puter.js Global Key-Value Room Routing Protocol</p>
              </div>
            </div>

            <p className="text-xs text-zinc-300 mb-4 leading-relaxed">
              Input the <strong className="text-white">Target Username or Email</strong> you wish to communicate with. The application will dynamically map your shared Puter.js serverless room key (<code className="text-blue-300 font-mono text-[11px]">room_min_max</code>) for instant, multi-device cross-device messaging.
            </p>

            <form onSubmit={handleTargetGateSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 uppercase mb-1.5">
                  Target Account Username or Email
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={targetInput}
                    onChange={(e) => {
                      setTargetInput(e.target.value);
                      if (gateError) setGateError(null);
                    }}
                    placeholder="e.g. founder, operator, or user@mchat.com"
                    autoFocus
                    className="w-full px-3.5 py-2.5 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-blue-500/70 transition-colors"
                  />
                  <div className="absolute right-3 top-2.5 text-zinc-500">
                    <Terminal className="w-4 h-4" />
                  </div>
                </div>
                {gateError && (
                  <p className="text-[11px] text-rose-400 mt-1.5">
                    {gateError}
                  </p>
                )}
              </div>

              {/* Quick Select Buttons */}
              <div>
                <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block mb-1.5">
                  Active Serverless Network Identities:
                </span>
                <div className="flex items-center gap-2">
                  {['founder', 'operator'].map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setTargetInput(u)}
                      className={`px-2.5 py-1 text-xs rounded-lg border font-mono transition-colors ${
                        targetInput.toLowerCase() === u
                          ? 'bg-blue-500/20 border-blue-500/50 text-blue-300'
                          : 'bg-[#141926] border-[#222a3d] text-zinc-400 hover:text-white'
                      }`}
                    >
                      @{u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-semibold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                >
                  <Wifi className="w-4 h-4" />
                  <span>Establish Multi-Device Texting Channel</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#07090e] text-slate-100 select-none overflow-hidden font-sans">
      {/* Top Banner when Target Username Connected */}
      <div className="bg-[#0b0e17] border-b border-[#182030] px-4 py-1.5 flex items-center justify-between text-[11px] text-zinc-400">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="text-zinc-400 font-mono text-[10px]">Puter.js Live Channel:</span>
          <span className="text-blue-300 font-semibold font-mono">@{currentUser} ↔ @{targetUsername}</span>
          <span className="text-[10px] text-zinc-500 font-mono hidden sm:inline">
            ({formatPuterRoomKey(currentUser, targetUsername)})
          </span>
        </div>
        <button
          onClick={() => {
            setTargetInput(targetUsername);
            setIsTargetGateOpen(true);
          }}
          className="text-xs text-blue-400 hover:text-blue-300 underline font-medium"
        >
          Change Target
        </button>
      </div>
      {/* Main Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Regular Chats & School Group Streams */}
        <div className={`w-full md:w-[380px] border-r border-[#151a26] flex flex-col bg-[#0b0e15] shrink-0 ${
          selectedThreadId ? 'hidden md:flex' : 'flex'
        }`}>
          {/* Header & Search */}
          <div className="p-3.5 border-b border-[#161c28] space-y-2.5 bg-[#0d1017]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-blue-400" />
                <span className="font-semibold text-sm text-white">Standard Chats</span>
                <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
                  PLAIN
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {/* Prominent Header Action Button */}
                <button
                  onClick={() => setIsAddOpen(true)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40 text-blue-300 text-xs font-medium transition-colors"
                  title="Add Contact / Start New Thread"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
                <button
                  onClick={onLockApp}
                  className="p-1.5 rounded-lg bg-[#161d2b] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 transition-colors"
                  title="Lock Session"
                >
                  <Lock className="w-4 h-4" />
                </button>
              </div>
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
                Friends
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search standard chats..."
                className="w-full bg-[#111520] border border-[#1d2436] rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500/50"
              />
            </div>
          </div>

          {/* Thread List or Initial Empty State */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#131722] relative">
            {filteredThreads.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center my-auto space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#121622] border border-[#1f2638] flex items-center justify-center text-blue-400 shadow">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <h4 className="font-semibold text-xs text-white">Standard Partition Initialized</h4>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Initial chamber state is empty. Start a new school group or direct chat thread.
                  </p>
                </div>
                <button
                  onClick={() => setIsAddOpen(true)}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs rounded-xl shadow transition-colors flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Start New Thread</span>
                </button>
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const isSelected = selectedThreadId === thread.id;
                return (
                  <div
                    key={thread.id}
                    onClick={() => setSelectedThreadId(thread.id)}
                    className={`p-3.5 cursor-pointer transition-colors flex items-start gap-3 ${
                      isSelected ? 'bg-[#151c2b] border-l-2 border-blue-400' : 'hover:bg-[#10141e]'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-full bg-[#1b2234] border border-[#26314a] flex items-center justify-center font-bold text-xs text-blue-300 shrink-0">
                      {thread.title.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-xs text-white truncate">{thread.title}</span>
                        <span className="text-[10px] font-mono text-zinc-500 shrink-0">{thread.lastTimestamp}</span>
                      </div>
                      <p className="text-xs text-zinc-400 truncate">{thread.lastMessage}</p>
                    </div>
                  </div>
                );
              })
            )}

            {/* Floating Action Button */}
            <div className="absolute bottom-4 right-4 z-10">
              <button
                onClick={() => setIsAddOpen(true)}
                className="w-10 h-10 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shadow-xl transition-transform hover:scale-110 active:scale-95"
                title="Add Contact / Start New Thread"
              >
                <Plus className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Pane: Standard Message Stream */}
        <div className={`flex-1 flex flex-col bg-[#07090e] ${
          !selectedThreadId ? 'hidden md:flex' : 'flex'
        }`}>
          {selectedThread ? (
            <>
              {/* Top Bar */}
              <div className="h-14 border-b border-[#161c28] px-4 flex items-center justify-between bg-[#0b0e15] shrink-0">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSelectedThreadId(null)}
                    className="md:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div className="w-8 h-8 rounded-full bg-[#182030] border border-[#253046] flex items-center justify-center font-bold text-xs text-blue-300">
                    {selectedThread.title.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-semibold text-xs text-white">{selectedThread.title}</h3>
                    <p className="text-[10px] text-zinc-400">
                      {selectedThread.category === 'school-group' ? `${selectedThread.participantsCount || 4} members` : 'Direct thread'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Message List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {selectedThread.messages.length === 0 ? (
                  <div className="text-center text-zinc-500 text-xs py-8">
                    No messages yet in this standard thread. Say hello!
                  </div>
                ) : (
                  selectedThread.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.isUser ? 'items-end' : 'items-start'} my-1.5`}
                    >
                      <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500 mb-0.5 px-1">
                        <span>{msg.senderName}</span>
                        <span>·</span>
                        <span>{msg.timestamp}</span>
                      </div>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs ${
                          msg.isUser
                            ? 'bg-blue-600/90 text-white rounded-br-sm'
                            : 'bg-[#141926] border border-[#222a3d] text-zinc-200 rounded-bl-sm'
                        }`}
                      >
                        <p className="leading-relaxed">{msg.text}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Composer Input Box */}
              <div className="p-3 border-t border-[#161c28] bg-[#0a0c12]">
                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Type standard message..."
                    className="flex-1 bg-[#121622] border border-[#212a3d] rounded-xl px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500/60"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-medium text-xs rounded-xl transition-colors flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500">
              <MessageSquare className="w-8 h-8 text-zinc-600 mb-2" />
              <p className="text-xs">Select a conversation or create a new thread.</p>
            </div>
          )}
        </div>
      </div>

      {/* Add Contact / New Thread Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0d1017] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fade-in text-left">
            <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#111520]">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" />
                <h3 className="font-semibold text-sm text-white">New Standard Thread</h3>
              </div>
              <button
                onClick={() => setIsAddOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a2132] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateThreadSubmit} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase mb-1">
                  Thread / Group Name
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Calculus Study Group or Dave"
                  className="w-full px-3.5 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-blue-500/60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase mb-1">
                  Category
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewCategory('school-group')}
                    className={`p-2 rounded-xl border text-center transition-colors ${
                      newCategory === 'school-group'
                        ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                        : 'bg-[#121622] text-zinc-400 border-[#222a3d]'
                    }`}
                  >
                    School Group
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewCategory('friends')}
                    className={`p-2 rounded-xl border text-center transition-colors ${
                      newCategory === 'friends'
                        ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                        : 'bg-[#121622] text-zinc-400 border-[#222a3d]'
                    }`}
                  >
                    Friends
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase mb-1">
                  Initial Message (Optional)
                </label>
                <input
                  type="text"
                  value={firstMessage}
                  onChange={(e) => setFirstMessage(e.target.value)}
                  placeholder="e.g. Hey everyone, problem set is due Friday."
                  className="w-full px-3.5 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-blue-500/60"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#1b2234]">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-3.5 py-2 bg-[#141926] hover:bg-[#1a2132] text-zinc-400 hover:text-white rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl shadow transition-colors"
                >
                  Create Thread
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
