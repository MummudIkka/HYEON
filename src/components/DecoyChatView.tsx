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
  Utensils,
  Sliders,
  Phone,
  FileText,
  X,
  Wand2
} from 'lucide-react';
import { DecoyPromptGeneratedRow } from '../types';
import { INITIAL_DECOY_PROMPT_ROWS } from '../data/mockData';
import { generateDecoyLogFromPrompt } from '../services/geminiService';

interface DecoyChatViewProps {
  onLockApp: () => void;
}

export const DecoyChatView: React.FC<DecoyChatViewProps> = ({ onLockApp }) => {
  const [rows, setRows] = useState<DecoyPromptGeneratedRow[]>(INITIAL_DECOY_PROMPT_ROWS);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(
    INITIAL_DECOY_PROMPT_ROWS.length > 0 ? INITIAL_DECOY_PROMPT_ROWS[0].id : null
  );
  const [customPrompt, setCustomPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [replyInput, setReplyInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Decoy Setup Rules Sub-menu Modal
  const [isDecoySetupOpen, setIsDecoySetupOpen] = useState(false);
  const [setupName, setSetupName] = useState('');
  const [setupPhone, setSetupPhone] = useState('');
  const [setupSampleString, setSetupSampleString] = useState('');

  const quickPrompts = [
    { label: 'Calculus Homework Partner', icon: BookOpen, prompt: 'Calculus homework problem set discussion with classmate' },
    { label: 'Dinner with Mom & Dad', icon: Utensils, prompt: 'Dinner plans with mom asking about weekend pasta' },
    { label: 'Weekend Soccer League', icon: Calendar, prompt: 'Soccer team coordinator announcing match time change' },
    { label: 'Coffee Catch-up', icon: Coffee, prompt: 'Meeting friend for cold brew after campus library study session' },
  ];

  // Decoy Profile Generation (Custom profile or LLM Camouflage Fallback)
  const handleGenerateDecoyProfile = async (useFallbackOnly: boolean = false) => {
    setIsGenerating(true);
    setIsDecoySetupOpen(false);

    try {
      const payload = useFallbackOnly ? {} : {
        name: setupName.trim(),
        fakePhoneNumber: setupPhone.trim(),
        customSampleString: setupSampleString.trim(),
      };

      const response = await fetch('/api/gemini/generate-decoy-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await response.json();
      if (result.success && result.profile) {
        const p = result.profile;
        const newRow: DecoyPromptGeneratedRow = {
          id: `decoy-row-${Date.now()}`,
          promptUsed: setupSampleString ? `Emulating: "${setupSampleString.slice(0, 30)}..."` : 'LLM Camouflage Fallback Profile',
          contactName: p.name,
          roleOrContext: `${p.roleOrContext || 'Contact'} · ${p.phoneNumber || '+1 (555) 234-5678'}`,
          avatarSeed: p.avatarSeed || 'contact',
          timestamp: 'Just now',
          unreadCount: 1,
          messages: (p.sampleMessages || []).map((m: any, idx: number) => ({
            id: `dec-m-${Date.now()}-${idx}`,
            sender: m.sender || (idx % 2 === 0 ? 'contact' : 'user'),
            senderName: m.sender === 'user' ? 'You' : p.name.split(' ')[0],
            text: m.text,
            timestamp: m.timestamp || '10:15 AM',
          })),
        };

        setRows(prev => [newRow, ...prev]);
        setSelectedRowId(newRow.id);
        setSetupName('');
        setSetupPhone('');
        setSetupSampleString('');
        return;
      }
    } catch (err) {
      console.warn('API decoy profile error, using local fallback:', err);
    } finally {
      setIsGenerating(false);
    }

    // Local fallback if server unreachable
    handleGenerateFromPrompt(setupSampleString || 'Everyday campus study meeting');
  };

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
    r.promptUsed.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.messages.some(m => m.text.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#07090e] text-slate-100 select-none overflow-hidden font-sans">
      {/* Top Protocol Status Bar */}
      <div className="h-14 border-b border-[#181d2a] px-4 flex items-center justify-between bg-[#0a0d14] shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 font-mono text-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-white">Decoy Partition</span>
              <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                ACTIVE
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">Automated decoy chat logs</p>
          </div>
        </div>

        {/* Global Controls */}
        <div className="flex items-center gap-2">
          {/* Decoy Setup Rules Sub-menu Trigger */}
          <button
            onClick={() => setIsDecoySetupOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-medium transition-colors"
            title="Decoy Profile Configuration"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Decoy Setup</span>
          </button>

          {/* Lock App */}
          <button
            onClick={onLockApp}
            className="p-2 rounded-lg bg-[#121622] hover:bg-rose-500/20 border border-[#1f2638] text-zinc-400 hover:text-rose-300 transition-colors"
            title="Lock Session"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Decoy Rows List */}
        <div className={`w-full md:w-[380px] border-r border-[#151926] flex flex-col bg-[#0b0e15] shrink-0 ${
          selectedRowId ? 'hidden md:flex' : 'flex'
        }`}>
          {/* Search Strip */}
          <div className="p-3 border-b border-[#161c28] bg-[#0d1017]">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search decoy threads..."
                className="w-full bg-[#111520] border border-[#1d2436] rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500/50"
              />
            </div>
          </div>

          {/* Quick Scenario Chips */}
          <div className="p-2.5 border-b border-[#141926] bg-[#090b10] overflow-x-auto flex items-center gap-1.5 scrollbar-none">
            {quickPrompts.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={idx}
                  onClick={() => handleGenerateFromPrompt(item.prompt)}
                  disabled={isGenerating}
                  className="px-2.5 py-1 rounded-lg bg-[#121622] hover:bg-[#1a2132] border border-[#1f2738] text-[11px] text-zinc-300 hover:text-amber-300 whitespace-nowrap transition-colors flex items-center gap-1.5 shrink-0"
                >
                  <Icon className="w-3 h-3 text-amber-400" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Decoy Rows List */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#131722]">
            {filteredRows.map((row) => {
              const isSelected = selectedRowId === row.id;
              const lastMsg = row.messages[row.messages.length - 1];

              return (
                <div
                  key={row.id}
                  onClick={() => setSelectedRowId(row.id)}
                  className={`p-3.5 cursor-pointer transition-colors flex items-start gap-3 ${
                    isSelected ? 'bg-[#181d2a] border-l-2 border-amber-400' : 'hover:bg-[#10141e]'
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-[#1b2234] border border-[#26314a] flex items-center justify-center font-bold text-xs text-amber-300 shrink-0">
                    {row.contactName.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-xs text-white truncate">{row.contactName}</span>
                      <span className="text-[10px] font-mono text-zinc-500">{row.timestamp}</span>
                    </div>
                    <p className="text-xs text-zinc-400 truncate">{lastMsg?.text || 'Mundane discussion'}</p>
                    <span className="text-[10px] font-mono text-zinc-500 truncate block mt-0.5">
                      {row.roleOrContext}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Pane: Active Decoy Dialogue Thread */}
        <div className={`flex-1 flex flex-col bg-[#07090e] ${
          !selectedRowId ? 'hidden md:flex' : 'flex'
        }`}>
          {activeRow ? (
            <>
              {/* Top Chat Bar */}
              <div className="h-14 border-b border-[#161c28] px-4 flex items-center justify-between bg-[#0b0e15] shrink-0">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSelectedRowId(null)}
                    className="md:hidden p-1.5 rounded-lg text-zinc-400 hover:text-white"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div className="w-8 h-8 rounded-full bg-[#182030] border border-[#253046] flex items-center justify-center font-bold text-xs text-amber-300">
                    {activeRow.contactName.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-semibold text-xs text-white">{activeRow.contactName}</h3>
                    <p className="text-[10px] text-zinc-400 font-mono">{activeRow.roleOrContext}</p>
                  </div>
                </div>
              </div>

              {/* Message List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {activeRow.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'} my-1.5`}
                  >
                    <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500 mb-0.5 px-1">
                      <span>{msg.senderName}</span>
                      <span>·</span>
                      <span>{msg.timestamp}</span>
                    </div>
                    <div
                      className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs ${
                        msg.sender === 'user'
                          ? 'bg-[#182132] border border-[#26344e] text-white rounded-br-sm'
                          : 'bg-[#121622] border border-[#1e2536] text-zinc-200 rounded-bl-sm'
                      }`}
                    >
                      <p className="leading-relaxed">{msg.text}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Mundane Message Reply Form */}
              <div className="p-3 border-t border-[#161c28] bg-[#0a0c12]">
                <form onSubmit={handleSendMundaneReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    placeholder="Reply as normal user..."
                    className="flex-1 bg-[#121622] border border-[#212a3d] rounded-xl px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500/60"
                  />
                  <button
                    type="submit"
                    disabled={!replyInput.trim()}
                    className="px-4 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-medium text-xs rounded-xl transition-colors flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500">
              <MessageSquare className="w-8 h-8 text-zinc-600 mb-2" />
              <p className="text-xs">Select a decoy log thread from the left.</p>
            </div>
          )}
        </div>
      </div>

      {/* Decoy Setup Rules Sub-menu Modal */}
      {isDecoySetupOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0d1017] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fade-in text-left">
            <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#111520]">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-400" />
                <h3 className="font-semibold text-sm text-white">Decoy Profile Configuration</h3>
              </div>
              <button
                onClick={() => setIsDecoySetupOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a2132] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Provide optional profile fields below to shape your decoy logs. If you skip or leave them blank, the background engine will automatically take over and generate a full array of coherent mundane parameters.
              </p>

              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase mb-1">
                  Contact Name (Optional)
                </label>
                <input
                  type="text"
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="e.g. Taylor Brooks, Coach Dave, Mom"
                  className="w-full px-3.5 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-amber-500/60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase mb-1">
                  Fake Phone Number / Contact Details (Optional)
                </label>
                <input
                  type="text"
                  value={setupPhone}
                  onChange={(e) => setSetupPhone(e.target.value)}
                  placeholder="e.g. +1 (555) 482-9102"
                  className="w-full px-3.5 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-amber-500/60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-zinc-300 uppercase mb-1">
                  Custom Sample String (Illustrating how they write)
                </label>
                <textarea
                  rows={2}
                  value={setupSampleString}
                  onChange={(e) => setSetupSampleString(e.target.value)}
                  placeholder="e.g. Hey, did you finish question 4 from the assignment? Send it over if you have a minute."
                  className="w-full px-3.5 py-2 bg-[#121622] border border-[#222a3d] rounded-xl text-white text-xs placeholder-zinc-500 focus:outline-none focus:border-amber-500/60"
                />
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-[#1b2234]">
                {/* LLM Camouflage Fallback Trigger */}
                <button
                  type="button"
                  onClick={() => handleGenerateDecoyProfile(true)}
                  className="w-full sm:w-auto px-3 py-2 bg-[#141926] hover:bg-[#1c2336] text-amber-300 border border-amber-500/30 rounded-xl transition-colors flex items-center justify-center gap-1.5"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Auto Fallback Generation</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleGenerateDecoyProfile(false)}
                  className="w-full sm:w-auto px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-semibold rounded-xl shadow transition-all"
                >
                  Apply & Generate Log
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
