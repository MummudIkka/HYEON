import React from 'react';
import { AlertCircle, Gamepad2, GitBranch, Lock, LogOut, QrCode, Shield, X } from 'lucide-react';
import { isDbConfigured } from '../supabaseClient.js';
import { MchatUser } from '../types';

interface HeaderProps {
  currentUser: MchatUser | null;
  onLogout: () => void;
  onOpenQr: () => void;
  isCamouflageActive: boolean;
  showSecurityControls?: boolean;
  onOpenCamouflage: () => void;
  onLockScreen: () => void;
  onSwitchToDrift?: () => void;
  onOpenTutorial?: () => void;
  onBrandClick?: () => void;
  onBrandHoldStart?: () => void;
  onBrandHoldEnd?: () => void;
  onHeaderDoubleClick?: () => void;
  errorToast: string | null;
  onDismissError: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  onLogout,
  onOpenQr,
  isCamouflageActive,
  showSecurityControls = true,
  onOpenCamouflage,
  onLockScreen,
  onSwitchToDrift,
  onOpenTutorial,
  onBrandClick,
  onBrandHoldStart,
  onBrandHoldEnd,
  onHeaderDoubleClick,
  errorToast,
  onDismissError,
}) => {
  return (
    <div className="shrink-0 z-30">
      <header
        onDoubleClick={onHeaderDoubleClick}
        className="h-14 border-b border-white/10 bg-[#0f121a]/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3"
      >
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            data-tour="brand-trigger"
            onClick={onBrandClick}
            onPointerDown={onBrandHoldStart}
            onPointerUp={onBrandHoldEnd}
            onPointerLeave={onBrandHoldEnd}
            onPointerCancel={onBrandHoldEnd}
            className="text-lg font-bold tracking-tight text-white font-mono whitespace-nowrap shrink-0 bg-transparent border-0 p-0 cursor-default select-none"
          >
            HYEON
          </button>

          <div
            className="inline-flex items-center gap-2 text-xs font-mono whitespace-nowrap shrink-0"
            title={
              isDbConfigured
                ? 'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are loaded'
                : 'VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is missing'
            }
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                isDbConfigured
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                  : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]'
              }`}
            />
            <span className={`hidden sm:inline ${isDbConfigured ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}`}>
              {isDbConfigured ? 'DB CONNECTED' : 'MISSING VITE KEYS'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {currentUser && onSwitchToDrift && (
            <button
              type="button"
              data-tour="mode-switch"
              onClick={onSwitchToDrift}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5 text-[#d4532b] shrink-0" />
              <span className="hidden md:inline">Drift Mode</span>
              <span className="md:hidden">Drift</span>
            </button>
          )}

          {currentUser && showSecurityControls && onOpenTutorial && (
            <button
              type="button"
              onClick={onOpenTutorial}
              title="Open interactive game-style tutorial"
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-purple-300 shrink-0" />
              <span className="hidden md:inline">Tutorial</span>
            </button>
          )}

          {currentUser && showSecurityControls && (
            <button
              type="button"
              data-tour="camouflage-btn"
              onClick={onOpenCamouflage}
              className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCamouflageActive
                  ? 'bg-purple-500/15 hover:bg-purple-500/25 border-purple-400/50 text-purple-200'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-purple-300 shrink-0" />
              <span className="hidden md:inline">Security Camouflage</span>
              <span className="md:hidden">Camouflage</span>
            </button>
          )}

          {currentUser && showSecurityControls && isCamouflageActive && (
            <button
              type="button"
              onClick={onLockScreen}
              title="Panic Lock: snap back into camouflage screen"
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#3b1d6e] hover:bg-[#4b278a] border border-purple-400/40 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Lock</span>
            </button>
          )}

          <button
            type="button"
            data-tour="qr-btn"
            onClick={onOpenQr}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5 text-purple-300 shrink-0" />
            <span className="hidden lg:inline">Share Room / QR</span>
            <span className="lg:hidden">QR</span>
          </button>

          {currentUser && (
            <>
              <div className="hidden xl:flex items-center max-w-[180px] px-2">
                <span className="text-xs font-semibold text-white truncate max-w-full">
                  {currentUser.username || currentUser.display_name || 'Account'}
                </span>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="hidden sm:inline">Log Out</span>
              </button>
            </>
          )}
        </div>
      </header>

      {errorToast && (
        <div
          role="alert"
          className="bg-rose-950/95 border-b border-rose-500/50 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-rose-100 text-xs sm:text-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="font-mono break-words">{errorToast}</span>
          </div>

          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error alert"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md hover:bg-rose-500/20 text-rose-200 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
