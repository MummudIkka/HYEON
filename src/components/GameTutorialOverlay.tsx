import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Gamepad2,
  KeyRound,
  Layers,
  Lock,
  MessageSquare,
  MousePointerClick,
  QrCode,
  Shield,
  Sparkles,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { MchatUiMode } from '../types';

export interface TutorialStepSpec {
  id: string;
  selector: string;
  category: string;
  title: string;
  whatItDoes: string;
  howToUse: string;
  tip?: string;
  driftPane?: 'reels' | 'stream' | 'branch';
  icon:
    | 'gamepad'
    | 'shield'
    | 'users'
    | 'chat'
    | 'rule'
    | 'key'
    | 'lock'
    | 'timer'
    | 'layers'
    | 'qr'
    | 'sparkles'
    | 'compass';
}

interface GameTutorialOverlayProps {
  mode: 'closed' | 'prompt' | 'active';
  uiMode: MchatUiMode;
  hasActiveChat: boolean;
  controlsHiddenByDefault: boolean;
  revealRuleSummary: string;
  controlsHideSummary: string;
  onStartTutorial: () => void;
  onSkipTutorial: () => void;
  onFinishTutorial: () => void;
  onRequestDriftPane?: (pane: 'reels' | 'stream' | 'branch') => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

function renderStepIcon(icon: TutorialStepSpec['icon'], isDrift: boolean) {
  const accent = isDrift ? 'text-[#d4532b]' : 'text-purple-300';
  switch (icon) {
    case 'shield':
      return <Shield className={`w-4 h-4 ${accent}`} />;
    case 'users':
      return <Users className={`w-4 h-4 ${accent}`} />;
    case 'chat':
      return <MessageSquare className={`w-4 h-4 ${accent}`} />;
    case 'rule':
      return <MousePointerClick className={`w-4 h-4 ${accent}`} />;
    case 'key':
      return <KeyRound className={`w-4 h-4 ${accent}`} />;
    case 'lock':
      return <Lock className={`w-4 h-4 ${accent}`} />;
    case 'timer':
      return <Timer className={`w-4 h-4 ${accent}`} />;
    case 'layers':
      return <Layers className={`w-4 h-4 ${accent}`} />;
    case 'qr':
      return <QrCode className={`w-4 h-4 ${accent}`} />;
    case 'sparkles':
      return <Sparkles className={`w-4 h-4 ${accent}`} />;
    case 'compass':
      return <Compass className={`w-4 h-4 ${accent}`} />;
    default:
      return <Gamepad2 className={`w-4 h-4 ${accent}`} />;
  }
}

export const GameTutorialOverlay: React.FC<GameTutorialOverlayProps> = ({
  mode,
  uiMode,
  hasActiveChat,
  controlsHiddenByDefault,
  revealRuleSummary,
  controlsHideSummary,
  onStartTutorial,
  onSkipTutorial,
  onFinishTutorial,
  onRequestDriftPane,
}) => {
  const isDrift = uiMode === 'drift';
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const steps: TutorialStepSpec[] = useMemo(() => {
    if (isDrift) {
      return [
        {
          id: 'drift-brand',
          selector: '[data-tour="drift-brand"]',
          category: 'COMMAND TRIGGER',
          title: 'Drift Title & Secret Controls Lock',
          whatItDoes:
            'Acts as your studio header and secret switch to show or hide masking, reveal-rule, and camouflage controls.',
          howToUse: `Current controls rule: "${controlsHideSummary}". Create reels while controls are visible to enable LLM masking; reels created while hidden stay normal and unmasked.`,
          tip: controlsHiddenByDefault
            ? 'Your security controls are temporarily unlocked during this walkthrough and will lock back when you finish or skip.'
            : undefined,
          driftPane: 'reels',
          icon: 'shield',
        },
        {
          id: 'drift-reels',
          selector: '[data-tour="drift-reels"]',
          category: 'REELS ROSTER',
          title: 'Active Reels & + New Reel (Direct or Group)',
          whatItDoes:
            'Lists all your Direct and Group reels with their safe cover preview and lets you start new conversations using only a mail ID.',
          howToUse:
            'Click + New reel to start a Direct chat or multi-person Group reel. In unlocked mode, you pick a cover alias, persona, tone, age voice, and local city/region.',
          driftPane: 'reels',
          icon: 'users',
        },
        {
          id: 'drift-decay',
          selector: '[data-tour="drift-decay"]',
          category: 'TEMPORAL DECAY',
          title: 'Decay Window (1h / 6h / 24h)',
          whatItDoes:
            'Controls how quickly passing notes visually fade and blur out over time in your Drift stream.',
          howToUse:
            'Choose 1h, 6h, or 24h decay. Older messages gradually dim until they age past the decay horizon.',
          driftPane: 'reels',
          icon: 'timer',
        },
        {
          id: 'drift-slider',
          selector: '[data-tour="drift-slider"]',
          category: 'TIME SCRUBBER',
          title: 'Time Drift Preview Slider',
          whatItDoes:
            'Lets you scrub forward in time to preview which messages will fade away or disappear later.',
          howToUse:
            'Drag the slider right to simulate future decay on your screen, or slide back to "Now" for live state.',
          driftPane: 'reels',
          icon: 'compass',
        },
        {
          id: 'drift-controls',
          selector: '[data-tour="drift-controls"]',
          category: 'REEL LOADOUT',
          title: 'Masking Persona, Reveal Rule & API Key',
          whatItDoes:
            'Shows per-reel persona settings, your custom secret reveal gesture, and a quick button to swap your Gemini API key.',
          howToUse:
            'Open Masking to tune Casual/Professional tone, age slang, or city. Open Reveal Rule to set tap/hold/like triggers. Use Change API Key to live-verify and swap keys anytime.',
          tip: !hasActiveChat
            ? 'Select or create a reel first to see the per-reel Masking button inside this bar.'
            : undefined,
          driftPane: 'stream',
          icon: 'rule',
        },
        {
          id: 'drift-stream',
          selector: '[data-tour="drift-stream"]',
          category: 'LIVE STREAM',
          title: 'Cover Messages & Secret Reveal',
          whatItDoes:
            'Every masked note displays a context-aware cover message on top while sealing your real message inside.',
          howToUse: `Perform your reveal gesture (${revealRuleSummary}) on any masked card to briefly unlock the real secret payload before it re-locks.`,
          driftPane: 'stream',
          icon: 'chat',
        },
        {
          id: 'drift-composer',
          selector: '[data-tour="drift-composer"]',
          category: 'STEALTH INPUT',
          title: 'Passing Note Composer & Hide Message',
          whatItDoes:
            'Writes your secret note, sends it straight to your contact or group, and generates a seamless AI cover when masking is enabled.',
          howToUse:
            'Flip Hide Message ON so typed letters become invisible over your shoulder while typing. Typing a secret keyword here also toggles hidden controls if configured.',
          driftPane: 'stream',
          icon: 'lock',
        },
        {
          id: 'drift-side-thread',
          selector: '[data-tour="drift-side-thread"]',
          category: 'BRANCH PANEL',
          title: 'Side-thread Branches',
          whatItDoes:
            'Splits off focused sub-conversations attached to any specific message card without cluttering the main reel.',
          howToUse:
            'Click Branch on any stream card to inspect or reply inside its dedicated Side-thread panel, complete with its own Hide toggle and masking.',
          driftPane: 'branch',
          icon: 'layers',
        },
        {
          id: 'drift-utilities',
          selector: '[data-tour="drift-utilities"]',
          category: 'STUDIO UTILITIES',
          title: 'Normal Mode, Camouflage, Lock & QR',
          whatItDoes:
            'Quick-access dock for switching UI themes, arming an AI-generated disguise screen, panic-locking, or sharing an invite QR.',
          howToUse:
            'Set up Security Camouflage (Pacman, Calculator 1337=, Weather, or custom) so Lock disguises your whole screen instantly. Press Ctrl+Shift+U or Esc 5x as emergency unlock.',
          driftPane: 'reels',
          icon: 'qr',
        },
      ];
    }

    return [
      {
        id: 'brand-trigger',
        selector: '[data-tour="brand-trigger"]',
        category: 'COMMAND TRIGGER',
        title: 'HYEON Title & Hidden Controls Switch',
        whatItDoes:
          'Your top bar brand mark doubles as the secret unlock trigger for security controls.',
        howToUse: `Your toggle rule is "${controlsHideSummary}". Chats created while controls are visible stay LLM-masked; chats created while hidden remain ordinary unmasked chats.`,
        tip: controlsHiddenByDefault
          ? 'Hidden controls are temporarily revealed for this tour and will return to hidden mode when you finish or skip.'
          : undefined,
        icon: 'shield',
      },
      {
        id: 'new-chat',
        selector: '[data-tour="new-chat"]',
        category: 'SQUAD BUILDER',
        title: 'Direct & Group Chat Creator',
        whatItDoes:
          'Starts private 1-on-1 threads or multi-member Group chats using just an email address.',
        howToUse:
          'Switch between Direct or Group. When security controls are unlocked, creating a chat opens Persona Masking Setup where you set an alias, conversation style, age voice, and city.',
        icon: 'users',
      },
      {
        id: 'contacts-list',
        selector: '[data-tour="contacts-list"]',
        category: 'INBOX ROSTER',
        title: 'Active Threads & Surface Previews',
        whatItDoes:
          'Displays every Direct and Group conversation alongside its harmless surface cover preview.',
        howToUse:
          'Click any thread to open it. Masked chats display your chosen alias instead of the real email so casual observers never see who you are messaging.',
        icon: 'layers',
      },
      {
        id: 'chat-stream',
        selector: '[data-tour="chat-stream"]',
        category: 'SECRET VAULT STREAM',
        title: 'Cover Story & Ephemeral Reveal',
        whatItDoes:
          'Masked messages display a continuous, time-and-location-aware cover conversation while protecting your real message inside.',
        howToUse: `Use your Reveal Rule ("${revealRuleSummary}") on any masked bubble to briefly reveal its secret payload before it auto-locks.`,
        icon: 'chat',
      },
      {
        id: 'masking-btn',
        selector: '[data-tour="masking-btn"]',
        category: 'PERSONA ENGINE',
        title: 'Per-Chat Masking & Tone Control',
        whatItDoes:
          'Configures how AI writes cover messages specifically for the currently open chat or group.',
        howToUse:
          'Pick Classmate + Notes, Casual Friend, Coworker, or a custom persona, plus Casual/Professional tone, age slang, and local city so replies fit real-world context.',
        tip: !hasActiveChat
          ? 'Select or start any conversation to access this button in the chat header.'
          : undefined,
        icon: 'sparkles',
      },
      {
        id: 'reveal-rule-btn',
        selector: '[data-tour="reveal-rule-btn"]',
        category: 'UNLOCK GESTURE',
        title: 'Reveal Rule Customizer',
        whatItDoes:
          'Defines the secret gesture required to view hidden payloads inside masked messages.',
        howToUse:
          'Choose from multi-click, double-tap, heart/thumbs-up like reaction, long-press hold, timestamp tap, or describe your own rule in plain English.',
        tip: !hasActiveChat
          ? 'Open any conversation to see Reveal Rule in the chat header.'
          : undefined,
        icon: 'rule',
      },
      {
        id: 'api-key-btn',
        selector: '[data-tour="api-key-btn"]',
        category: 'ENGINE POWER',
        title: 'Change Gemini API Key',
        whatItDoes:
          'Lets you live-verify and replace your personal Gemini API key anytime without interrupting your chats.',
        howToUse:
          'Paste a fresh key and click Save & Verify. HYEON tests the key live before saving it across your account.',
        tip: !hasActiveChat
          ? 'Open any conversation to see Change API Key in the chat header.'
          : undefined,
        icon: 'key',
      },
      {
        id: 'composer-bar',
        selector: '[data-tour="composer-bar"]',
        category: 'STEALTH COMPOSER',
        title: 'Message Composer & Hide Message',
        whatItDoes:
          'Encodes your typed secret into a realistic cover message (in masked chats) and syncs it right away.',
        howToUse:
          'Turn ON Hide Message to make characters invisible while typing in public. If your controls-hide rule uses a secret phrase, typing it here toggles controls too.',
        tip: !hasActiveChat
          ? 'Open any conversation to use the composer bar at the bottom.'
          : undefined,
        icon: 'lock',
      },
      {
        id: 'camouflage-btn',
        selector: '[data-tour="camouflage-btn"]',
        category: 'DISGUISE SHIELD',
        title: 'Security Camouflage & Panic Lock',
        whatItDoes:
          'Covers the entire app with a playable disguise (Pacman, Calculator 1337=, Weather app, or custom HTML app).',
        howToUse:
          'Pick a disguise preset and configure how security controls hide. Once enabled, click Lock anytime to snap into the decoy—or press Ctrl+Shift+U / Esc 5x to recover.',
        icon: 'shield',
      },
      {
        id: 'mode-switch',
        selector: '[data-tour="mode-switch"]',
        category: 'WORKSPACE MODE',
        title: 'Switch Between Normal & Drift Mode',
        whatItDoes:
          'Moves you between classic chat layout and Drift Mode with decaying timelines, time scrubber, and branching side-threads.',
        howToUse:
          'Click Drift Mode anytime—your contacts, messages, masking configs, and reveal rules stay synced across both modes.',
        icon: 'gamepad',
      },
      {
        id: 'qr-btn',
        selector: '[data-tour="qr-btn"]',
        category: 'QUICK INVITE',
        title: 'Share Room / QR Code',
        whatItDoes:
          'Generates a shareable room link and scannable QR code so friends can open HYEON quickly on another device.',
        howToUse:
          'Click QR, let your friend scan or copy the invite URL, then add each other by mail ID under New Chat.',
        icon: 'qr',
      },
    ];
  }, [isDrift, hasActiveChat, controlsHiddenByDefault, revealRuleSummary, controlsHideSummary]);

  const clampedIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[clampedIndex];

  useEffect(() => {
    if (mode === 'active') {
      setStepIndex(0);
    }
  }, [mode, isDrift]);

  useEffect(() => {
    if (mode !== 'active' || !currentStep) return;
    if (isDrift && currentStep.driftPane && onRequestDriftPane) {
      onRequestDriftPane(currentStep.driftPane);
    }
  }, [mode, currentStep, isDrift, onRequestDriftPane]);

  const measureTarget = useCallback(() => {
    if (mode !== 'active' || !currentStep) {
      setTargetRect(null);
      return;
    }

    setViewport({ w: window.innerWidth, h: window.innerHeight });

    const candidates = Array.from(
      document.querySelectorAll(currentStep.selector)
    ) as HTMLElement[];
    const el = candidates.find((candidate) => {
      const box = candidate.getBoundingClientRect();
      return box.width >= 4 && box.height >= 4;
    }) || null;

    if (!el) {
      setTargetRect(null);
      return;
    }

    const r = el.getBoundingClientRect();

    const pad = 6;
    const clampedTop = Math.max(4, r.top - pad);
    const clampedLeft = Math.max(4, r.left - pad);
    const maxRight = Math.min(window.innerWidth - 4, r.right + pad);
    const maxBottom = Math.min(window.innerHeight - 4, r.bottom + pad);

    setTargetRect({
      top: clampedTop,
      left: clampedLeft,
      width: Math.max(16, maxRight - clampedLeft),
      height: Math.max(16, maxBottom - clampedTop),
    });
  }, [mode, currentStep]);

  useLayoutEffect(() => {
    if (mode !== 'active' || !currentStep) {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector(currentStep.selector) as HTMLElement | null;
    if (el) {
      try {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      } catch {
        // Ignore unsupported scrollIntoView options
      }
    }

    measureTarget();
    const t1 = window.setTimeout(measureTarget, 80);
    const t2 = window.setTimeout(measureTarget, 260);

    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [mode, currentStep, measureTarget]);

  const handleNext = useCallback(() => {
    if (clampedIndex >= steps.length - 1) {
      onFinishTutorial();
    } else {
      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
    }
  }, [clampedIndex, steps.length, onFinishTutorial]);

  const handlePrev = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (mode === 'closed') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkipTutorial();
      } else if (mode === 'active') {
        if (e.key === 'ArrowRight' || e.key === 'Enter') {
          e.preventDefault();
          handleNext();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handlePrev();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, handleNext, handlePrev, onSkipTutorial]);

  if (mode === 'closed') return null;

  // 1) Initial "Start Tutorial" vs "Skip" Game Briefing Prompt
  if (mode === 'prompt') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-welcome-title"
        className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <div
          className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
            isDrift
              ? 'bg-[#171310] border-[#3d2e26] text-[#f6f0ea]'
              : 'bg-[#0f131d] border-purple-500/35 text-slate-100'
          }`}
        >
          <div
            className={`px-6 pt-6 pb-5 border-b ${
              isDrift ? 'border-[#2c241f]' : 'border-white/10'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                    isDrift
                      ? 'bg-[#2a1c15] border-[#d4532b]/50 text-[#d4532b]'
                      : 'bg-[#231442] border-purple-400/40 text-purple-300'
                  }`}
                >
                  <Gamepad2 className="w-5 h-5" />
                </div>
                <div>
                  <span
                    className={`block text-[11px] font-mono uppercase tracking-[0.16em] ${
                      isDrift ? 'text-[#d4532b]' : 'text-purple-300'
                    }`}
                  >
                    Interactive Field Guide
                  </span>
                  <h2
                    id="tutorial-welcome-title"
                    className="text-lg font-bold tracking-tight mt-0.5"
                  >
                    HYEON Systems Briefing
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onSkipTutorial}
                aria-label="Skip tutorial"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p
              className={`mt-4 text-sm leading-relaxed ${
                isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'
              }`}
            >
              Take a quick interactive walkthrough spotlighting every control on your screen—from
              AI cover personas and secret reveal triggers to invisible typing, camouflage lock,
              and group chats.
            </p>
          </div>

          <div
            className={`px-6 py-4 space-y-3 text-xs ${
              isDrift ? 'bg-[#13100e] text-[#9c8f84]' : 'bg-[#0b0e15] text-slate-400'
            }`}
          >
            <div className="grid grid-cols-3 gap-2 text-center">
              <div
                className={`rounded-xl border px-2 py-2.5 ${
                  isDrift ? 'border-[#2b231e] bg-[#191411]' : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="font-mono font-bold text-sm text-white tabular-nums">
                  {steps.length}
                </div>
                <div className="mt-0.5 text-[11px]">Missions</div>
              </div>
              <div
                className={`rounded-xl border px-2 py-2.5 ${
                  isDrift ? 'border-[#2b231e] bg-[#191411]' : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="font-mono font-bold text-sm text-white">Live</div>
                <div className="mt-0.5 text-[11px]">Spotlight</div>
              </div>
              <div
                className={`rounded-xl border px-2 py-2.5 ${
                  isDrift ? 'border-[#2b231e] bg-[#191411]' : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="font-mono font-bold text-sm text-white">~1 min</div>
                <div className="mt-0.5 text-[11px]">Anytime Replay</div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onSkipTutorial}
                className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  isDrift
                    ? 'border-[#332a24] bg-transparent hover:bg-[#1f1915] text-[#cbbeb3]'
                    : 'border-white/15 bg-white/5 hover:bg-white/10 text-slate-300'
                }`}
              >
                Skip for Now
              </button>
              <button
                type="button"
                onClick={onStartTutorial}
                className={`min-h-[44px] px-5 py-2 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isDrift
                    ? 'bg-[#d4532b] hover:bg-[#e15e35]'
                    : 'bg-[#4f2694] hover:bg-[#5e2fb0]'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
                <span>Start Tutorial</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!currentStep) return null;

  // 2) Smart HUD Card Positioning relative to Target Spotlight
  const cardWidth = Math.min(390, Math.max(280, viewport.w - 24));
  const estCardHeight = 290;

  let cardStyle: React.CSSProperties;
  if (!targetRect) {
    cardStyle = {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: cardWidth,
    };
  } else {
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const placeBelow = spaceBelow >= estCardHeight + 18 || spaceBelow >= spaceAbove;

    const preferredLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2;
    const clampedLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, preferredLeft));

    if (placeBelow && spaceBelow >= 170) {
      const top = Math.min(viewport.h - estCardHeight - 12, targetRect.top + targetRect.height + 14);
      cardStyle = { top: Math.max(12, top), left: clampedLeft, width: cardWidth };
    } else if (!placeBelow && spaceAbove >= 170) {
      const bottom = Math.min(viewport.h - 12, viewport.h - targetRect.top + 14);
      cardStyle = { bottom: Math.max(12, bottom), left: clampedLeft, width: cardWidth };
    } else {
      cardStyle = {
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: cardWidth,
      };
    }
  }

  const maskId = 'hyeon-tutorial-spotlight-mask';
  const accentHex = isDrift ? '#d4532b' : '#a855f7';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tutorial Mission ${clampedIndex + 1} of ${steps.length}: ${currentStep.title}`}
      className="fixed inset-0 z-[95] select-none"
    >
      {/* Dimmed backdrop with crisp cutout around the active UI component */}
      <svg
        width="100%"
        height="100%"
        className="fixed inset-0 w-full h-full pointer-events-auto"
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(4, 6, 12, 0.78)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Game-style tactical target frame around highlighted UI element */}
      {targetRect && (
        <div
          aria-hidden="true"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: `0 0 0 2px ${accentHex}, 0 0 26px ${
              isDrift ? 'rgba(212, 83, 43, 0.45)' : 'rgba(168, 85, 247, 0.45)'
            }`,
          }}
          className="fixed rounded-xl pointer-events-none transition-all duration-200"
        >
          <span
            className="absolute -top-1.5 -left-1.5 w-3 h-3 border-t-2 border-l-2 rounded-tl-sm"
            style={{ borderColor: '#ffffff' }}
          />
          <span
            className="absolute -top-1.5 -right-1.5 w-3 h-3 border-t-2 border-r-2 rounded-tr-sm"
            style={{ borderColor: '#ffffff' }}
          />
          <span
            className="absolute -bottom-1.5 -left-1.5 w-3 h-3 border-b-2 border-l-2 rounded-bl-sm"
            style={{ borderColor: '#ffffff' }}
          />
          <span
            className="absolute -bottom-1.5 -right-1.5 w-3 h-3 border-b-2 border-r-2 rounded-br-sm"
            style={{ borderColor: '#ffffff' }}
          />
        </div>
      )}

      {/* Floating RPG / Tactical Mission Card */}
      <div
        style={cardStyle}
        className={`fixed rounded-2xl border shadow-2xl overflow-hidden transition-all duration-200 ${
          isDrift
            ? 'bg-[#171310] border-[#d4532b]/70 text-[#f6f0ea]'
            : 'bg-[#0f131e] border-purple-400/50 text-slate-100'
        }`}
      >
        {/* Top Mission HUD Header */}
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
            isDrift ? 'border-[#2c241f] bg-[#1b1612]' : 'border-white/10 bg-[#141928]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                isDrift
                  ? 'bg-[#2a1c15] border-[#d4532b]/50'
                  : 'bg-[#241644] border-purple-400/40'
              }`}
            >
              {renderStepIcon(currentStep.icon, isDrift)}
            </div>
            <div className="min-w-0">
              <div
                className={`text-[10px] font-mono uppercase tracking-[0.14em] truncate ${
                  isDrift ? 'text-[#d4532b]' : 'text-purple-300'
                }`}
              >
                Mission {String(clampedIndex + 1).padStart(2, '0')} /{' '}
                {String(steps.length).padStart(2, '0')} · {currentStep.category}
              </div>
              <h3 className="text-sm font-bold leading-snug truncate">{currentStep.title}</h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkipTutorial}
            title="Exit tutorial (Esc)"
            aria-label="Close tutorial"
            className="min-h-[34px] min-w-[34px] rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Game Progress Bar */}
        <div className="px-4 pt-2.5 flex items-center gap-1" aria-hidden="true">
          {steps.map((step, idx) => {
            const done = idx < clampedIndex;
            const current = idx === clampedIndex;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Jump to step ${idx + 1}: ${step.title}`}
                className={`h-1.5 flex-1 rounded-full transition-all cursor-pointer ${
                  current
                    ? isDrift
                      ? 'bg-[#d4532b]'
                      : 'bg-purple-400'
                    : done
                    ? isDrift
                      ? 'bg-[#d4532b]/50'
                      : 'bg-purple-500/45'
                    : isDrift
                    ? 'bg-[#2c241f]'
                    : 'bg-white/10'
                }`}
              />
            );
          })}
        </div>

        {/* Briefing Body */}
        <div className="px-4 py-3.5 space-y-2.5 text-xs leading-relaxed">
          <div
            className={`rounded-xl border px-3 py-2 ${
              isDrift ? 'border-[#2b231e] bg-[#13100e]' : 'border-white/10 bg-[#0b0e15]'
            }`}
          >
            <span
              className={`block text-[10px] font-mono uppercase tracking-wider mb-0.5 ${
                isDrift ? 'text-[#9c8f84]' : 'text-slate-400'
              }`}
            >
              What It Does
            </span>
            <p className={isDrift ? 'text-[#e8dfd6]' : 'text-slate-200'}>
              {currentStep.whatItDoes}
            </p>
          </div>

          <div
            className={`rounded-xl border px-3 py-2 ${
              isDrift ? 'border-[#2b231e] bg-[#13100e]' : 'border-white/10 bg-[#0b0e15]'
            }`}
          >
            <span
              className={`block text-[10px] font-mono uppercase tracking-wider mb-0.5 ${
                isDrift ? 'text-[#d4532b]' : 'text-purple-300'
              }`}
            >
              How To Use It
            </span>
            <p className={isDrift ? 'text-[#cbbeb3]' : 'text-slate-300'}>{currentStep.howToUse}</p>
          </div>

          {currentStep.tip && (
            <p
              className={`text-[11px] font-mono px-1 ${
                isDrift ? 'text-[#d4532b]' : 'text-purple-300'
              }`}
            >
              {currentStep.tip}
            </p>
          )}
        </div>

        {/* Tactical Action Bar */}
        <div
          className={`px-4 py-3 border-t flex items-center justify-between gap-2 ${
            isDrift ? 'border-[#2c241f] bg-[#14110f]' : 'border-white/10 bg-[#0b0e15]'
          }`}
        >
          <button
            type="button"
            onClick={onSkipTutorial}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              isDrift
                ? 'text-[#9c8f84] hover:text-[#f6f0ea] hover:bg-[#1f1915]'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            Skip Tutorial
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              disabled={clampedIndex === 0}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 disabled:opacity-35 transition-colors cursor-pointer ${
                isDrift
                  ? 'border-[#332a24] bg-[#1a1512] hover:border-[#d4532b] text-[#e8dfd6]'
                  : 'border-white/15 bg-white/5 hover:bg-white/10 text-slate-200'
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer ${
                isDrift
                  ? 'bg-[#d4532b] hover:bg-[#e15e35]'
                  : 'bg-[#4f2694] hover:bg-[#5e2fb0]'
              }`}
            >
              <span>{clampedIndex >= steps.length - 1 ? 'Finish Mission' : 'Next'}</span>
              {clampedIndex < steps.length - 1 && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
