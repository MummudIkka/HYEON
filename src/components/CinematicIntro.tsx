import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface CinematicIntroProps {
  onComplete: () => void;
}

const BRAND_LETTERS = ['H', 'Y', 'E', 'O', 'N'];

export const CinematicIntro: React.FC<CinematicIntroProps> = ({ onComplete }) => {
  const prefersReducedMotion = useReducedMotion();
  const [isExiting, setIsExiting] = useState(false);
  const completedRef = useRef(false);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setIsExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, prefersReducedMotion ? 160 : 520);
  }, [onComplete, prefersReducedMotion]);

  useEffect(() => {
    const autoDurationMs = prefersReducedMotion ? 900 : 3250;
    const timer = window.setTimeout(() => {
      finishIntro();
    }, autoDurationMs);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        finishIntro();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [finishIntro, prefersReducedMotion]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{
        opacity: isExiting ? 0 : 1,
        scale: isExiting && !prefersReducedMotion ? 1.018 : 1,
      }}
      transition={{
        duration: prefersReducedMotion ? 0.16 : 0.52,
        ease: [0.16, 1, 0.3, 1],
      }}
      aria-label="HYEON intro sequence"
      className="fixed inset-0 z-[9990] bg-[#0d0b0a] text-[#f6f0ea] flex flex-col items-center justify-center px-6 overflow-hidden select-none"
    >
      {/* Subtle radial stage depth using compositor-only opacity */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: prefersReducedMotion ? 0.2 : 1.4, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 46%, rgba(212, 83, 43, 0.11) 0%, rgba(20, 17, 15, 0.45) 42%, rgba(13, 11, 10, 0.98) 78%)',
        }}
      />

      {/* Minimal architectural corner frames */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.45 }}
        transition={{ duration: 0.9, delay: 0.15 }}
        className="pointer-events-none absolute inset-5 sm:inset-8 border border-[#2a231e]/80 rounded-2xl"
      />

      {/* Center Editorial Title Lockup */}
      <div className="relative z-10 w-full max-w-2xl flex flex-col items-center text-center">
        {/* Top delicate hairline aperture */}
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{
            duration: prefersReducedMotion ? 0.2 : 0.85,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="w-24 h-px bg-[#d4532b]/80 mb-8 origin-center"
        />

        {/* Staggered letterform reveal */}
        <h1
          aria-label="HYEON"
          className="font-drift-display font-bold text-5xl sm:text-7xl md:text-[5.25rem] tracking-[0.22em] pl-[0.22em] text-[#f6f0ea] leading-none flex items-center justify-center"
        >
          {BRAND_LETTERS.map((letter, idx) => (
            <motion.span
              key={letter + idx}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 22, filter: 'blur(6px)' }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, y: 0, filter: 'blur(0px)' }
              }
              transition={{
                duration: prefersReducedMotion ? 0.2 : 0.72,
                delay: prefersReducedMotion ? 0 : 0.18 + idx * 0.085,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="inline-block"
            >
              {letter}
            </motion.span>
          ))}
        </h1>

        {/* Sweeping architectural rule */}
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{
            duration: prefersReducedMotion ? 0.2 : 0.95,
            delay: prefersReducedMotion ? 0.05 : 0.68,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="w-full max-w-sm h-px bg-[#2d2621] mt-7 mb-6 origin-center relative overflow-hidden"
        >
          <motion.span
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{
              duration: prefersReducedMotion ? 0.4 : 2.35,
              delay: prefersReducedMotion ? 0.1 : 0.8,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="block w-full h-full bg-[#d4532b] origin-left"
          />
        </motion.div>

        {/* Quiet editorial statement */}
        <motion.p
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0.2 : 0.65,
            delay: prefersReducedMotion ? 0.08 : 1.0,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="font-drift-body text-sm sm:text-base text-[#e6ddd5] tracking-wide max-w-md text-balance"
        >
          Private conversations, hidden in plain sight.
        </motion.p>

        {/* Unboxed quiet metadata line */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: prefersReducedMotion ? 0.2 : 0.6,
            delay: prefersReducedMotion ? 0.12 : 1.32,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="mt-3 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs font-drift-mono text-[#8f8277]"
        >
          <span>Cover-masked prose</span>
          <span aria-hidden="true">·</span>
          <span>Ephemeral reveal</span>
          <span aria-hidden="true">·</span>
          <span>Camouflage ready</span>
        </motion.div>
      </div>

      {/* Bottom-right Skip action */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: prefersReducedMotion ? 0.1 : 0.55 }}
        className="absolute bottom-8 right-7 sm:bottom-11 sm:right-12 z-10"
      >
        <button
          type="button"
          onClick={finishIntro}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-[#2d2621] bg-[#161210]/85 hover:border-[#d4532b]/70 hover:text-[#f6f0ea] text-xs font-medium text-[#b4a79b] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4532b]"
        >
          <span>Enter HYEON</span>
          <ArrowRight className="w-3.5 h-3.5 text-[#d4532b]" />
        </button>
      </motion.div>
    </motion.div>
  );
};
