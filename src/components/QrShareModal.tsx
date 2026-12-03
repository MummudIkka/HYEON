import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, QrCode, X } from 'lucide-react';

interface QrShareModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MCHAT_APP_URL = 'https://mchat-smt1.vercel.app';

export const QrShareModal: React.FC<QrShareModalProps> = ({ isOpen, onClose }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    QRCode.toDataURL(MCHAT_APP_URL, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0b0d13',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(MCHAT_APP_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#121620] border border-white/10 p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center text-purple-300">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h2 id="qr-modal-title" className="text-base font-semibold text-white">
                Share Mchat Mobile Access
              </h2>
              <p className="text-xs text-slate-400">Scan to open Mchat on your phone</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-white">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="QR code for Mchat application URL"
              className="w-52 h-52 block"
            />
          ) : (
            <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-600 font-mono">
              Generating QR...
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#090b10] border border-white/10">
            <span className="text-xs font-mono text-slate-200 truncate">{MCHAT_APP_URL}</span>
            <a
              href={MCHAT_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open Mchat URL in new tab"
              className="text-slate-400 hover:text-purple-300 shrink-0"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#3b1d6e] hover:bg-[#4b278a] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-300" />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Mchat Link</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
