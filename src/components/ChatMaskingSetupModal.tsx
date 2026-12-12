import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Globe,
  GraduationCap,
  Lock,
  Mail,
  PenLine,
  Plus,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ChatMaskingConfig,
  ChatToneStyle,
  KnownPersonProfile,
  MchatUiMode,
} from '../types';
import { getSuggestedBrowserRegion } from '../utils/geminiCover';
import {
  buildGroupChatId,
  isGroupChatId,
  normalizeGroupMembers,
} from '../utils/groupMessages';
import { isValidEmailAddress } from '../utils/personLookup';

interface ChatMaskingSetupModalProps {
  isOpen: boolean;
  initialEmail: string;
  initialMode?: 'direct' | 'group';
  myEmail: string;
  knownProfiles: KnownPersonProfile[];
  uiMode: MchatUiMode;
  existingConfig?: ChatMaskingConfig | null;
  isEditingExisting?: boolean;
  onClose: () => void;
  onConfirm: (partnerEmailOrGroupId: string, config: ChatMaskingConfig) => void;
}

const MASKING_PRESETS = [
  {
    id: 'classmate',
    label: 'Classmate + Notes',
    hint: 'School peer · shares class notes',
    icon: GraduationCap,
    defaultTone: 'casual' as ChatToneStyle,
    defaultAge: 'Gen-Z / Teen (16–22)',
    prompt:
      'Act as a close classmate at my school. Keep texts casual, realistic, and continuous like real students talking about classes, quizzes, nearby cafes, and homework, and naturally include sending/sharing class notes, notebook photos, study guides, or PDFs.',
  },
  {
    id: 'teacher',
    label: 'Teacher / Prof',
    hint: 'Assignments & syllabus updates',
    icon: BookOpen,
    defaultTone: 'professional' as ChatToneStyle,
    defaultAge: 'Adult / Faculty (32–50)',
    prompt:
      'Act as a school teacher or professor messaging naturally about assignments, grading rubrics, study sheets, reading pages, and class announcements.',
  },
  {
    id: 'relative',
    label: 'Uncle / Relative',
    hint: 'Warm family & weekend plans',
    icon: Users,
    defaultTone: 'casual' as ChatToneStyle,
    defaultAge: 'Older Family (42+)',
    prompt:
      'Act as an uncle or close family relative checking in naturally about family news, weekend dinners, errands, recipes, and visits.',
  },
  {
    id: 'coworker',
    label: 'Coworker',
    hint: 'Projects, docs & schedules',
    icon: Briefcase,
    defaultTone: 'professional' as ChatToneStyle,
    defaultAge: 'Young Adult (24–34)',
    prompt:
      'Act as a friendly coworker discussing ongoing project tasks, meeting timings, shared docs, and daily work updates.',
  },
  {
    id: 'custom',
    label: 'Custom Persona',
    hint: 'Write your own scenario',
    icon: PenLine,
    defaultTone: 'casual' as ChatToneStyle,
    defaultAge: '',
    prompt: '',
  },
];

const AGE_CHIPS = [
  'Gen-Z / Teen (16–22)',
  'Young Adult (23–29)',
  'Adult (30–45)',
  'Older Family (45+)',
];

export const ChatMaskingSetupModal: React.FC<ChatMaskingSetupModalProps> = ({
  isOpen,
  initialEmail,
  initialMode = 'direct',
  myEmail,
  uiMode,
  existingConfig,
  isEditingExisting = false,
  onClose,
  onConfirm,
}) => {
  const [chatKind, setChatKind] = useState<'direct' | 'group'>('direct');
  const [recipientEmailInput, setRecipientEmailInput] = useState(initialEmail);
  const [groupMemberDraft, setGroupMemberDraft] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('classmate');
  const [toneStyle, setToneStyle] = useState<ChatToneStyle>('casual');
  const [ageProfile, setAgeProfile] = useState<string>('Gen-Z / Teen (16–22)');
  const [regionHint, setRegionHint] = useState<string>('');
  const [personaPrompt, setPersonaPrompt] = useState<string>(MASKING_PRESETS[0].prompt);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const groupMemberInputRef = useRef<HTMLInputElement>(null);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isDrift = uiMode === 'drift';
  const suggestedRegion = getSuggestedBrowserRegion();

  useEffect(() => {
    if (!isOpen) return;

    const cleanInitial = initialEmail.trim().toLowerCase();
    const editingGroup =
      Boolean(existingConfig?.isGroup) || isGroupChatId(cleanInitial);
    setChatKind(
      isEditingExisting
        ? editingGroup
          ? 'group'
          : 'direct'
        : initialMode === 'group'
        ? 'group'
        : 'direct'
    );

    setRecipientEmailInput(editingGroup ? '' : cleanInitial);
    setGroupMemberDraft('');
    setGroupMembers(
      existingConfig?.groupMembers
        ? normalizeGroupMembers(existingConfig.groupMembers).filter(
            (m) => m !== myEmail.trim().toLowerCase()
          )
        : []
    );
    setErrorMsg(null);

    if (existingConfig?.displayName?.trim()) {
      setDisplayNameInput(existingConfig.displayName.trim());
    } else {
      setDisplayNameInput('');
    }

    if (existingConfig?.personaPrompt?.trim()) {
      setSelectedPresetId(existingConfig.presetId || 'custom');
      setPersonaPrompt(existingConfig.personaPrompt);
      setToneStyle(existingConfig.toneStyle === 'professional' ? 'professional' : 'casual');
      setAgeProfile(existingConfig.ageProfile || '');
      setRegionHint(existingConfig.regionHint || '');
    } else {
      setSelectedPresetId(MASKING_PRESETS[0].id);
      setPersonaPrompt(MASKING_PRESETS[0].prompt);
      setToneStyle(MASKING_PRESETS[0].defaultTone);
      setAgeProfile(MASKING_PRESETS[0].defaultAge);
      setRegionHint(getSuggestedBrowserRegion());
    }

    window.setTimeout(() => {
      if (!isEditingExisting) {
        if (initialMode === 'group') {
          groupMemberInputRef.current?.focus();
        } else if (!cleanInitial) {
          emailInputRef.current?.focus();
        } else {
          displayNameRef.current?.focus();
        }
      } else {
        displayNameRef.current?.focus();
      }
    }, 20);
  }, [isOpen, initialEmail, initialMode, existingConfig, isEditingExisting, myEmail]);

  if (!isOpen) return null;

  const handleSelectPreset = (preset: (typeof MASKING_PRESETS)[number]) => {
    setSelectedPresetId(preset.id);
    setErrorMsg(null);
    if (preset.id === 'custom') {
      if (MASKING_PRESETS.some((p) => p.prompt === personaPrompt.trim())) {
        setPersonaPrompt('');
      }
      textareaRef.current?.focus();
    } else {
      setPersonaPrompt(preset.prompt);
      setToneStyle(preset.defaultTone);
      if (preset.defaultAge) {
        setAgeProfile(preset.defaultAge);
      }
    }
  };

  const addGroupMemberEmail = () => {
    setErrorMsg(null);
    const cleaned = groupMemberDraft.trim().toLowerCase();
    if (!cleaned) return;
    if (!isValidEmailAddress(cleaned)) {
      setErrorMsg('Please enter a valid member mail ID (e.g. friend@gmail.com).');
      groupMemberInputRef.current?.focus();
      return;
    }
    if (cleaned === myEmail.trim().toLowerCase()) {
      setErrorMsg('You are automatically included in groups you create.');
      groupMemberInputRef.current?.focus();
      return;
    }
    if (groupMembers.includes(cleaned)) {
      setGroupMemberDraft('');
      return;
    }
    setGroupMembers((prev) => [...prev, cleaned]);
    setGroupMemberDraft('');
    groupMemberInputRef.current?.focus();
  };

  const handleRemoveGroupMember = (emailToRemove: string) => {
    setGroupMembers((prev) => prev.filter((item) => item !== emailToRemove));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanMyEmail = myEmail.trim().toLowerCase();
    const cleanDisplayName = displayNameInput.trim();
    if (!cleanDisplayName) {
      setErrorMsg(
        chatKind === 'group'
          ? 'Please enter a display name for this group.'
          : 'Please enter what name should be displayed for this chat.'
      );
      displayNameRef.current?.focus();
      return;
    }

    let targetChatId = '';
    let resolvedGroupMembers: string[] | undefined;

    if (chatKind === 'group') {
      const pendingDraft = groupMemberDraft.trim().toLowerCase();
      let finalMembers = [...groupMembers];
      if (pendingDraft) {
        if (!isValidEmailAddress(pendingDraft)) {
          setErrorMsg('Please enter a valid member mail ID before creating the group.');
          groupMemberInputRef.current?.focus();
          return;
        }
        if (pendingDraft !== cleanMyEmail && !finalMembers.includes(pendingDraft)) {
          finalMembers.push(pendingDraft);
        }
      }

      if (finalMembers.length === 0) {
        setErrorMsg('Add at least 1 other member mail ID to create a group chat.');
        groupMemberInputRef.current?.focus();
        return;
      }

      resolvedGroupMembers = normalizeGroupMembers(finalMembers, cleanMyEmail);
      targetChatId =
        isEditingExisting && isGroupChatId(initialEmail)
          ? initialEmail.trim().toLowerCase()
          : buildGroupChatId(cleanDisplayName);
    } else {
      targetChatId = (isEditingExisting ? initialEmail : recipientEmailInput)
        .trim()
        .toLowerCase();

      if (!targetChatId || !isValidEmailAddress(targetChatId)) {
        setErrorMsg('Please enter a valid recipient mail ID (e.g. friend@gmail.com).');
        emailInputRef.current?.focus();
        return;
      }

      if (targetChatId === cleanMyEmail) {
        setErrorMsg('You cannot start a chat with yourself.');
        emailInputRef.current?.focus();
        return;
      }
    }

    const cleanPrompt = personaPrompt.trim();
    if (!cleanPrompt) {
      setErrorMsg('Please choose a preset or describe how messages in this chat should sound.');
      textareaRef.current?.focus();
      return;
    }

    const matchedPreset = MASKING_PRESETS.find((p) => p.id === selectedPresetId);
    const presetLabel =
      matchedPreset && matchedPreset.id !== 'custom' ? matchedPreset.label : 'Custom Persona';

    onConfirm(targetChatId, {
      enabled: true,
      displayName: cleanDisplayName,
      presetId: selectedPresetId,
      presetLabel,
      personaPrompt: cleanPrompt,
      toneStyle,
      ageProfile: ageProfile.trim() || undefined,
      regionHint: regionHint.trim() || undefined,
      isGroup: chatKind === 'group',
      groupMembers: resolvedGroupMembers,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-masking-modal-title"
    >
      <div
        className={`w-full max-w-xl rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5 max-h-[92dvh] overflow-y-auto border ${
          isDrift
            ? 'bg-[#191512] border-[#332a24] text-[#f2ebe4] font-drift-body'
            : 'bg-[#121620] border-white/15 text-slate-100'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="chat-masking-modal-title"
              className={`text-lg font-bold flex items-center gap-2 ${
                isDrift ? 'font-drift-display text-[#f6f0ea]' : 'text-white'
              }`}
            >
              <Lock
                className={`w-4 h-4 shrink-0 ${isDrift ? 'text-[#d4532b]' : 'text-purple-400'}`}
              />
              <span>
                {isEditingExisting
                  ? chatKind === 'group'
                    ? 'Update Masked Group Setup'
                    : 'Update Masked Chat Setup'
                  : 'New Masked Chat Setup'}
              </span>
            </h2>
            <p
              className={`text-xs leading-relaxed ${
                isDrift ? 'text-[#9c8f84]' : 'text-slate-400'
              }`}
            >
              Choose the display alias, tone, age voice, and local region so cover conversations stay 100% realistic and indistinguishable. Real names and mail IDs stay hidden.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close masking setup"
            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isDrift
                ? 'text-[#9c8f84] hover:text-[#f6f0ea] hover:bg-[#241e1a]'
                : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isEditingExisting && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setChatKind('direct');
                  setErrorMsg(null);
                }}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  chatKind === 'direct'
                    ? isDrift
                      ? 'bg-[#2a1d17] border-[#d4532b] text-[#f6f0ea]'
                      : 'bg-purple-500/20 border-purple-400/70 text-white'
                    : isDrift
                    ? 'bg-[#14110f] border-[#2b231e] text-[#9c8f84]'
                    : 'bg-[#090b10] border-white/10 text-slate-400'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Direct (1-on-1)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setChatKind('group');
                  setErrorMsg(null);
                }}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  chatKind === 'group'
                    ? isDrift
                      ? 'bg-[#2a1d17] border-[#d4532b] text-[#f6f0ea]'
                      : 'bg-purple-500/20 border-purple-400/70 text-white'
                    : isDrift
                    ? 'bg-[#14110f] border-[#2b231e] text-[#9c8f84]'
                    : 'bg-[#090b10] border-white/10 text-slate-400'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Group Chat</span>
              </button>
            </div>
          )}

          {!isEditingExisting && chatKind === 'direct' && (
            <div className="space-y-1.5">
              <label
                htmlFor="masking-recipient-email"
                className={`block text-xs font-medium ${
                  isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
                }`}
              >
                Recipient Mail ID
              </label>
              <div className="relative">
                <Mail
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDrift ? 'text-[#7d7066]' : 'text-slate-500'
                  }`}
                />
                <input
                  ref={emailInputRef}
                  id="masking-recipient-email"
                  type="email"
                  value={recipientEmailInput}
                  onChange={(e) => {
                    setRecipientEmailInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="friend@gmail.com"
                  autoComplete="off"
                  className={`w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border text-sm focus:outline-none ${
                    isDrift
                      ? 'bg-[#120f0d] border-[#2f2722] focus:border-[#d4532b] text-[#f6f0ea] placeholder-[#6c6057]'
                      : 'bg-[#090b10] border-white/10 focus:border-purple-400 text-white placeholder-slate-500'
                  }`}
                />
              </div>
            </div>
          )}

          {chatKind === 'group' && !isEditingExisting && (
            <div className="space-y-2">
              <label
                htmlFor="masking-group-member"
                className={`block text-xs font-medium ${
                  isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
                }`}
              >
                Add Group Members (by Mail ID)
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Mail
                    className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                      isDrift ? 'text-[#7d7066]' : 'text-slate-500'
                    }`}
                  />
                  <input
                    ref={groupMemberInputRef}
                    id="masking-group-member"
                    type="email"
                    value={groupMemberDraft}
                    onChange={(e) => {
                      setGroupMemberDraft(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addGroupMemberEmail();
                      }
                    }}
                    placeholder="classmate1@gmail.com"
                    autoComplete="off"
                    className={`w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border text-sm focus:outline-none ${
                      isDrift
                        ? 'bg-[#120f0d] border-[#2f2722] focus:border-[#d4532b] text-[#f6f0ea] placeholder-[#6c6057]'
                        : 'bg-[#090b10] border-white/10 focus:border-purple-400 text-white placeholder-slate-500'
                    }`}
                  />
                </div>
                <button
                  type="button"
                  onClick={addGroupMemberEmail}
                  className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0 ${
                    isDrift
                      ? 'border-[#3a2f28] bg-[#231b17] text-[#f6f0ea] hover:border-[#d4532b]'
                      : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {groupMembers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {groupMembers.map((memberEmail, index) => (
                    <span
                      key={memberEmail}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border ${
                        isDrift
                          ? 'bg-[#221a16] border-[#3c2f27] text-[#e8dfd6]'
                          : 'bg-purple-500/15 border-purple-400/40 text-purple-200'
                      }`}
                    >
                      <span>Member {index + 1}: {memberEmail}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveGroupMember(memberEmail)}
                        aria-label={`Remove ${memberEmail}`}
                        className="hover:text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="masking-display-name"
                className={`block text-xs font-medium ${
                  isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
                }`}
              >
                {chatKind === 'group'
                  ? 'What group name should be displayed?'
                  : 'What name should be displayed?'}
              </label>
              <span className={`text-[11px] ${isDrift ? 'text-[#8f8277]' : 'text-slate-400'}`}>
                Real names stay hidden
              </span>
            </div>
            <input
              ref={displayNameRef}
              id="masking-display-name"
              type="text"
              value={displayNameInput}
              onChange={(e) => {
                setDisplayNameInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={
                chatKind === 'group'
                  ? 'e.g., Chem Lab Group, Study Squad'
                  : 'e.g., Maya (Bio Class), Prof. Rao, Uncle Sam'
              }
              autoComplete="off"
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-sm focus:outline-none ${
                isDrift
                  ? 'bg-[#120f0d] border-[#2f2722] focus:border-[#d4532b] text-[#f6f0ea] placeholder-[#6c6057]'
                  : 'bg-[#090b10] border-white/10 focus:border-purple-400 text-white placeholder-slate-500'
              }`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span
                className={`block text-xs font-medium ${
                  isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
                }`}
              >
                Conversation Tone
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['casual', 'professional'] as ChatToneStyle[]).map((tone) => {
                  const active = toneStyle === tone;
                  return (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => setToneStyle(tone)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        active
                          ? isDrift
                            ? 'bg-[#2a1d17] border-[#d4532b] text-[#f6f0ea]'
                            : 'bg-purple-500/20 border-purple-400/70 text-white'
                          : isDrift
                          ? 'bg-[#14110f] border-[#2b231e] text-[#9c8f84]'
                          : 'bg-[#090b10] border-white/10 text-slate-400'
                      }`}
                    >
                      {tone}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="masking-region"
                className={`block text-xs font-medium ${
                  isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
                }`}
              >
                City / Region (Holidays, News, Cafes)
              </label>
              <div className="relative">
                <Globe
                  className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDrift ? 'text-[#7d7066]' : 'text-slate-500'
                  }`}
                />
                <input
                  id="masking-region"
                  type="text"
                  value={regionHint}
                  onChange={(e) => setRegionHint(e.target.value)}
                  placeholder={suggestedRegion || 'e.g., Bengaluru, India or New York'}
                  autoComplete="off"
                  className={`w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-xl border text-xs focus:outline-none ${
                    isDrift
                      ? 'bg-[#120f0d] border-[#2f2722] focus:border-[#d4532b] text-[#f6f0ea] placeholder-[#6c6057]'
                      : 'bg-[#090b10] border-white/10 focus:border-purple-400 text-white placeholder-slate-500'
                  }`}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="masking-age-profile"
                className={`block text-xs font-medium ${
                  isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
                }`}
              >
                Age / Voice Profile
              </label>
              <span className={`text-[11px] ${isDrift ? 'text-[#8f8277]' : 'text-slate-400'}`}>
                Enables authentic Gen-Z slang when peer/teen
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {AGE_CHIPS.map((chip) => {
                const active = ageProfile.trim() === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setAgeProfile(chip)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? isDrift
                          ? 'bg-[#2a1d17] border-[#d4532b] text-[#f6f0ea]'
                          : 'bg-purple-500/20 border-purple-400/70 text-white'
                        : isDrift
                        ? 'bg-[#14110f] border-[#2b231e] text-[#b4a79d]'
                        : 'bg-[#090b10] border-white/10 text-slate-300'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
            <input
              id="masking-age-profile"
              type="text"
              value={ageProfile}
              onChange={(e) => setAgeProfile(e.target.value)}
              placeholder="e.g., 18 yr old high school senior, Gen-Z college classmate, 45 yr old uncle..."
              autoComplete="off"
              className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl border text-xs focus:outline-none ${
                isDrift
                  ? 'bg-[#120f0d] border-[#2f2722] focus:border-[#d4532b] text-[#f6f0ea] placeholder-[#6c6057]'
                  : 'bg-[#090b10] border-white/10 focus:border-purple-400 text-white placeholder-slate-500'
              }`}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-xs font-medium ${isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'}`}
              >
                How should messages be masked?
              </span>
              <span className={`text-[11px] ${isDrift ? 'text-[#8f8277]' : 'text-slate-400'}`}>
                Pick a role or customize
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MASKING_PRESETS.map((preset) => {
                const Icon = preset.icon;
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                      active
                        ? isDrift
                          ? 'bg-[#2a1d17] border-[#d4532b] text-[#f6f0ea]'
                          : 'bg-purple-500/20 border-purple-400/70 text-white'
                        : isDrift
                        ? 'bg-[#14110f] border-[#2b231e] hover:border-[#493b33] text-[#d5c8bd]'
                        : 'bg-[#090b10] border-white/10 hover:border-white/25 text-slate-300'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active
                          ? isDrift
                            ? 'text-[#d4532b]'
                            : 'text-purple-300'
                          : isDrift
                          ? 'text-[#8f8277]'
                          : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{preset.label}</div>
                      <div
                        className={`text-[11px] truncate ${
                          isDrift ? 'text-[#8f8277]' : 'text-slate-400'
                        }`}
                      >
                        {preset.hint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="masking-persona-prompt"
              className={`block text-xs font-medium ${
                isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
              }`}
            >
              Masking Persona &amp; Cover Style
            </label>
            <textarea
              ref={textareaRef}
              id="masking-persona-prompt"
              rows={3}
              value={personaPrompt}
              onChange={(e) => {
                setPersonaPrompt(e.target.value);
                if (selectedPresetId !== 'custom') {
                  const matched = MASKING_PRESETS.find((p) => p.prompt === e.target.value);
                  if (!matched) setSelectedPresetId('custom');
                }
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="e.g., Act as a classmate in my school sharing lecture notes, checking tomorrow's school holiday, and talking about local cafes..."
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm leading-relaxed focus:outline-none resize-y ${
                isDrift
                  ? 'bg-[#120f0d] border-[#2f2722] focus:border-[#d4532b] text-[#f6f0ea] placeholder-[#6c6057]'
                  : 'bg-[#090b10] border-white/10 focus:border-purple-400 text-white placeholder-slate-500'
              }`}
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isDrift
                    ? 'border-[#332a24] bg-[#14110f] text-[#cbbeb3] hover:text-[#f6f0ea]'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                Cancel
              </button>

              <button
                type="submit"
                className={`min-h-[42px] px-4 py-2 rounded-xl text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isDrift ? 'bg-[#d4532b] hover:bg-[#e15e35]' : 'bg-[#3b1d6e] hover:bg-[#4b278a]'
                }`}
              >
                {isEditingExisting
                  ? 'Save Masking'
                  : chatKind === 'group'
                  ? isDrift
                    ? 'Create Masked Group Reel'
                    : 'Create Masked Group'
                  : isDrift
                  ? 'Create Masked Reel'
                  : 'Create Masked Chat'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
