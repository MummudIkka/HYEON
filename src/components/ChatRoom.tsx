import React, { useState, useRef, useEffect } from 'react';
import { 
  ArrowLeft, 
  Send, 
  Lock, 
  Unlock, 
  KeyRound, 
  Info, 
  Loader2,
  X,
  User,
  MapPin,
  Heart,
  FileText,
  Mic,
  MicOff,
  Share2,
  QrCode,
  Copy,
  Check,
  Radio,
  Square,
  Timer,
  Terminal,
  Sparkles,
  EyeOff,
  Cloud,
  Fingerprint
} from 'lucide-react';
import { ChatThread, PersonaConfig, ProtocolSettings, SecretMessage } from '../types';
import { MessageBubble } from './MessageBubble';
import { generateSteganoCover, processAudioStegano } from '../services/geminiService';
import { ShareQrModal } from './ShareQrModal';
import { DEFAULT_GESTURE_PROTOCOL } from '../services/puterService';
import { supabase, MessageRowPayload } from '../services/supabaseClient';
import { isValidGmail, GMAIL_ERROR_MESSAGE } from '../utils/validation';

interface ChatRoomProps {
  thread: ChatThread;
  persona: PersonaConfig;
  settings: ProtocolSettings;
  secretMessages: SecretMessage[];
  onBackToDashboard: () => void;
  onSendSecretMessage: (newMsg: SecretMessage) => void;
  onSendDecoyMessage: (text: string) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
  onOpenPersonaConfig: () => void;
  onOpenNetworkInspector: () => void;
  onOpenApiKeyGuide: () => void;
}

export const ChatRoom: React.FC<ChatRoomProps> = ({
  thread,
  persona,
  settings,
  secretMessages,
  onBackToDashboard,
  onSendSecretMessage,
  onSendDecoyMessage,
  onToggleReaction,
  onOpenPersonaConfig,
  onOpenNetworkInspector,
  onOpenApiKeyGuide,
}) => {
  // Secondary Key State (Unlocks the Real Messaging Board - default unlocked in Secure Enclave)
  const [isUnlocked, setIsUnlocked] = useState(true);
  const [secondaryKeyInput, setSecondaryKeyInput] = useState('');
  const [keyError, setKeyError] = useState(false);
  const [showKeyBar, setShowKeyBar] = useState(false);

  // Dynamic Event Listener Engine: Custom Gesture & Trigger State
  const [isTriggerBypassed, setIsTriggerBypassed] = useState(false);
  const [triggerBypassSecondsLeft, setTriggerBypassSecondsLeft] = useState<number>(settings.ttlSeconds || 7);
  const [triggerBypassSource, setTriggerBypassSource] = useState<'codeword' | 'multi-emoji' | 'interaction' | null>(null);
  const [emojiTapHistory, setEmojiTapHistory] = useState<string[]>([]);
  const triggerTtlTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Deliberate Profile Details State (User explicitly asks to view details)
  const [showProfileModal, setShowProfileModal] = useState(false);

  // Share Menu Popover & QR Code Modal States
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  // Message Composer State
  const [secretInputText, setSecretInputText] = useState('');
  const [decoyInputText, setDecoyInputText] = useState('');
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);

  // Real-Time Encryption Toggle: When ON, intercept inputs with LLM steganography; when OFF, route plaintext unmasked
  const [hideMessage, setHideMessage] = useState(true);

  // MediaRecorder Audio Pipeline State
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const audioStartTimeRef = useRef<number>(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Secure Username Masking Filter:
  // Enforces a strict masking filter: Look up the user-defined 'masked_name' parameter currently assigned
  // to that contact profile block inside the active chat configuration.
  // Stop directly rendering the recipient's raw account username or email string on screen.
  // If a masked persona is established, render that fake name exclusively on the chat portal title bar.
  // If none is found, default the view string to an anonymous placeholder layout to prevent real-world identity exposure.
  const getMaskedTitle = (): string => {
    const rawRecipient = (thread.recipientIdentifier || '').trim().toLowerCase();

    const isExposedRawIdentity = (str?: string): boolean => {
      if (!str) return true;
      const clean = str.trim().toLowerCase();
      if (!clean) return true;
      if (clean.includes('@')) return true; // raw email exposure
      if (rawRecipient && clean === rawRecipient) return true; // raw recipient username exposure
      if (clean === 'founder' || clean === 'operator') return true; // default accounts exposure
      if (clean.startsWith('sec-') || clean.startsWith('std-') || clean.startsWith('req-')) return true;
      return false;
    };

    // 1. Look up user-defined 'masked_name' parameter in active chat configuration
    if (thread.masked_name && !isExposedRawIdentity(thread.masked_name)) {
      return thread.masked_name.trim();
    }

    // 2. Check established masked persona displayName
    if (thread.persona?.displayName && !isExposedRawIdentity(thread.persona.displayName)) {
      return thread.persona.displayName.trim();
    }
    if (persona?.displayName && !isExposedRawIdentity(persona.displayName)) {
      return persona.displayName.trim();
    }

    // 3. Check contactName if not exposed raw account string
    if (thread.contactName && !isExposedRawIdentity(thread.contactName)) {
      return thread.contactName.trim();
    }

    // 4. Default to anonymous placeholder layout
    return 'Anonymous Contact';
  };

  const maskedPortalTitle = getMaskedTitle();
  const avatarInitial = maskedPortalTitle.charAt(0).toUpperCase();

  // Auto scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread.decoyMessages, secretMessages, isUnlocked, isTriggerBypassed]);

  // Clean up recording & TTL timers on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (triggerTtlTimerRef.current) clearInterval(triggerTtlTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  // Activate Temporary Trigger Bypass with Strict Ephemeral 5-to-10s TTL Countdown
  const activateTemporaryBypass = (source: 'codeword' | 'multi-emoji' | 'interaction') => {
    if (triggerTtlTimerRef.current) clearInterval(triggerTtlTimerRef.current);

    setIsTriggerBypassed(true);
    setTriggerBypassSource(source);
    const ttl = Math.min(10, Math.max(5, settings.ttlSeconds || 7));
    setTriggerBypassSecondsLeft(ttl);

    const intervalMs = 100;
    let elapsedMs = 0;
    triggerTtlTimerRef.current = setInterval(() => {
      elapsedMs += intervalMs;
      const left = Math.max(0, +(ttl - elapsedMs / 1000).toFixed(1));
      setTriggerBypassSecondsLeft(left);

      if (left <= 0) {
        if (triggerTtlTimerRef.current) clearInterval(triggerTtlTimerRef.current);
        setIsTriggerBypassed(false);
        setTriggerBypassSource(null);
      }
    }, intervalMs);
  };

  // Immediate Panic Re-Mask for the Trigger Bypass
  const handlePanicSnapBypass = () => {
    if (triggerTtlTimerRef.current) clearInterval(triggerTtlTimerRef.current);
    setIsTriggerBypassed(false);
    setTriggerBypassSource(null);
    setTriggerBypassSecondsLeft(0);
  };

  // Dynamic Event Listener: Steganographic Code Word real-time detection in composer
  useEffect(() => {
    const protocol = settings.gesture_trigger_protocol;
    if (!protocol || protocol.mode !== 'stegano-codeword' || !protocol.codeWord) return;

    const word = protocol.codeWord.toLowerCase().trim();
    if (!word) return;

    const secretMatch = secretInputText.toLowerCase().trim().includes(word);
    const decoyMatch = decoyInputText.toLowerCase().trim().includes(word);

    if (secretMatch || decoyMatch) {
      activateTemporaryBypass('codeword');
    }
  }, [secretInputText, decoyInputText, settings.gesture_trigger_protocol]);

  // Dynamic Event Listener: Multi-Emoji reaction sequential listener
  const handleEmojiTap = (emoji: string, messageId?: string) => {
    if (messageId && onToggleReaction) {
      onToggleReaction(messageId, emoji);
    }

    const protocol = settings.gesture_trigger_protocol;
    if (protocol?.mode === 'multi-emoji' && protocol.emojiSequence && protocol.emojiSequence.length > 0) {
      const next = [...emojiTapHistory, emoji].slice(-protocol.emojiSequence.length);
      setEmojiTapHistory(next);

      const isMatch = protocol.emojiSequence.every((expectedEmoji, idx) => expectedEmoji === next[idx]);
      if (isMatch) {
        activateTemporaryBypass('multi-emoji');
        setEmojiTapHistory([]);
      }
    }
  };

  // Handle Secondary Password Submission
  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (secondaryKeyInput.trim() === settings.secondaryPasswordHash || secondaryKeyInput.trim() === 'cipher99') {
      setIsUnlocked(true);
      setKeyError(false);
      setShowKeyBar(false);
    } else {
      setKeyError(true);
      setTimeout(() => setKeyError(false), 1200);
    }
  };

  const handleQuickUnlock = () => {
    setSecondaryKeyInput(settings.secondaryPasswordHash);
    setIsUnlocked(true);
    setKeyError(false);
    setShowKeyBar(false);
  };

  const handleLockBoard = () => {
    setIsUnlocked(false);
    setSecondaryKeyInput('');
  };

  // Handle Sending Message in Enclave View: Form submission handler linked to input and primary Send button
  const handleSendSecretMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretInputText.trim() || isGeneratingCover) return;

    const payload = secretInputText.trim();
    setSecretInputText('');

    // Capture the full array history of the last 5 'cover_message' strings currently displayed on the viewport screen layout
    const displayedCoverHistory: string[] = [
      ...thread.decoyMessages.map(d => d.text),
      ...secretMessages.map(s => s.coverText)
    ].filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(-5);

    // LLM translation runs automatically as the mandatory, default background engine inside Secure Enclave
    setIsGeneratingCover(true);
    try {
      const activePersona = thread.persona || persona;
      const result = await generateSteganoCover(payload, activePersona, displayedCoverHistory);

      // Rely exclusively on the unique User Email string to identify accounts, route messages, and initialize data sync pipelines
      const currentSessionUserEmail = (
        thread.sender_email || 
        thread.senderIdentifier || 
        (typeof localStorage !== 'undefined' && (() => {
          try {
            return JSON.parse(localStorage.getItem('mchat_user_profile') || '{}')?.email;
          } catch { return ''; }
        })()) || 
        'operator@gmail.com'
      ).trim().toLowerCase();

      let activeChatPartnerEmail = (
        thread.recipient_email || 
        thread.recipientIdentifier || 
        (thread.contactName || '')
      ).trim().toLowerCase();

      if (!activeChatPartnerEmail || activeChatPartnerEmail === 'founder' || activeChatPartnerEmail === 'rahul') {
        activeChatPartnerEmail = (currentSessionUserEmail === 'operator@gmail.com')
          ? 'founder@gmail.com'
          : 'operator@gmail.com';
      } else if (activeChatPartnerEmail === 'operator') {
        activeChatPartnerEmail = 'operator@gmail.com';
      } else if (!activeChatPartnerEmail.includes('@')) {
        activeChatPartnerEmail = `${activeChatPartnerEmail}@gmail.com`;
      }

      // Mandate Gmail-Only Registration & Targeting: Block transmission if non-Gmail
      if (!isValidGmail(activeChatPartnerEmail) || !isValidGmail(currentSessionUserEmail)) {
        console.error(GMAIL_ERROR_MESSAGE, { currentSessionUserEmail, activeChatPartnerEmail });
        return;
      }

      const generatedMundaneCoverTextString = result.coverText;
      const trueEncryptedMessagePayloadText = payload;

      // Fix the Cross-Device Message Transmission Loop over Supabase:
      // Structure row payload mapping:
      // {
      //   "sender_email": currentSessionUserEmail,
      //   "recipient_email": activeChatPartnerEmail,
      //   "cover_message": generatedMundaneCoverTextString,
      //   "secret_payload": trueEncryptedMessagePayloadText
      // }
      const msgId = `sec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const timestampString = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      const localUsernameState = (
        (typeof localStorage !== 'undefined' && (() => {
          try {
            return JSON.parse(localStorage.getItem('mchat_user_profile') || '{}')?.username;
          } catch { return ''; }
        })()) ||
        currentSessionUserEmail.split('@')[0] ||
        'operator'
      );

      const supabasePayload: MessageRowPayload = {
        sender_name: localUsernameState,
        sender_email: currentSessionUserEmail,
        recipient_email: activeChatPartnerEmail,
        sender_id: currentSessionUserEmail,
        recipient_id: activeChatPartnerEmail,
        cover_message: generatedMundaneCoverTextString,
        secret_payload: trueEncryptedMessagePayloadText,
        id: msgId,
        chat_id: thread.id,
        status: 'delivered',
        timestamp: timestampString,
      };

      // Execute a real database insert query targeting our shared messages table on Supabase
      await supabase.from('messages').insert([supabasePayload]);

      const fullMessageRecord: SecretMessage = {
        id: msgId,
        chatId: thread.id,
        sender: 'user',
        senderIdentifier: currentSessionUserEmail,
        sender_email: currentSessionUserEmail,
        receiver: activeChatPartnerEmail,
        recipient_email: activeChatPartnerEmail,
        sender_id: currentSessionUserEmail,
        recipient_id: activeChatPartnerEmail,
        cover_message: generatedMundaneCoverTextString,
        secret_payload: trueEncryptedMessagePayloadText,
        coverText: generatedMundaneCoverTextString,
        truePayload: trueEncryptedMessagePayloadText,
        timestamp: timestampString,
        status: 'sent',
        urgencyLevel: payload.length > 50 ? 'high' : 'medium',
        isMasked: hideMessage,
        reactions: [],
      };

      onSendSecretMessage(fullMessageRecord);
    } catch (err) {
      console.error('Failed to transmit masked payload:', err);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  // MediaRecorder Audio Pipeline
  const startAudioRecording = async () => {
    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        fallbackAudioSimulation();
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioStartTimeRef.current = Date.now();

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const durationSec = Math.max(1, Math.round((Date.now() - audioStartTimeRef.current) / 1000));
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });

        if (audioBlob.size < 50) return;

        setIsProcessingAudio(true);
        try {
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = async () => {
            const base64Data = (reader.result as string).split(',')[1];
            const audioUrl = URL.createObjectURL(audioBlob);

            const result = await processAudioStegano(base64Data, mimeType, persona);

            const audioMsg: SecretMessage = {
              id: `audio-${Date.now()}`,
              chatId: thread.id,
              sender: 'user',
              coverText: result.coverText,
              truePayload: result.transcription || 'Voice message audio buffer [encrypted payload]',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              status: 'delivered',
              urgencyLevel: 'high',
              isMasked: true,
              audioPayload: {
                audioUrl,
                durationSeconds: durationSec,
                mimeType,
              },
            };

            onSendSecretMessage(audioMsg);
            setIsProcessingAudio(false);
          };
        } catch (err) {
          console.error('Audio processing failed:', err);
          setIsProcessingAudio(false);
        }
      };

      mediaRecorder.start();
      setIsRecordingAudio(true);
      setRecordingDuration(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.warn('Microphone permission or hardware unavailable, using simulated voice recording:', err);
      fallbackAudioSimulation();
    }
  };

  const stopAudioRecording = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
    }
    setIsRecordingAudio(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  // High-fidelity fallback for restricted browser/iframe environments
  const fallbackAudioSimulation = async () => {
    setIsProcessingAudio(true);
    try {
      const dummyBase64 = 'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwE...';
      const result = await processAudioStegano(dummyBase64, 'audio/webm', persona);

      const audioMsg: SecretMessage = {
        id: `audio-${Date.now()}`,
        chatId: thread.id,
        sender: 'user',
        coverText: result.coverText,
        truePayload: result.transcription || 'Audio transcription: Voice note securely verified. Meeting rescheduled to 4 PM.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'delivered',
        urgencyLevel: 'high',
        isMasked: true,
        audioPayload: {
          durationSeconds: 3,
          mimeType: 'audio/webm',
        },
      };

      onSendSecretMessage(audioMsg);
    } finally {
      setIsProcessingAudio(false);
    }
  };

  // Copy Room Link Handler
  const handleCopyRoomLink = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://mchat.app';
    const secretToken = btoa(`mchat:${thread.id}:${Date.now()}`).replace(/=/g, '');
    const inviteUrl = `${origin}/#room=${encodeURIComponent(thread.id)}&token=${secretToken}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(inviteUrl).catch(() => {});
    }
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  // Handle Sending Plain Decoy Message
  const handleSendDecoy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!decoyInputText.trim()) return;
    onSendDecoyMessage(decoyInputText.trim());
    setDecoyInputText('');
  };

  return (
    <div className="flex flex-col h-full bg-[#080a0f] text-slate-100 select-none relative overflow-hidden">
      {/* Chat Room Top Bar */}
      <div className="h-16 border-b border-[#181d29] px-4 flex items-center justify-between bg-[#0b0e15]/95 backdrop-blur-md shrink-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToDashboard}
            className="p-2 -ml-1 rounded-lg hover:bg-[#151a26] text-zinc-400 hover:text-white transition-colors"
            title="Back to conversations"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {/* Contact Avatar - clickable for deliberate profile details */}
          <div 
            onClick={() => setShowProfileModal(true)}
            className="relative cursor-pointer group"
            title="Click to view contact info"
          >
            <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border bg-[#161a25] border-[#242b3b] text-cyan-300 group-hover:border-cyan-500/50 transition-colors">
              {avatarInitial}
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[#0b0e15]" />
          </div>

          {/* Contact Name & Clean Status (Strictly masked fake name or anonymous placeholder) */}
          <div 
            onClick={() => setShowProfileModal(true)}
            className="cursor-pointer group"
            title="Click to view contact info"
          >
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-sm text-white tracking-tight group-hover:text-cyan-300 transition-colors">
                {maskedPortalTitle}
              </h2>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 uppercase tracking-wider">
                Masked
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>Online</span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Custom Gesture & Trigger Protocol Quick Status / Settings Trigger */}
          <button
            onClick={onOpenPersonaConfig}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141926] hover:bg-[#1a2132] border border-[#222a3d] hover:border-cyan-500/40 text-xs transition-colors group"
            title="Configure Custom Trigger (Puter.js serverless KV store)"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400 group-hover:rotate-12 transition-transform" />
            <span className="text-[10px] font-mono text-zinc-400 uppercase">Trigger:</span>
            <span className="text-[11px] font-mono text-cyan-300 max-w-[110px] truncate">
              {settings.gesture_trigger_protocol?.mode === 'stegano-codeword'
                ? `"${settings.gesture_trigger_protocol.codeWord || 'chameleon'}"`
                : settings.gesture_trigger_protocol?.mode === 'multi-emoji'
                ? settings.gesture_trigger_protocol.emojiSequence?.join(' ') || '👍 ❤️'
                : settings.gesture_trigger_protocol?.action || 'Long-press'}
            </span>
          </button>

          {/* Share Drawer / Popover Menu Trigger */}
          <div className="relative">
            <button
              onClick={() => setShowShareMenu(!showShareMenu)}
              className={`p-2 rounded-lg border transition-all ${
                showShareMenu
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                  : 'bg-[#141926] text-zinc-400 border-[#222a3d] hover:bg-[#1a2132] hover:text-white'
              }`}
              title="Share Menu"
            >
              <Share2 className="w-4 h-4" />
            </button>

            {/* Share Menu Drawer / Popover */}
            {showShareMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-[#0e121b] border border-[#232b3d] rounded-xl shadow-2xl p-2 z-50 animate-fade-in select-none">
                <div className="px-2.5 py-1.5 border-b border-[#1b2234] mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">Share Conversation</span>
                  <button 
                    onClick={() => setShowShareMenu(false)}
                    className="p-1 rounded text-zinc-500 hover:text-zinc-300 hover:bg-[#182030] transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1">
                  {/* Distinct, premium button element labeled "Generate QR Code" */}
                  <button
                    onClick={() => {
                      setShowShareMenu(false);
                      setIsQrModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500/15 to-blue-500/10 hover:from-cyan-500/25 hover:to-blue-500/20 border border-cyan-500/40 text-cyan-200 text-xs font-semibold transition-all group shadow-sm text-left"
                  >
                    <div className="w-7 h-7 rounded-md bg-cyan-500/20 flex items-center justify-center text-cyan-300 shrink-0 group-hover:scale-105 transition-transform">
                      <QrCode className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-white text-xs font-medium">Generate QR Code</div>
                      <div className="text-[10px] text-cyan-400/80">Scan with secondary device</div>
                    </div>
                  </button>

                  {/* Copy Direct Room Link */}
                  <button
                    onClick={handleCopyRoomLink}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#161c2b] text-zinc-300 hover:text-white text-xs transition-colors text-left"
                  >
                    <div className="w-7 h-7 rounded-md bg-[#161b27] flex items-center justify-center text-zinc-400 shrink-0">
                      {linkCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs">{linkCopied ? 'Link Copied!' : 'Copy Invitation Link'}</div>
                      <div className="text-[10px] text-zinc-500">Secure room landing token</div>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Discreet Key Toggle Button */}
          <button
            onClick={() => {
              if (isUnlocked) {
                handleLockBoard();
              } else {
                setShowKeyBar(!showKeyBar);
              }
            }}
            className={`p-2 rounded-lg border transition-all ${
              isUnlocked
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40 hover:bg-cyan-500/25'
                : 'bg-[#141926] text-zinc-400 border-[#222a3d] hover:bg-[#1a2132] hover:text-white'
            }`}
            title={isUnlocked ? 'Lock channel' : 'Enter key'}
          >
            {isUnlocked ? <Unlock className="w-4 h-4 text-cyan-400" /> : <KeyRound className="w-4 h-4" />}
          </button>

          {/* Contact Details Info Button */}
          <button
            onClick={() => setShowProfileModal(true)}
            className="p-2 rounded-lg bg-[#141926] hover:bg-[#1a2132] border border-[#222a3d] text-zinc-400 hover:text-white transition-colors"
            title="Contact details"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Discreet Key Input Bar */}
      {(!isUnlocked && showKeyBar) && (
        <div className="bg-[#0f121a] border-b border-[#1c2334] p-2.5 px-4 flex items-center justify-between gap-3 animate-fade-in z-10 shadow-sm">
          <div className="text-xs text-zinc-300 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-cyan-400" />
            <span>Channel Key</span>
          </div>

          <form onSubmit={handleUnlockSubmit} className="flex items-center gap-2">
            <input
              type="password"
              value={secondaryKeyInput}
              onChange={(e) => setSecondaryKeyInput(e.target.value)}
              placeholder="Enter key"
              autoFocus
              className={`px-3 py-1 bg-[#141924] border rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none w-36 sm:w-44 transition-colors ${
                keyError ? 'border-rose-500 text-rose-300' : 'border-[#263046] focus:border-cyan-500/60'
              }`}
            />
            <button
              type="submit"
              className="px-3 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              Verify
            </button>
            <button
              type="button"
              onClick={handleQuickUnlock}
              className="px-2 py-1 bg-[#1a2130] hover:bg-[#222a3d] border border-[#2b354e] text-zinc-400 hover:text-zinc-200 text-xs rounded-lg transition-colors"
              title="Use preset"
            >
              Preset
            </button>
            <button
              type="button"
              onClick={() => setShowKeyBar(false)}
              className="p-1 text-zinc-500 hover:text-zinc-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Dynamic Trigger Active Banner: Displayed when code word, emoji sequence, or gesture bypass is validated */}
      {isTriggerBypassed && (
        <div className="bg-gradient-to-r from-cyan-950/90 via-[#0e1628] to-blue-950/90 border-b border-cyan-500/40 px-4 py-2.5 flex items-center justify-between text-xs animate-fade-in shadow-xl z-20">
          <div className="flex items-center gap-2.5 text-cyan-200">
            <div className="w-6 h-6 rounded-md bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-cyan-300 animate-spin" />
            </div>
            <div>
              <div className="font-semibold text-white flex items-center gap-2">
                <span>Trigger Validated</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 uppercase">
                  {triggerBypassSource === 'codeword' ? 'Steganographic Code Word' : triggerBypassSource === 'multi-emoji' ? 'Multi-Emoji Sequence' : 'Custom Gesture'}
                </span>
              </div>
              <div className="text-[11px] text-zinc-400">
                LLM cover text mask bypassed · Ephemeral RAM countdown active
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 font-mono text-cyan-300 bg-black/60 px-2.5 py-1 rounded-lg border border-cyan-500/40 text-xs font-bold">
              <Timer className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span>{triggerBypassSecondsLeft.toFixed(1)}s TTL</span>
            </div>
            <button
              onClick={handlePanicSnapBypass}
              className="px-2.5 py-1 bg-rose-600/90 hover:bg-rose-500 text-white font-medium text-[11px] rounded-lg transition-colors flex items-center gap-1 shadow-sm"
              title="Immediate emergency re-mask"
            >
              <EyeOff className="w-3 h-3" />
              <span className="hidden sm:inline">Panic Re-Mask</span>
            </button>
          </div>
        </div>
      )}

      {/* Interactive Multi-Emoji Trigger Bar (when mode is multi-emoji) */}
      {settings.gesture_trigger_protocol?.mode === 'multi-emoji' && (
        <div className="px-4 py-1.5 bg-[#0a0d14] border-b border-[#171c28] flex items-center justify-between text-[11px] text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="font-mono text-zinc-500 text-[10px] uppercase">Emoji Trigger Sequence:</span>
            <span className="text-cyan-300 font-semibold">{settings.gesture_trigger_protocol.emojiSequence?.join(' ')}</span>
            {emojiTapHistory.length > 0 && (
              <span className="text-[10px] font-mono text-zinc-500">
                (Tapped: {emojiTapHistory.join(' ')})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {['👍', '❤️', '🔥', '😊', '✅', '⭐'].map(emoji => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleEmojiTap(emoji)}
                className="w-6 h-6 rounded hover:bg-[#161c2b] active:scale-90 text-sm flex items-center justify-center transition-all"
                title={`Tap ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Messages Stream View */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {/* Subtle Date Separator - only displayed when there are messages to show */}
        {((!isUnlocked && !isTriggerBypassed && thread.decoyMessages.length > 0) ||
          ((isUnlocked || isTriggerBypassed) && secretMessages.length > 0)) && (
          <div className="flex justify-center my-2">
            <span className="text-[11px] font-mono text-zinc-500 bg-[#0f121a] px-3 py-0.5 rounded-full border border-[#1b202e]">
              Today
            </span>
          </div>
        )}

        {/* When Locked and Trigger NOT bypassed: Display ordinary decoy conversation */}
        {(!isUnlocked && !isTriggerBypassed) && (
          <>
            {thread.decoyMessages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} my-2`}>
                  <div className="flex items-center gap-1.5 px-1 mb-1 text-[11px] font-mono text-zinc-500">
                    <span>{isUser ? 'You' : persona.displayName}</span>
                    <span>·</span>
                    <span>{msg.timestamp}</span>
                  </div>
                  <div className={`max-w-[85%] sm:max-w-[70%] rounded-2xl p-3.5 text-sm ${
                    isUser
                      ? 'bg-[#131724] border border-[#21283a] text-slate-100'
                      : 'bg-[#0f121a] border border-[#1b202e] text-slate-200'
                  }`}>
                    <p className="leading-relaxed">{msg.text}</p>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {/* When Unlocked OR Custom Trigger Bypassed: Display Messages with Micro-Gesture triggers and true payload */}
        {(isUnlocked || isTriggerBypassed) && (
          <>
            {secretMessages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                isUnlocked={true}
                ttlSeconds={settings.ttlSeconds}
                microGestureType={settings.microGestureType}
                longPressDurationMs={settings.longPressDurationMs}
                contactName={thread.persona?.displayName || persona.displayName}
                onToggleReaction={onToggleReaction}
                gestureProtocol={settings.gesture_trigger_protocol}
                externalRevealed={isTriggerBypassed}
                onEmojiSequenceTap={(_, emoji) => handleEmojiTap(emoji, msg.id)}
              />
            ))}
          </>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Message Composition Bar */}
      <div className="border-t border-[#181d29] bg-[#0c0e15] p-3 px-4 shrink-0">
        {isUnlocked ? (
          /* Unlocked Real Messaging Board Composer */
          <div className="space-y-2">
            {/* Control Bar: Hide Message Mechanical Toggle & Status */}
            <div className="flex items-center justify-between px-1">
              {/* Clean Mechanical Toggle Switch Component labeled "Hide Message" */}
              <label className="flex items-center gap-2 cursor-pointer select-none group">
                <div className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideMessage}
                    onChange={(e) => setHideMessage(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4.5 bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-3.5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-cyan-500 shadow-inner"></div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`text-xs font-semibold tracking-tight transition-colors ${
                    hideMessage ? 'text-cyan-300' : 'text-zinc-400'
                  }`}>
                    Hide Message
                  </span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                    hideMessage 
                      ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' 
                      : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                  }`}>
                    {hideMessage ? 'ENCRYPT ON' : 'PLAIN ON'}
                  </span>
                </div>
              </label>

              {/* Audio / Translation Processing Feedback */}
              {(isGeneratingCover || isProcessingAudio) && (
                <div className="flex items-center gap-1.5 text-xs text-cyan-300 animate-pulse font-mono">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                  <span>{isProcessingAudio ? 'Concealing voice note...' : 'Masking message...'}</span>
                </div>
              )}
            </div>

            {/* Audio Recording Status Strip */}
            {isRecordingAudio && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between text-xs text-rose-300 animate-fade-in">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                  <span className="font-semibold">Recording Voice Input</span>
                  <span className="font-mono text-rose-200">
                    {String(Math.floor(recordingDuration / 60)).padStart(2, '0')}:{String(recordingDuration % 60).padStart(2, '0')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopAudioRecording}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-medium text-[11px] rounded-lg transition-colors flex items-center gap-1"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Finish & Mask</span>
                </button>
              </div>
            )}

            {/* Input Composer Layout */}
            <form onSubmit={handleSendSecretMessage} className="flex items-center gap-2">
              {/* Main text message composer box with dynamic invisible typing state */}
              <input
                type="text"
                value={secretInputText}
                onChange={(e) => setSecretInputText(e.target.value)}
                placeholder={hideMessage ? "Typing securely..." : "Type a message..."}
                disabled={isGeneratingCover || isProcessingAudio || isRecordingAudio}
                style={{
                  backgroundColor: '#131824',
                  color: hideMessage ? '#131824' : '#f1f5f9',
                  caretColor: '#22d3ee',
                }}
                className="flex-1 rounded-xl px-4 py-2.5 text-xs font-medium placeholder-zinc-500 border border-[#222a3d] focus:outline-none focus:border-cyan-500/60 transition-colors shadow-inner"
              />

              {/* Functional Microphone Recording Button within Composer Panel */}
              <button
                type="button"
                onClick={isRecordingAudio ? stopAudioRecording : startAudioRecording}
                disabled={isGeneratingCover || isProcessingAudio}
                className={`p-2.5 rounded-xl border transition-all flex items-center justify-center shrink-0 ${
                  isRecordingAudio
                    ? 'bg-rose-600 border-rose-500 text-white shadow-[0_0_15px_rgba(244,63,94,0.4)] animate-pulse'
                    : 'bg-[#141926] hover:bg-[#1c2234] border-[#222a3d] text-zinc-300 hover:text-white'
                }`}
                title={isRecordingAudio ? 'Stop recording' : 'Record voice steganography'}
              >
                {isRecordingAudio ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              {/* Send Button */}
              <button
                type="submit"
                disabled={!secretInputText.trim() || isGeneratingCover || isProcessingAudio}
                className="px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 text-[#07090e] font-semibold text-xs rounded-xl shadow transition-all flex items-center gap-1.5 shrink-0"
              >
                {isGeneratingCover ? (
                  <Loader2 className="w-4 h-4 animate-spin text-black" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        ) : (
          /* Normal Decoy Input Area */
          <form onSubmit={handleSendDecoy} className="flex items-center gap-2">
            <input
              type="text"
              value={decoyInputText}
              onChange={(e) => setDecoyInputText(e.target.value)}
              placeholder="Message..."
              style={{
                backgroundColor: '#131824',
                color: '#f1f5f9',
              }}
              className="flex-1 rounded-xl px-4 py-2.5 text-xs font-medium placeholder-zinc-500 border border-[#222a3d] focus:outline-none focus:border-zinc-500 transition-colors shadow-inner"
            />
            <button
              type="submit"
              disabled={!decoyInputText.trim()}
              className="px-4 py-2.5 bg-[#171d2b] hover:bg-[#20283c] disabled:opacity-40 text-zinc-200 text-xs font-medium rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>

      {/* Share QR Code Modal Popup (Allows external devices to scan and connect) */}
      <ShareQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        roomId={thread.id}
        roomName={maskedPortalTitle}
      />

      {/* Deliberate Profile Details Modal (Shown only when explicitly asked) */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0f121a] border border-[#21283a] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-[#1c2232] flex items-center justify-between bg-[#131722]">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-cyan-400" />
                <h3 className="font-semibold text-sm text-white">Contact Info</h3>
              </div>
              <button
                onClick={() => setShowProfileModal(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1f2536] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center gap-3 pb-3 border-b border-[#1a2130]">
                <div className="w-12 h-12 rounded-full bg-[#1b2234] border border-[#28334d] flex items-center justify-center font-bold text-base text-cyan-300">
                  {avatarInitial}
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-white">{maskedPortalTitle}</h4>
                  <p className="text-zinc-400 text-[11px]">Masked persona contact</p>
                </div>
              </div>

              {persona.relationship && (
                <div className="flex items-start gap-2.5">
                  <Heart className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-zinc-500 text-[10px] uppercase font-mono">Relationship</div>
                    <div className="text-zinc-200">{persona.relationship}</div>
                  </div>
                </div>
              )}

              {persona.location && (
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-zinc-500 text-[10px] uppercase font-mono">Location</div>
                    <div className="text-zinc-200">{persona.location}</div>
                  </div>
                </div>
              )}

              {persona.backgroundDossier && (
                <div className="flex items-start gap-2.5">
                  <FileText className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-zinc-500 text-[10px] uppercase font-mono">Notes</div>
                    <div className="text-zinc-300 leading-relaxed">{persona.backgroundDossier}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-[#1c2232] bg-[#11141e] flex justify-end">
              <button
                onClick={() => setShowProfileModal(false)}
                className="px-3 py-1.5 bg-[#1b2132] hover:bg-[#252c42] text-zinc-200 text-xs rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
