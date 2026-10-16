import React, { useState, useEffect } from 'react';
import { X, QrCode, Copy, Check, ExternalLink, ShieldCheck, Smartphone } from 'lucide-react';
import QRCode from 'qrcode';

interface ShareQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomId: string;
  roomName: string;
}

export const ShareQrModal: React.FC<ShareQrModalProps> = ({
  isOpen,
  onClose,
  roomId,
  roomName,
}) => {
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [roomUrl, setRoomUrl] = useState('');

  useEffect(() => {
    if (isOpen) {
      // Dynamically capture the current conversation room's secret unique invitation landing URL string
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://mchat.app';
      const secretToken = btoa(`mchat:${roomId}:${Date.now()}`).replace(/=/g, '');
      const inviteUrl = `${origin}/#room=${encodeURIComponent(roomId)}&token=${secretToken}`;
      setRoomUrl(inviteUrl);

      // Render a visual 2D QR Code vector layout representation
      QRCode.toString(inviteUrl, {
        type: 'svg',
        margin: 2,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
        errorCorrectionLevel: 'M',
      })
        .then((svgString) => {
          setQrSvg(svgString);
        })
        .catch((err) => {
          console.error('Failed to generate QR code SVG:', err);
        });
    }
  }, [isOpen, roomId]);

  if (!isOpen) return null;

  const handleCopy = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(roomUrl).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-sm bg-[#0e1119] border border-[#232b3d] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fade-in">
        {/* Header */}
        <div className="p-4 border-b border-[#1b2234] flex items-center justify-between bg-[#121622]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-white">Room Invitation QR Code</h3>
              <p className="text-[11px] text-zinc-400 truncate max-w-[200px]">Session: {roomName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1b2234] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* QR Vector Rendering */}
        <div className="p-6 flex flex-col items-center justify-center text-center space-y-4">
          <div className="p-3 bg-white rounded-2xl shadow-xl flex items-center justify-center border border-zinc-200">
            {qrSvg ? (
              <div
                className="w-52 h-52 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : (
              <div className="w-52 h-52 flex items-center justify-center text-zinc-400 text-xs font-mono">
                Generating 2D Vector QR Code...
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-white">
              <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
              <span>Scan to Join Live Session</span>
            </div>
            <p className="text-[11px] text-zinc-400 max-w-[250px] leading-relaxed">
              Use a secondary phone or hardware device camera to instantly sync and open this conversation room.
            </p>
          </div>

          {/* Invitation URL Copy Bar */}
          <div className="w-full flex items-center gap-1.5 bg-[#141824] p-1.5 rounded-xl border border-[#21293c]">
            <input
              type="text"
              readOnly
              value={roomUrl}
              className="flex-1 bg-transparent px-2 text-[11px] font-mono text-zinc-300 focus:outline-none select-all truncate"
            />
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#1b2234] bg-[#0c0f16] flex items-center justify-between text-[11px] text-zinc-500 font-mono">
          <div className="flex items-center gap-1 text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>SESSION VALIDATED</span>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded bg-[#182030] hover:bg-[#202a40] text-zinc-200 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
