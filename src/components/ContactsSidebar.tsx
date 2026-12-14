import React, { useState } from 'react';
import { Mail, MessageSquarePlus, Plus, Users, X } from 'lucide-react';
import { KnownPersonProfile, MchatContact } from '../types';
import { isValidEmailAddress } from '../utils/personLookup';

interface ContactsSidebarProps {
  contacts: MchatContact[];
  activeChatEmail: string | null;
  myEmail: string;
  knownProfiles?: KnownPersonProfile[];
  showSecurityControls?: boolean;
  onSelectContact: (email: string) => void;
  onStartNewChat: (email: string, mode?: 'direct' | 'group') => void;
  onCreateNormalGroup?: (groupName: string, memberEmails: string[]) => void;
  hideOnMobile: boolean;
}

export const ContactsSidebar: React.FC<ContactsSidebarProps> = ({
  contacts,
  activeChatEmail,
  myEmail,
  showSecurityControls = false,
  onSelectContact,
  onStartNewChat,
  onCreateNormalGroup,
  hideOnMobile,
}) => {
  const [composeKind, setComposeKind] = useState<'direct' | 'group'>('direct');
  const [newChatEmail, setNewChatEmail] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupMemberDraft, setGroupMemberDraft] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [inputError, setInputError] = useState<string | null>(null);

  const handleNewChat = (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);

    if (showSecurityControls) {
      onStartNewChat(newChatEmail.trim().toLowerCase(), composeKind);
      setNewChatEmail('');
      return;
    }

    if (composeKind === 'group') {
      const cleanName = groupName.trim();
      if (!cleanName) {
        setInputError('Please enter a group name.');
        return;
      }

      const pending = groupMemberDraft.trim().toLowerCase();
      const finalMembers = [...groupMembers];
      if (pending) {
        if (!isValidEmailAddress(pending)) {
          setInputError('Please enter a valid member mail ID.');
          return;
        }
        if (pending !== myEmail.trim().toLowerCase() && !finalMembers.includes(pending)) {
          finalMembers.push(pending);
        }
      }

      if (finalMembers.length === 0) {
        setInputError('Add at least 1 other member mail ID.');
        return;
      }

      onCreateNormalGroup?.(cleanName, finalMembers);
      setGroupName('');
      setGroupMemberDraft('');
      setGroupMembers([]);
      setComposeKind('direct');
      return;
    }

    const cleaned = newChatEmail.trim().toLowerCase();
    if (!cleaned) {
      setInputError('Please enter a mail ID.');
      return;
    }

    if (!isValidEmailAddress(cleaned)) {
      setInputError('Please enter a valid mail ID (e.g. friend@gmail.com).');
      return;
    }

    if (cleaned === myEmail.trim().toLowerCase()) {
      setInputError('You cannot start a chat with yourself.');
      return;
    }

    onStartNewChat(cleaned, 'direct');
    setNewChatEmail('');
  };

  const addGroupMember = () => {
    setInputError(null);
    const cleaned = groupMemberDraft.trim().toLowerCase();
    if (!cleaned) return;
    if (!isValidEmailAddress(cleaned)) {
      setInputError('Please enter a valid mail ID.');
      return;
    }
    if (cleaned === myEmail.trim().toLowerCase()) {
      setInputError('You are automatically added to your group.');
      return;
    }
    if (!groupMembers.includes(cleaned)) {
      setGroupMembers((prev) => [...prev, cleaned]);
    }
    setGroupMemberDraft('');
  };

  return (
    <aside
      className={`${
        hideOnMobile ? 'hidden md:flex' : 'flex'
      } flex-col w-full md:w-80 lg:w-[340px] border-r border-white/10 bg-[#0e1119] shrink-0 h-full overflow-hidden`}
    >
      <div data-tour="new-chat" className="p-4 border-b border-white/10 shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-400">New Chat</span>
          <div className="inline-flex rounded-lg bg-[#090b10] border border-white/10 p-0.5">
            <button
              type="button"
              onClick={() => {
                setComposeKind('direct');
                setInputError(null);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                composeKind === 'direct'
                  ? 'bg-[#3b1d6e] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Direct
            </button>
            <button
              type="button"
              onClick={() => {
                setComposeKind('group');
                setInputError(null);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                composeKind === 'group'
                  ? 'bg-[#3b1d6e] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Group
            </button>
          </div>
        </div>

        <form onSubmit={handleNewChat} className="space-y-2">
          {showSecurityControls ? (
            composeKind === 'group' ? (
              <button
                type="submit"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#3b1d6e] hover:bg-[#4b278a] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Create Masked Group Chat</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Mail className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="mchat-new-chat"
                    type="email"
                    value={newChatEmail}
                    onChange={(e) => {
                      setNewChatEmail(e.target.value);
                      if (inputError) setInputError(null);
                    }}
                    placeholder="Enter mail ID (optional)"
                    autoComplete="off"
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
            )
          ) : composeKind === 'group' ? (
            <div className="space-y-2">
              <input
                type="text"
                value={groupName}
                onChange={(e) => {
                  setGroupName(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Group name (e.g. Weekend Squad)"
                autoComplete="off"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#090b10] border border-white/10 focus:border-purple-400 focus:outline-none text-xs text-white placeholder-slate-500"
              />

              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Mail className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={groupMemberDraft}
                    onChange={(e) => {
                      setGroupMemberDraft(e.target.value);
                      if (inputError) setInputError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addGroupMember();
                      }
                    }}
                    placeholder="Member mail ID + Enter"
                    autoComplete="off"
                    className="w-full min-h-[40px] pl-8 pr-2.5 py-1.5 rounded-xl bg-[#090b10] border border-white/10 focus:border-purple-400 focus:outline-none text-xs text-white placeholder-slate-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={addGroupMember}
                  aria-label="Add member"
                  className="min-h-[40px] px-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {groupMembers.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {groupMembers.map((m) => (
                    <span
                      key={m}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-400/40 text-[11px] text-purple-200"
                    >
                      <span className="truncate max-w-[140px]">{m}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setGroupMembers((prev) => prev.filter((item) => item !== m))
                        }
                        aria-label={`Remove ${m}`}
                        className="hover:text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#3b1d6e] hover:bg-[#4b278a] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Create Group</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Mail className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="mchat-new-chat"
                  type="email"
                  value={newChatEmail}
                  onChange={(e) => {
                    setNewChatEmail(e.target.value);
                    if (inputError) setInputError(null);
                  }}
                  placeholder="Enter mail ID (friend@gmail.com)"
                  autoComplete="off"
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
          )}

          {inputError && <p className="text-xs text-rose-400">{inputError}</p>}
        </form>
      </div>

      <div data-tour="contacts-list" className="flex-1 overflow-y-auto divide-y divide-white/5">
        {contacts.length === 0 ? (
          <div className="p-6 text-center text-slate-400 text-sm">
            No HYEON threads yet. Enter a mail ID above to start chatting.
          </div>
        ) : (
          contacts.map((contact) => {
            const isSelected = activeChatEmail === contact.email;
            const displayTitle = contact.displayName || 'Contact';
            const initial = displayTitle.charAt(0).toUpperCase();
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
                  {contact.isGroup ? <Users className="w-4 h-4" /> : initial}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-white truncate">
                      {displayTitle}
                    </span>
                    {contact.lastTimestamp && (
                      <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                        {contact.lastTimestamp}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {contact.lastCoverMessage ||
                      (contact.isGroup
                        ? `Group · ${(contact.groupMembers?.length || 1)} members`
                        : 'Ready to message')}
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
