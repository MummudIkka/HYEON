import React, { useState } from 'react';
import { 
  Sparkles, 
  Send, 
  Lock, 
  ShieldAlert, 
  MessageSquare, 
  Plus, 
  ArrowLeft, 
  Check, 
  Loader2, 
  Search,
  User,
  Coffee,
  BookOpen,
  Calendar,
  Utensils
} from 'lucide-react';
import { DecoyPromptGeneratedRow } from '../types';
import { INITIAL_DECOY_PROMPT_ROWS } from '../data/mockData';
import { generateDecoyLogFromPrompt } from '../services/geminiService';
import { duress_partition_text } from '../constants/partitionDescriptions';

interface DecoyChatViewProps {
  onLockApp: () => void;
}

export const DecoyChatView: React.FC<DecoyChatViewProps> = ({ onLockApp }) => {
  const [rows, setRows] = useState<DecoyPromptGeneratedRow[]>(INITIAL_DECOY_PROMPT_ROWS);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(INITIAL_DECOY_PROMPT_ROWS[0].id);
  const [customPrompt, setCustomPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [replyInput, setReplyInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const quickPrompts = [
    { label: 'Calculus Homework Partner', icon: BookOpen, prompt: 'Calculus homework problem set discussion with classmate' },
    { label: 'Dinner with Mom & Dad', icon: Utensils, prompt: 'Dinner plans with mom asking about weekend pasta' },
    { label: 'Weekend Soccer League', icon: Calendar, prompt: 'Soccer team coordinator announcing match time change' },
    { label: 'Coffee Catch-up', icon: Coffee, prompt: 'Meeting friend for cold brew after campus library study session' },
  ];

  const handleGenerateFromPrompt = async (promptToUse: string) => {
    if (!promptToUse.trim() || isGenerating) return;
    setIsGenerating(true);

    try {
      const generated = await generateDecoyLogFromPrompt(promptToUse.trim());
      const newRow: DecoyPromptGeneratedRow = {
        id: `decoy-${Date.now()}`,
        promptUsed: promptToUse.trim(),
        contactName: generated.contactName,
        roleOrContext: generated.roleOrContext,
        avatarSeed: generated.avatarSeed,
        timestamp: 'Just now',
        unreadCount: 1,
        messages: generated.messages,
      };

      setRows(prev => [newRow, ...prev]);
      setSelectedRowId(newRow.id);
      setCustomPrompt('');
    } catch (err) {
      console.error('Failed to generate decoy row:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendMundaneReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyInput.trim() || !selectedRowId) return;

    const text = replyInput.trim();
    setReplyInput('');

    setRows(prev => prev.map(row => {
      if (row.id === selectedRowId) {
        return {
          ...row,
          messages: [
            ...row.messages,
            {
              id: `rep-${Date.now()}`,
              sender: 'user',
              senderName: 'You',
              text,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ],
        };
      }
      return row;
    }));
  };

  const activeRow = rows.find(r => r.id === selectedRowId) || rows[0];

  const filteredRows = rows.filter(r => 
    r.contactName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.promptUsed.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#08090d] text-slate-100 select-none overflow-hidden">
      {/* Main Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Automated Decoy Log Array & Prompt Generator */}
        <div className={`w-full md:w-[400px] border-r border-[#171c28] flex flex-col bg-[#0b0d13] shrink-0 ${
          selectedRowId ? 'hidden md:flex' : 'flex'
        }`}>
          {/* Header & Prompt Input Area */}
          <div className="p-4 border-b border-[#181d2a] space-y-3 bg-[#0d1017]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Mock Conversations</span>
                </h2>
                <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                  Generate mock conversation logs dynamically from prompts.
                </p>
              </div>
              <button
                onClick={onLockApp}
                className="p-1.5 rounded-lg bg-[#141824] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 transition-colors"
                title="Lock"
              >
                <Lock className="w-4 h-4" />
              </button>
            </div>

            {/* Custom Prompt Input */}
            <form onSubmit={(e) => { e.preventDefault(); handleGenerateFromPrompt(customPrompt); }} className="space-y-2">
              <div className="relative">
                <input
                  type="text"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g. Planning a weekend hike at Mount Tam..."
                  disabled={isGenerating}
                  className="w-full px-3 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <button
                type="submit"
                disabled={!customPrompt.trim() || isGenerating}
                className="w-full py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 disabled:opacity-40 text-amber-300 font-medium rounded-xl text-xs transition-all flex items-center justify-center gap-1.5"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Synthesizing Mock Chat Row...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Generate Decoy Chat Row</span>
                  </>
                )}
              </button>
            </form>

            {/* Quick Prompt Chips */}
            <div className="space-y-1.5 pt-1">
              <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block">
                Quick Prompt Presets
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {quickPrompts.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => handleGenerateFromPrompt(item.prompt)}
                      className="p-1.5 px-2 rounded-lg bg-[#141824] hover:bg-[#1a2132] border border-[#202738] text-left transition-colors flex items-center gap-1.5 text-[11px] text-zinc-300 hover:text-white"
                    >
                      <Icon className="w-3 h-3 text-amber-400 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search filter for decoy rows */}
            <div className="relative pt-1">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search generated decoy rows..."
                className="w-full pl-8 pr-3 py-1.5 bg-[#10131c] border border-[#1c2232] rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none"
              />
            </div>
          </div>

          {/* List of Dynamically Populated Decoy Chat Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#131722]">
            {filteredRows.map((row) => {
              const isSelected = selectedRowId === row.id;
              const lastMsg = row.messages[row.messages.length - 1];

              return (
                <div
                  key={row.id}
                  onClick={() => setSelectedRowId(row.id)}
                  className={`p-3.5 cursor-pointer transition-colors flex items-start gap-3 ${
                    isSelected ? 'bg-[#151a26]' : 'hover:bg-[#0f121a]'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-[#1b2234] border border-[#28334d] flex items-center justify-center font-bold text-xs text-amber-300 shrink-0">
                    {row.contactName.charAt(0)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="font-semibold text-xs text-white truncate">
                        {row.contactName}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {row.timestamp}
                      </span>
                    </div>

                    <div className="text-[10px] text-amber-400/80 font-mono truncate mb-1">
                      Prompt: "{row.promptUsed}"
                    </div>

                    <p className="text-xs text-zinc-400 truncate">
                      {lastMsg?.text || 'Empty conversation'}
                    </p>
                  </div>
                </div>
              );
            })}

            {filteredRows.length === 0 && (
              <div className="p-8 text-center text-xs text-zinc-500">
                No mock chat rows generated yet. Enter a prompt above to build one.
              </div>
            )}
          </div>
        </div>

        {/* Right Pane: Selected Decoy Chat View */}
        <div className={`flex-1 flex flex-col bg-[#07090e] ${
          !selectedRowId ? 'hidden md:flex' : 'flex'
        }`}>
          {activeRow ? (
            <>
              {/* Header */}
              <div className="h-14 border-b border-[#181d29] px-4 flex items-center justify-between bg-[#0a0d14] shrink-0">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSelectedRowId(null)}
                    className="md:hidden p-1.5 rounded-lg hover:bg-[#151926] text-zinc-400 hover:text-white"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <div className="w-8 h-8 rounded-full bg-[#192030] border border-[#29354e] flex items-center justify-center font-bold text-xs text-amber-300">
                    {activeRow.contactName.charAt(0)}
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-xs text-white">{activeRow.contactName}</h3>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40">
                        AUTOMATED DECOY
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400">{activeRow.roleOrContext}</p>
                  </div>
                </div>

                <div className="text-[10px] font-mono text-zinc-500">
                  ISOLATED MOCK ARRAY
                </div>
              </div>

              {/* Message Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="flex justify-center my-2">
                  <div className="px-3 py-1 rounded-full bg-[#10141e] border border-[#1b2234] text-[10px] font-mono text-zinc-400">
                    GENERATED MUNDANE LOG // ZERO SENSITIVE CONTEXT
                  </div>
                </div>

                {activeRow.messages.map((m) => {
                  const isUser = m.sender === 'user';
                  return (
                    <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} my-1.5`}>
                      <div className="flex items-center gap-1.5 px-1 mb-1 text-[10px] font-mono text-zinc-500">
                        <span>{isUser ? 'You' : m.senderName}</span>
                        <span>·</span>
                        <span>{m.timestamp}</span>
                      </div>
                      <div className={`max-w-[80%] rounded-2xl p-3 text-xs leading-relaxed ${
                        isUser
                          ? 'bg-[#151c2a] border border-[#243048] text-slate-100'
                          : 'bg-[#0f131c] border border-[#1c2332] text-slate-200'
                      }`}>
                        {m.text}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Mundane Message Reply Box */}
              <div className="border-t border-[#181d29] p-3 bg-[#0a0d14] shrink-0">
                <form onSubmit={handleSendMundaneReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    placeholder={`Reply to ${activeRow.contactName} with mundane chat...`}
                    className="flex-1 bg-[#121622] border border-[#1f2638] rounded-xl px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400/50"
                  />
                  <button
                    type="submit"
                    disabled={!replyInput.trim()}
                    className="px-4 py-2.5 bg-[#1a2233] hover:bg-[#222c42] disabled:opacity-40 text-amber-300 text-xs font-medium rounded-xl transition-colors flex items-center gap-1.5 border border-[#2b3752]"
                  >
                    <span>Send</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-zinc-500 text-xs">
              Select or generate a decoy conversation row.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
