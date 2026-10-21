import React, { useState, useEffect, useRef } from 'react';
import { Timer, EyeOff, Check, CheckCheck, Play, Pause, Volume2, Smile, Heart, ThumbsUp } from 'lucide-react';
import { SecretMessage, GestureTriggerProtocol } from '../types';

interface MessageBubbleProps {
  message: SecretMessage;
  isUnlocked: boolean; // if false, only mundane layer is ever visible unless trigger bypassed
  ttlSeconds: number; // 5 to 10 seconds
  microGestureType: 'long-press' | 'double-tap';
  longPressDurationMs?: number; // 1500ms
  contactName?: string;
  onPanicSnap?: () => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  gestureProtocol?: GestureTriggerProtocol;
  onEmojiSequenceTap?: (messageId: string, emoji: string) => void;
  externalRevealed?: boolean;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isUnlocked,
  ttlSeconds = 7,
  microGestureType = 'long-press',
  longPressDurationMs = 1500,
  contactName = 'Contact',
  onPanicSnap,
  onToggleReaction,
  gestureProtocol,
  onEmojiSequenceTap,
  externalRevealed = false,
}) => {
  const [isRevealed, setIsRevealed] = useState(false);
  const [remainingTtl, setRemainingTtl] = useState(ttlSeconds);
  const [chargeProgress, setChargeProgress] = useState(0); // 0 to 100%
  const [isCharging, setIsCharging] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);

  // Audio Playback State for linked audio buffer
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const pressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const chargeIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const ttlTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastTapRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  const isUser = message.sender === 'user';
  // If isMasked is explicitly false, this message was routed unmasked
  const isUnmasked = message.isMasked === false;
  // True if locally revealed or externally revealed via codeword / multi-emoji trigger
  const isDisplayingRevealed = isRevealed || externalRevealed;

  // Strict Ephemeral TTL Countdown loop
  useEffect(() => {
    if (isRevealed) {
      setRemainingTtl(ttlSeconds);
      const intervalMs = 100;
      let elapsedMs = 0;

      ttlTimerRef.current = setInterval(() => {
        elapsedMs += intervalMs;
        const secondsLeft = Math.max(0, +(ttlSeconds - elapsedMs / 1000).toFixed(1));
        setRemainingTtl(secondsLeft);

        if (secondsLeft <= 0) {
          // Strict automatic purge and snap back to mundane cover text
          if (ttlTimerRef.current) clearInterval(ttlTimerRef.current);
          setIsRevealed(false);
          setChargeProgress(0);
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
            setIsPlayingAudio(false);
          }
        }
      }, intervalMs);

      return () => {
        if (ttlTimerRef.current) clearInterval(ttlTimerRef.current);
      };
    }
  }, [isRevealed, ttlSeconds]);

  // Clean up timers & audio on unmount
  useEffect(() => {
    return () => {
      if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
      if (chargeIntervalRef.current) clearInterval(chargeIntervalRef.current);
      if (ttlTimerRef.current) clearInterval(ttlTimerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Determine effective gesture mode & action
  const effectiveMode = gestureProtocol?.mode || 'interaction';
  const effectiveAction = effectiveMode === 'interaction' 
    ? (gestureProtocol?.action || microGestureType)
    : microGestureType;

  // Long Press Micro-Gesture Handlers (1.5 seconds)
  const handlePointerDown = () => {
    if (isDisplayingRevealed || isUnmasked) return;

    if (effectiveMode === 'interaction' && effectiveAction === 'long-press') {
      setIsCharging(true);
      startTimeRef.current = Date.now();

      chargeIntervalRef.current = setInterval(() => {
        const elapsed = Date.now() - startTimeRef.current;
        const progress = Math.min(100, (elapsed / longPressDurationMs) * 100);
        setChargeProgress(progress);
      }, 30);

      pressTimerRef.current = setTimeout(() => {
        if (chargeIntervalRef.current) clearInterval(chargeIntervalRef.current);
        setIsCharging(false);
        setChargeProgress(100);
        setIsRevealed(true);
        if ('vibrate' in navigator) {
          try { navigator.vibrate(40); } catch {}
        }
      }, longPressDurationMs);
    }
  };

  const handlePointerUp = () => {
    if (isDisplayingRevealed || isUnmasked) return;
    setIsCharging(false);
    setChargeProgress(0);
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    if (chargeIntervalRef.current) clearInterval(chargeIntervalRef.current);
  };

  // Double-Tap / Double-Click Micro-Gesture Handler
  const handlePointerClick = () => {
    if (isDisplayingRevealed || isUnmasked) return;
    if (effectiveMode === 'interaction' && (effectiveAction === 'double-tap' || effectiveAction === 'double-click')) {
      const now = Date.now();
      const DOUBLE_TAP_DELAY = 380;
      if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
        setIsRevealed(true);
        if ('vibrate' in navigator) {
          try { navigator.vibrate(40); } catch {}
        }
      }
      lastTapRef.current = now;
    }
  };

  // Emergency Panic Re-mask
  const handlePanicSnap = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (ttlTimerRef.current) clearInterval(ttlTimerRef.current);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlayingAudio(false);
    }
    setIsRevealed(false);
    setChargeProgress(0);
  };

  // Audio Playback Toggle
  const toggleAudioPlayback = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!audioRef.current) return;
    if (isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioRef.current.play().then(() => {
        setIsPlayingAudio(true);
      }).catch(err => {
        console.warn('Audio play failed:', err);
      });
    }
  };

  const commonReactions = ['❤️', '👍', '🔥', '👏', '🤫'];

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} my-2.5 group select-none relative`}>
      {/* Sender Label & Timestamp */}
      <div className="flex items-center gap-1.5 px-1 mb-1 text-[11px] font-mono text-zinc-500">
        <span>{isUser ? 'You' : contactName}</span>
        <span>·</span>
        <span>{message.timestamp}</span>
      </div>

      {/* Message Bubble Container */}
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={handlePointerClick}
        className={`relative max-w-[88%] sm:max-w-[75%] rounded-2xl p-4 transition-all duration-300 ${
          isUnmasked ? 'cursor-default' : 'cursor-pointer'
        } overflow-hidden ${
          isDisplayingRevealed
            ? 'bg-[#180e14] border border-rose-500/50 shadow-[0_0_20px_rgba(244,63,94,0.15)] scale-[1.01]'
            : isUser
            ? 'bg-[#121622] border border-[#212738] hover:border-cyan-500/30 text-slate-100 shadow-md'
            : 'bg-[#0f121a] border border-[#1d2232] hover:border-cyan-500/30 text-slate-200 shadow-md'
        }`}
      >
        {/* Long-Press Linear Charging Indicator Bar */}
        {isCharging && !isDisplayingRevealed && !isUnmasked && (
          <div className="absolute inset-0 bg-cyan-500/10 pointer-events-none flex flex-col justify-end">
            <div 
              className="h-1 bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-75"
              style={{ width: `${chargeProgress}%` }}
            />
          </div>
        )}

        {/* Revealed State: Clean Minimal Countdown Banner */}
        {isDisplayingRevealed && (
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-rose-500/20">
            <div className="flex items-center gap-1.5 text-xs text-rose-300 font-medium">
              <span>Decrypted payload</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/30 text-[11px] font-mono text-rose-300">
                <Timer className="w-3 h-3 text-rose-400 animate-spin" />
                <span>{remainingTtl.toFixed(1)}s</span>
              </div>
              <button
                onClick={handlePanicSnap}
                className="p-1 rounded bg-rose-900/40 hover:bg-rose-800/60 text-rose-200 text-[10px] transition-colors"
                title="Hide immediately"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Message Content Area */}
        <div className="relative">
          {/* Case 1: Unmasked Standard Message */}
          {isUnmasked ? (
            <div>
              <p className="text-sm leading-relaxed text-slate-100 font-normal">
                {message.coverText || message.truePayload}
              </p>
              <div className="flex items-center justify-end gap-1.5 mt-1.5 pt-1 text-[10px] text-zinc-500 font-mono">
                <span>{message.timestamp}</span>
                {isUser && (
                  <span title={message.status === 'read' ? 'Read' : message.status === 'delivered' ? 'Delivered' : 'Sent'}>
                    {message.status === 'read' ? (
                      <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                    ) : message.status === 'delivered' ? (
                      <CheckCheck className="w-3.5 h-3.5 text-zinc-400" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-zinc-500" />
                    )}
                  </span>
                )}
              </div>
            </div>
          ) : isDisplayingRevealed ? (
            /* Case 2: Revealed True Payload View (Secret Payload) */
            <div className="space-y-2">
              {message.audioPayload?.audioUrl && (
                <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-800/50 flex items-center gap-3">
                  <button
                    onClick={toggleAudioPlayback}
                    className="w-8 h-8 rounded-full bg-rose-500 hover:bg-rose-400 text-black flex items-center justify-center shrink-0 transition-colors shadow"
                  >
                    {isPlayingAudio ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-[11px] font-mono text-rose-200">
                      <span className="flex items-center gap-1 font-semibold">
                        <Volume2 className="w-3 h-3 text-rose-400" />
                        <span>Encrypted Voice Note</span>
                      </span>
                      <span>{message.audioPayload.durationSeconds || 3}s</span>
                    </div>

                    <div className="flex items-center gap-1 mt-1.5 h-3">
                      {[40, 75, 30, 90, 60, 45, 80, 100, 35, 70, 50, 85, 40].map((height, i) => (
                        <div
                          key={i}
                          className={`w-1 rounded-full transition-all duration-150 ${
                            isPlayingAudio ? 'bg-rose-400 animate-pulse' : 'bg-rose-800/70'
                          }`}
                          style={{ height: `${height}%` }}
                        />
                      ))}
                    </div>
                  </div>

                  <audio
                    ref={audioRef}
                    src={message.audioPayload.audioUrl}
                    onEnded={() => setIsPlayingAudio(false)}
                    className="hidden"
                  />
                </div>
              )}

              <p className="text-sm tracking-tight text-rose-100 leading-relaxed selection:bg-rose-500/30">
                {message.truePayload}
              </p>

              <div className="flex items-center justify-end gap-1.5 mt-1.5 pt-1 text-[10px] text-zinc-500 font-mono">
                <span>{message.timestamp}</span>
                {isUser && (
                  <span title={message.status === 'read' ? 'Read' : message.status === 'delivered' ? 'Delivered' : 'Sent'}>
                    {message.status === 'read' ? (
                      <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                    ) : message.status === 'delivered' ? (
                      <CheckCheck className="w-3.5 h-3.5 text-zinc-400" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-zinc-500" />
                    )}
                  </span>
                )}
              </div>
            </div>
          ) : (
            /* Case 3: Ordinary Masked Cover Text View */
            <div>
              <p className="text-sm leading-relaxed text-slate-100 font-normal">
                {message.coverText}
              </p>

              <div className="flex items-center justify-end gap-1.5 mt-1.5 pt-1 text-[10px] text-zinc-500 font-mono">
                <span>{message.timestamp}</span>
                {isUser && (
                  <span title={message.status === 'read' ? 'Read' : message.status === 'delivered' ? 'Delivered' : 'Sent'}>
                    {message.status === 'read' ? (
                      <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                    ) : message.status === 'delivered' ? (
                      <CheckCheck className="w-3.5 h-3.5 text-zinc-400" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-zinc-500" />
                    )}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Message Reaction Feature: Visible at all times in BOTH masked and secret states */}
        <div className="mt-2 pt-1 border-t border-white/5 flex items-center justify-between gap-1">
          {/* Reaction Pills displayed on the bubble */}
          <div className="flex items-center gap-1 flex-wrap">
            {message.reactions && message.reactions.length > 0 ? (
              message.reactions.map((emoji, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReaction?.(message.id, emoji);
                    onEmojiSequenceTap?.(message.id, emoji);
                  }}
                  className="px-2 py-0.5 rounded-full bg-[#182030]/90 hover:bg-[#202b40] border border-[#2b374e] text-xs flex items-center gap-1 shadow-sm transition-transform active:scale-95"
                  title="Toggle reaction"
                >
                  <span>{emoji}</span>
                </button>
              ))
            ) : null}

            {/* Quick React Action button */}
            <div className="relative inline-block">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowReactionPicker(!showReactionPicker);
                }}
                className="p-1 rounded-full text-zinc-500 hover:text-zinc-200 hover:bg-white/10 transition-colors opacity-70 hover:opacity-100"
                title="Add reaction"
              >
                <Smile className="w-3.5 h-3.5" />
              </button>

              {/* Reaction Picker Popover */}
              {showReactionPicker && (
                <div 
                  className={`absolute bottom-full mb-1 ${isUser ? 'right-0' : 'left-0'} bg-[#121622] border border-[#232b3d] rounded-full p-1 shadow-xl flex items-center gap-1 z-30 animate-fade-in`}
                  onClick={(e) => e.stopPropagation()}
                >
                  {commonReactions.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        onToggleReaction?.(message.id, emoji);
                        onEmojiSequenceTap?.(message.id, emoji);
                        setShowReactionPicker(false);
                      }}
                      className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-sm transition-transform hover:scale-125"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Quick thumbs up / heart shortcuts */}
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleReaction?.(message.id, '❤️');
                onEmojiSequenceTap?.(message.id, '❤️');
              }}
              className="p-1 text-zinc-500 hover:text-rose-400 transition-colors"
              title="React ❤️"
            >
              <Heart className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleReaction?.(message.id, '👍');
                onEmojiSequenceTap?.(message.id, '👍');
              }}
              className="p-1 text-zinc-500 hover:text-cyan-400 transition-colors"
              title="React 👍"
            >
              <ThumbsUp className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
