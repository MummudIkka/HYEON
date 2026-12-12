import React, { useMemo, useState } from 'react';
import { MessageSquarePlus, Search } from 'lucide-react';
import { KnownPersonProfile, MchatContact } from '../types';
import {
  buildLocalContactEmail,
  filterOtherProfiles,
  resolvePersonInput,
} from '../utils/personLookup';

interface ContactsSidebarProps {
  contacts: MchatContact[];
  activeChatEmail: string | null;
  myEmail: string;
  knownProfiles: KnownPersonProfile[];
  showSecurityControls?: boolean;
  onSelectContact: (email: string) => void;
  onStartNewChat: (email: string) => void;
  hideOnMobile: boolean;
}

export const ContactsSidebar: React.FC<ContactsSidebarProps> = ({
  contacts,
  activeChatEmail,
  myEmail,
  knownProfiles,
  showSecurityControls = false,
  onSelectContact,
  onStartNewChat,
  hideOnMobile,
}) => {
  const [newChatInput, setNewChatInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [isInputFocused, setIsInputFocused] = useState(false);

  const matchingPeople = useMemo(
    () => filterOtherProfiles(knownProfiles, myEmail, newChatInput),
    [knownProfiles, myEmail, newChatInput]
  );

  const handlePickPerson = (person: KnownPersonProfile) => {
    setInputError(null);
    setNewChatInput('');
    setIsInputFocused(false);
    onStartNewChat(person.email.trim().toLowerCase());
  };

  const handleNewChat = (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);

    const cleaned = newChatInput.trim();
    if (!cleaned && showSecurityControls) {
      onStartNewChat('');
      return;
    }

    if (!cleaned) {
      setInputError("Please enter a person's name.");
      return;
    }

    const resolved = resolvePersonInput(cleaned, knownProfiles, myEmail);
    if (resolved.status === 'self') {
      setInputError('You cannot start a chat with yourself.');
      return;
    }

    if (resolved.status === 'ambiguous') {
      setInputError('Multiple people match that name. Choose a name below.');
      return;
    }

    if (resolved.status === 'matched' && resolved.profile) {
      onStartNewChat(resolved.profile.email.trim().toLowerCase());
      setNewChatInput('');
      setIsInputFocused(false);
      return;
    }

    if (showSecurityControls) {
      onStartNewChat(buildLocalContactEmail(cleaned));
      setNewChatInput('');
      setIsInputFocused(false);
      return;
    }

    setInputError(`No registered user named "${cleaned}" found yet.`);
  };

  const showNotFoundOption =
    !showSecurityControls &&
    newChatInput.trim().length >= 2 &&
    resolvePersonInput(newChatInput, knownProfiles, myEmail).status === 'not_found';

  return (
    <aside
      className={`${
        hideOnMobile ? 'hidden md:flex' : 'flex'
      } flex-col w-full md:w-80 lg:w-[340px] border-r border-white/10 bg-[#0e1119] shrink-0 h-full overflow-hidden`}
    >
      <div className="p-4 border-b border-white/10 shrink-0 space-y-2">
        <form onSubmit={handleNewChat} className="space-y-2">
          <label htmlFor="mchat-new-chat" className="block text-xs font-medium text-slate-400">
            New Chat
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="mchat-new-chat"
                type="text"
                value={newChatInput}
                onFocus={() => setIsInputFocused(true)}
                onBlur={() => window.setTimeout(() => setIsInputFocused(false), 150)}
                onChange={(e) => {
                  setNewChatInput(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Enter person's name..."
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

          {(isInputFocused || newChatInput.trim().length > 0) && matchingPeople.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {matchingPeople.slice(0, 6).map((person) => (
                <button
                  key={person.email}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handlePickPerson(person)}
                  className="px-2.5 py-1 rounded-lg border border-white/10 bg-[#141925] hover:border-purple-400/60 text-xs text-slate-200 transition-colors cursor-pointer"
                >
                  {person.name}
                </button>
              ))}
            </div>
          )}

          {inputError && <p className="text-xs text-rose-400">{inputError}</p>}

          {showNotFoundOption && (
            <button
              type="button"
              onClick={() => {
                const name = newChatInput.trim();
                setInputError(null);
                setNewChatInput('');
                onStartNewChat(buildLocalContactEmail(name));
              }}
              className="text-xs text-purple-300 hover:text-purple-200 underline underline-offset-2 cursor-pointer"
            >
              Start normal chat with &ldquo;{newChatInput.trim()}&rdquo;
            </button>
          )}
        </form>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/5">
        {contacts.length === 0 ? (
          <div className="p-6 text-center text-slate-400 text-sm">
            No HYEON threads yet. Enter a person&apos;s name above to start chatting.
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
                  {initial}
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
