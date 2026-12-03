import React, { useState } from 'react';
import { MessageSquarePlus, Search } from 'lucide-react';
import { MchatContact } from '../types';

interface ContactsSidebarProps {
  contacts: MchatContact[];
  activeChatEmail: string | null;
  onSelectContact: (email: string) => void;
  onStartNewChat: (email: string) => void;
  hideOnMobile: boolean;
}

export const ContactsSidebar: React.FC<ContactsSidebarProps> = ({
  contacts,
  activeChatEmail,
  onSelectContact,
  onStartNewChat,
  hideOnMobile,
}) => {
  const [newChatInput, setNewChatInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const handleNewChat = (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);

    const cleaned = newChatInput.trim().toLowerCase();
    if (!cleaned || !cleaned.endsWith('@gmail.com') || cleaned.length <= '@gmail.com'.length) {
      setInputError('Please enter a valid @gmail.com address.');
      return;
    }

    onStartNewChat(cleaned);
    setNewChatInput('');
  };

  return (
    <aside
      className={`${
        hideOnMobile ? 'hidden md:flex' : 'flex'
      } flex-col w-full md:w-80 lg:w-[340px] border-r border-white/10 bg-[#0e1119] shrink-0 h-full overflow-hidden`}
    >
      <div className="p-4 border-b border-white/10 shrink-0">
        <form onSubmit={handleNewChat} className="space-y-2">
          <label htmlFor="mchat-new-chat" className="block text-xs font-medium text-slate-400">
            New Chat (Gmail only)
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="mchat-new-chat"
                type="email"
                value={newChatInput}
                onChange={(e) => {
                  setNewChatInput(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="partner@gmail.com"
                className="w-full min-h-[44px] pl-8 pr-3 py-2 rounded-xl bg-[#090b10] border border-white/10 focus:border-purple-400 focus:outline-none text-xs sm:text-sm text-white placeholder-slate-500"
              />
            </div>

            <button
              type="submit"
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#3b1d6e] hover:bg-[#4b278a] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>New Chat</span>
            </button>
          </div>
          {inputError && <p className="text-xs text-rose-400">{inputError}</p>}
        </form>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/5">
        {contacts.length === 0 ? (
          <div className="p-6 text-center text-slate-400 text-sm">
            No Mchat threads yet. Enter a recipient&apos;s <span className="font-mono text-slate-300">@gmail.com</span> above to start chatting.
          </div>
        ) : (
          contacts.map((contact) => {
            const isSelected = activeChatEmail === contact.email;
            const initial = contact.email.charAt(0).toUpperCase();
            return (
              <button
                key={contact.email}
                type="button"
                onClick={() => onSelectContact(contact.email)}
                className={`w-full min-h-[68px] px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-purple-500/15 border-r-2 border-purple-400'
                    : 'hover:bg-white/5'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-[#1e232d] border border-white/10 flex items-center justify-center text-sm font-semibold text-purple-300 shrink-0">
                  {initial}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-white truncate">
                      {contact.email}
                    </span>
                    {contact.lastTimestamp && (
                      <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                        {contact.lastTimestamp}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {contact.lastCoverMessage || 'Ready to message'}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
