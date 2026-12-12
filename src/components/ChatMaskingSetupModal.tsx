import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Check,
  GraduationCap,
  Lock,
  PenLine,
  User,
  Users,
  X,
} from 'lucide-react';
import { ChatMaskingConfig, KnownPersonProfile, MchatUiMode } from '../types';
import {
  buildLocalContactEmail,
  filterOtherProfiles,
  resolvePersonInput,
} from '../utils/personLookup';

interface ChatMaskingSetupModalProps {
  isOpen: boolean;
  initialEmail: string;
  myEmail: string;
  knownProfiles: KnownPersonProfile[];
  uiMode: MchatUiMode;
  existingConfig?: ChatMaskingConfig | null;
  isEditingExisting?: boolean;
  onClose: () => void;
  onConfirm: (partnerEmail: string, config: ChatMaskingConfig) => void;
}

const MASKING_PRESETS = [
  {
    id: 'classmate',
    label: 'Classmate + Notes',
    hint: 'School peer · shares class notes',
    icon: GraduationCap,
    prompt:
      'Act as a close classmate at my school. Keep texts casual, realistic, and continuous like real students talking about classes, quizzes, and homework, and naturally include sending/sharing class notes, notebook photos, study guides, or PDFs.',
  },
  {
    id: 'teacher',
    label: 'Teacher / Prof',
    hint: 'Assignments & syllabus updates',
    icon: BookOpen,
    prompt:
      'Act as a school teacher or professor messaging naturally about assignments, grading rubrics, study sheets, reading pages, and class announcements.',
  },
  {
    id: 'relative',
    label: 'Uncle / Relative',
    hint: 'Warm family & weekend plans',
    icon: Users,
    prompt:
      'Act as an uncle or close family relative checking in naturally about family news, weekend dinners, errands, recipes, and visits.',
  },
  {
    id: 'coworker',
    label: 'Coworker',
    hint: 'Projects, docs & schedules',
    icon: Briefcase,
    prompt:
      'Act as a friendly coworker discussing ongoing project tasks, meeting timings, shared docs, and daily work updates.',
  },
  {
    id: 'custom',
    label: 'Custom Persona',
    hint: 'Write your own scenario',
    icon: PenLine,
    prompt: '',
  },
];

export const ChatMaskingSetupModal: React.FC<ChatMaskingSetupModalProps> = ({
  isOpen,
  initialEmail,
  myEmail,
  knownProfiles,
  uiMode,
  existingConfig,
  isEditingExisting = false,
  onClose,
  onConfirm,
}) => {
  const [selectedEmail, setSelectedEmail] = useState(initialEmail);
  const [personQuery, setPersonQuery] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('classmate');
  const [personaPrompt, setPersonaPrompt] = useState<string>(MASKING_PRESETS[0].prompt);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [allowUnregisteredName, setAllowUnregisteredName] = useState(false);

  const personInputRef = useRef<HTMLInputElement>(null);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isDrift = uiMode === 'drift';

  const matchingPeople = useMemo(
    () => filterOtherProfiles(knownProfiles, myEmail, personQuery),
    [knownProfiles, myEmail, personQuery]
  );

  useEffect(() => {
    if (!isOpen) return;

    const cleanInitial = initialEmail.trim().toLowerCase();
    setSelectedEmail(cleanInitial);
    setAllowUnregisteredName(false);
    setErrorMsg(null);

    if (cleanInitial) {
      const matched = knownProfiles.find(
        (p) => p.email.trim().toLowerCase() === cleanInitial
      );
      setPersonQuery(matched?.name || '');
    } else {
      setPersonQuery('');
    }

    if (existingConfig?.displayName?.trim()) {
      setDisplayNameInput(existingConfig.displayName.trim());
    } else {
      setDisplayNameInput('');
    }

    if (existingConfig?.personaPrompt?.trim()) {
      setSelectedPresetId(existingConfig.presetId || 'custom');
      setPersonaPrompt(existingConfig.personaPrompt);
    } else {
      setSelectedPresetId(MASKING_PRESETS[0].id);
      setPersonaPrompt(MASKING_PRESETS[0].prompt);
    }

    window.setTimeout(() => {
      if (!isEditingExisting && !cleanInitial) {
        personInputRef.current?.focus();
      } else {
        displayNameRef.current?.focus();
      }
    }, 20);
  }, [isOpen, initialEmail, existingConfig, isEditingExisting, knownProfiles]);

  if (!isOpen) return null;

  const handleSelectPerson = (person: KnownPersonProfile) => {
    setSelectedEmail(person.email.trim().toLowerCase());
    setPersonQuery(person.name);
    setAllowUnregisteredName(false);
    setErrorMsg(null);
    displayNameRef.current?.focus();
  };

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
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    let targetEmail = selectedEmail.trim().toLowerCase();
    if (!isEditingExisting && !targetEmail) {
      const resolved = resolvePersonInput(personQuery, knownProfiles, myEmail);
      if (resolved.status === 'matched' && resolved.profile) {
        targetEmail = resolved.profile.email.trim().toLowerCase();
      } else if (resolved.status === 'self') {
        setErrorMsg('You cannot start a chat with yourself.');
        return;
      } else if (resolved.status === 'ambiguous') {
        setErrorMsg('Multiple people match that name. Tap the person from the list above.');
        return;
      } else if (resolved.status === 'not_found') {
        if (allowUnregisteredName && personQuery.trim()) {
          targetEmail = buildLocalContactEmail(personQuery);
        } else {
          setErrorMsg(
            `No registered user named "${personQuery.trim()}" found yet. Pick a person above or use the option below.`
          );
          return;
        }
      } else {
        setErrorMsg("Please enter or choose the person's name to chat with.");
        return;
      }
    }

    if (!targetEmail) {
      setErrorMsg("Please choose who you're chatting with.");
      return;
    }

    const cleanDisplayName = displayNameInput.trim();
    if (!cleanDisplayName) {
      setErrorMsg('Please enter what name should be displayed for this chat.');
      displayNameRef.current?.focus();
      return;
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

    onConfirm(targetEmail, {
      enabled: true,
      displayName: cleanDisplayName,
      presetId: selectedPresetId,
      presetLabel,
      personaPrompt: cleanPrompt,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDisableMasking = () => {
    const targetEmail = selectedEmail.trim().toLowerCase();
    if (!targetEmail) return;
    onConfirm(targetEmail, {
      enabled: false,
      presetId: 'plain',
      presetLabel: 'Plain Chat',
      personaPrompt: '',
      updatedAt: new Date().toISOString(),
    });
  };

  const showCreateLocalFallback =
    !isEditingExisting &&
    !selectedEmail &&
    personQuery.trim().length >= 2 &&
    resolvePersonInput(personQuery, knownProfiles, myEmail).status === 'not_found';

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
                {isEditingExisting ? 'Update Masked Chat Setup' : 'New Masked Chat Setup'}
              </span>
            </h2>
            <p
              className={`text-xs leading-relaxed ${
                isDrift ? 'text-[#9c8f84]' : 'text-slate-400'
              }`}
            >
              Choose the display alias shown in chat and tell the LLM who you should sound like. Real names and mail IDs stay completely hidden.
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
            <div className="space-y-2">
              <label
                htmlFor="masking-person-name"
                className={`block text-xs font-medium ${
                  isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
                }`}
              >
                Person&apos;s Name
              </label>
              <div className="relative">
                <User
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isDrift ? 'text-[#7d7066]' : 'text-slate-500'
                  }`}
                />
                <input
                  ref={personInputRef}
                  id="masking-person-name"
                  type="text"
                  value={personQuery}
                  onChange={(e) => {
                    setPersonQuery(e.target.value);
                    setSelectedEmail('');
                    setAllowUnregisteredName(false);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Type person's name..."
                  autoComplete="off"
                  className={`w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border text-sm focus:outline-none ${
                    isDrift
                      ? 'bg-[#120f0d] border-[#2f2722] focus:border-[#d4532b] text-[#f6f0ea] placeholder-[#6c6057]'
                      : 'bg-[#090b10] border-white/10 focus:border-purple-400 text-white placeholder-slate-500'
                  }`}
                />
              </div>

              {matchingPeople.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {matchingPeople.slice(0, 8).map((person) => {
                    const isSelected =
                      selectedEmail.trim().toLowerCase() === person.email.trim().toLowerCase();
                    return (
                      <button
                        key={person.email}
                        type="button"
                        onClick={() => handleSelectPerson(person)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isSelected
                            ? isDrift
                              ? 'bg-[#2a1d17] border-[#d4532b] text-[#f6f0ea]'
                              : 'bg-purple-500/20 border-purple-400/70 text-white'
                            : isDrift
                            ? 'bg-[#14110f] border-[#2b231e] hover:border-[#493b33] text-[#cbbeb3]'
                            : 'bg-[#090b10] border-white/10 hover:border-white/25 text-slate-300'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 shrink-0" />}
                        <span>{person.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {showCreateLocalFallback && (
                <button
                  type="button"
                  onClick={() => {
                    setAllowUnregisteredName(true);
                    setSelectedEmail(buildLocalContactEmail(personQuery));
                    setErrorMsg(null);
                    displayNameRef.current?.focus();
                  }}
                  className={`text-xs underline underline-offset-2 cursor-pointer ${
                    isDrift
                      ? 'text-[#d4532b] hover:text-[#e96c45]'
                      : 'text-purple-300 hover:text-purple-200'
                  }`}
                >
                  Start chat with &ldquo;{personQuery.trim()}&rdquo; as a new contact
                </button>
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
                What name should be displayed?
              </label>
              <span className={`text-[11px] ${isDrift ? 'text-[#8f8277]' : 'text-slate-400'}`}>
                Real name stays hidden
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
              placeholder="e.g., Maya (Bio Class), Prof. Rao, Uncle Sam"
              autoComplete="off"
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-sm focus:outline-none ${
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
              placeholder="e.g., Act as a classmate in my school sharing lecture notes, homework questions, and lab sheets continuously..."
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {isEditingExisting && existingConfig?.enabled ? (
              <button
                type="button"
                onClick={handleDisableMasking}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isDrift
                    ? 'border-[#332a24] bg-[#14110f] text-[#9c8f84] hover:text-[#f6f0ea]'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                Turn Off Masking
              </button>
            ) : (
              <span />
            )}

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
