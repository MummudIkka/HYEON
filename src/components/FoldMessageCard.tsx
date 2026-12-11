import React from 'react';
import { Heart, Lock, ThumbsUp } from 'lucide-react';
import { MchatMessage, RevealRuleConfig } from '../types';

interface FoldMessageCardProps {
  message: MchatMessage;
  isSent: boolean;
  isRevealed: boolean;
  isLiked: boolean;
  senderLabel: string;
  revealRule: RevealRuleConfig;
  onMessageTap: (msgId: string) => void;
  onLikeToggle: (msgId: string) => void;
  onHoldStart: (msgId: string) => void;
  onHoldEnd: (msgId: string) => void;
  onTimestampTap: (msgId: string) => void;
}

function formatPosterStampDate(createdAt?: string): string {
  const date = createdAt ? new Date(createdAt) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const time = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${yyyy}-${mm}-${dd} ${time}`;
}

export const FoldMessageCard: React.FC<FoldMessageCardProps> = ({
  message,
  isSent,
  isRevealed,
  isLiked,
  senderLabel,
  revealRule,
  onMessageTap,
  onLikeToggle,
  onHoldStart,
  onHoldEnd,
  onTimestampTap,
}) => {
  const msgId = String(message.id);
  const displayedText = (
    isRevealed ? message.secret_payload : message.cover_message
  )
    .trim()
    .toUpperCase();

  const stampDate = formatPosterStampDate(message.created_at);
  const shortSender = senderLabel.trim().toUpperCase();

  // Alternating diagonal tilt so the conversation zig-zags down the poster
  const tiltAngle = isSent ? -22 : 22;
  const topSkew = isSent ? -12 : 12;
  const bottomSkew = isSent ? 18 : -18;
  const shadowSkew = isSent ? 20 : -20;

  // Deep cobalt/royal blue (#14238a) for sent, deep slate/crimson (#0f172a) for received, glowing violet when revealed
  const primaryColor = isRevealed
    ? '#6d28d9'
    : isSent
    ? '#14238a'
    : '#0f172a';
  const foldedUndersideColor = isRevealed
    ? '#4c1d95'
    : isSent
    ? '#0c1559'
    : '#3b0a18';
  const shadowColor = isRevealed ? '#7c3aed' : '#0f172a';

  const isLikeMode = revealRule.triggerType === 'like_reaction';
  const LikeIcon = revealRule.likeIcon === 'thumbsup' ? ThumbsUp : Heart;

  return (
    <div
      className={`relative w-full py-10 sm:py-14 flex items-center ${
        isSent ? 'justify-end pr-2 sm:pr-10' : 'justify-start pl-2 sm:pl-10'
      }`}
    >
      <div
        className="relative w-full max-w-[96%] sm:max-w-[82%] flex flex-col items-center"
        style={{
          transform: `rotate(${tiltAngle}deg)`,
          transformOrigin: 'center center',
        }}
      >
        {/* Metadata Technical Poster Stamp */}
        <div
          className={`w-full flex items-center gap-2 ${
            isSent ? 'justify-end pr-3 sm:pr-6' : 'justify-start pl-3 sm:pl-6'
          } mb-1.5 z-20`}
        >
          <button
            type="button"
            onClick={(e) => {
              if (revealRule.triggerType === 'timestamp_click') {
                e.stopPropagation();
                onTimestampTap(msgId);
              }
            }}
            className={`inline-flex items-center gap-2 px-2 py-0.5 border font-mono text-[10px] tracking-[0.14em] uppercase ${
              revealRule.triggerType === 'timestamp_click' ? 'cursor-pointer' : 'pointer-events-none'
            } ${
              isRevealed
                ? 'bg-violet-600/15 border-violet-600/60 text-violet-900 shadow-[0_0_16px_rgba(124,58,237,0.4)]'
                : 'bg-[#e4e5e7]/90 border-[#1e293b]/40 text-[#1e293b]'
            }`}
          >
            {isRevealed && <Lock className="w-2.5 h-2.5 text-violet-700" />}
            <span>
              {stampDate} {'//'} {shortSender}
              {isRevealed ? ' // UNLOCKED' : ''}
            </span>
          </button>

          {isLikeMode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLikeToggle(msgId);
              }}
              aria-label={isLiked ? 'Unlike message' : 'Like message'}
              className={`min-h-[26px] min-w-[26px] px-1.5 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isLiked
                  ? 'bg-violet-600 border-violet-700 text-white shadow-[0_0_12px_rgba(124,58,237,0.5)]'
                  : 'bg-[#e4e5e7] border-[#1e293b]/40 text-[#1e293b] hover:border-violet-600'
              }`}
            >
              <LikeIcon className={`w-3 h-3 ${isLiked ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>

        {/* Interactive Fold Trigger */}
        <button
          type="button"
          onClick={() => onMessageTap(msgId)}
          onPointerDown={() => onHoldStart(msgId)}
          onPointerUp={() => onHoldEnd(msgId)}
          onPointerLeave={() => onHoldEnd(msgId)}
          onPointerCancel={() => onHoldEnd(msgId)}
          aria-label={`Message from ${shortSender}. ${revealRule.summary}`}
          className={`group relative w-full flex flex-col items-center text-center cursor-pointer focus:outline-none select-text transition-transform duration-200 ${
            isRevealed ? 'scale-[1.02]' : 'hover:scale-[1.01]'
          }`}
        >
          {/* Gaussian-Blurred Drop Shadow Cast Beneath the Fold */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-x-4 top-[54%] z-0 font-condensed font-black uppercase text-2xl sm:text-4xl md:text-[42px] leading-[0.86] tracking-[-0.02em] break-words"
            style={{
              color: shadowColor,
              opacity: isRevealed ? 0.45 : 0.35,
              filter: isRevealed ? 'blur(6px)' : 'blur(4px)',
              transform: `translateY(6px) skewX(${shadowSkew}deg) scaleY(0.62)`,
              transformOrigin: 'top center',
            }}
          >
            {displayedText}
          </div>

          {/* Top Fold Plane (Angled Upward / Flat Above the Crease) */}
          <div
            className="relative z-10 w-full px-3 sm:px-6 font-condensed font-black uppercase text-2xl sm:text-4xl md:text-[42px] leading-[0.88] tracking-[-0.02em] break-words transition-all duration-200"
            style={{
              color: primaryColor,
              transform: `perspective(680px) rotateX(18deg) skewX(${topSkew}deg)`,
              transformOrigin: 'bottom center',
              textShadow: isRevealed
                ? '0 0 18px rgba(124, 58, 237, 0.55)'
                : '0 1px 0 rgba(255, 255, 255, 0.45)',
            }}
          >
            {displayedText}
          </div>

          {/* Crisp Diagonal Dashed Fold Crease Spanning Across the Screen */}
          <div
            aria-hidden="true"
            className="relative z-20 w-[160%] -mx-[30%] my-0 border-t border-dashed border-[#1e293b] pointer-events-none"
          />

          {/* Bottom Fold Plane (Bent 90 Degrees Over the Crease) */}
          <div
            aria-hidden="true"
            className="relative z-10 w-full px-3 sm:px-6 -mt-[2px] font-condensed font-black uppercase text-2xl sm:text-4xl md:text-[42px] leading-[0.86] tracking-[-0.02em] break-words pointer-events-none select-none transition-all duration-200"
            style={{
              color: foldedUndersideColor,
              opacity: isRevealed ? 0.88 : 0.82,
              transform: `perspective(560px) rotateX(-54deg) skewX(${bottomSkew}deg) scaleY(0.76)`,
              transformOrigin: 'top center',
              textShadow: isRevealed
                ? '0 0 14px rgba(124, 58, 237, 0.45)'
                : 'none',
            }}
          >
            {displayedText}
          </div>
        </button>
      </div>
    </div>
  );
};
