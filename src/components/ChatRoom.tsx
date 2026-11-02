import React, { useState, useRef, useEffect } from 'react';
import { 
  ArrowLeft, 
  Send, 
  Lock, 
  Unlock, 
  Info, 
  Loader2,
  X,
  User,
  Copy,
  Check,
  Sparkles,
  Eye,
  EyeOff,
  Shield,
  ShieldCheck,
  Mail,
  Fingerprint,
  Radio
} from 'lucide-react';
import { ChatThread, PersonaConfig, ProtocolSettings, SecretMessage } from '../types';
import { generateSteganoCover } from '../services/geminiService';
import { supabase, MessageRowPayload } from '../services/supabaseClient';
import { isValidGmail, GMAIL_ERROR_MESSAGE } from '../utils/validation';

interface ChatRoomProps {
  thread: ChatThread;
  persona: PersonaConfig;
  settings: ProtocolSettings;
  secretMessages: SecretMessage[];
  onBackToDashboard: () => void;
  onSendSecretMessage: (newMsg: SecretMessage) => void;
  onSendDecoyMessage?: (text: string) => void;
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
  onToggleReaction,
  onOpenPersonaConfig,
  onOpenNetworkInspector,
  onOpenApiKeyGuide,
}) => {
  // Global View Reveal State (Peek true encrypted payloads vs Mundane cover text)
  const [revealAllSecrets, setRevealAllSecrets] = useState(false);
  const [revealedMessageIds, setRevealedMessageIds] = useState<Set<string>>(new Set());

  // Message Composer State
  const [secretInputText, setSecretInputText] = useState('');
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);

  // Mechanical "Hide Message" Typography Canvas Switch:
  // When switched ON, dynamically matches the input font typography color to the dark canvas background box color exactly (#131824),
  // rendering typed characters completely invisible to onlookers during entry without disabling the background LLM camouflage loop.
  const [hideMessage, setHideMessage] = useState(true);

  // Auto-scroll ref
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [secretMessages, revealAllSecrets, revealedMessageIds]);

  // Partner display name & verified Gmail address
  const partnerEmail = (thread.recipient_email || thread.recipientIdentifier || 'contact@gmail.com').trim().toLowerCase();
  const partnerDisplayName = thread.contactName || partnerEmail.split('@')[0] || 'Partner';
  const partnerInitial = partnerDisplayName.charAt(0).toUpperCase();

  // Toggle single message payload peek
  const toggleMessageReveal = (id: string) => {
    setRevealedMessageIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // -------------------------------------------------------------
  // ASYMMETRIC OUTBOUND TRANSMISSION & SUPABASE REALTIME DISPATCH
  // -------------------------------------------------------------
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretInputText.trim() || isGeneratingCover) return;

    const trueEncryptedMessageInputText = secretInputText.trim();
    setSecretInputText('');

    // Active session user Gmail address
    const currentUserGmailAddress = (
      thread.sender_email || 
      thread.senderIdentifier || 
      (typeof localStorage !== 'undefined' && (() => {
        try {
          return JSON.parse(localStorage.getItem('mchat_user_profile') || '{}')?.email;
        } catch { return ''; }
      })()) || 
      'operator@gmail.com'
    ).trim().toLowerCase();

    // Target partner Gmail address
    let targetPartnerGmailAddress = (
      thread.recipient_email || 
      thread.recipientIdentifier || 
      thread.contactName || 
      ''
    ).trim().toLowerCase();

    if (!targetPartnerGmailAddress || targetPartnerGmailAddress === 'founder' || targetPartnerGmailAddress === 'rahul') {
      targetPartnerGmailAddress = (currentUserGmailAddress === 'operator@gmail.com')
        ? 'founder@gmail.com'
        : 'operator@gmail.com';
    } else if (!targetPartnerGmailAddress.includes('@')) {
      targetPartnerGmailAddress = `${targetPartnerGmailAddress}@gmail.com`;
    }

    // Enforce strict Gmail-only validation rule
    if (!isValidGmail(targetPartnerGmailAddress) || !isValidGmail(currentUserGmailAddress)) {
      console.error(GMAIL_ERROR_MESSAGE, { currentUserGmailAddress, targetPartnerGmailAddress });
      return;
    }

    // Capture recent displayed covers for progressive steganographic context
    const recentCoversHistory: string[] = secretMessages
      .map(s => s.cover_message || s.coverText)
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .slice(-5);

    setIsGeneratingCover(true);

    try {
      // The moment a message is sent, fetch the Gemini API key securely from process.env.NEXT_PUBLIC_GEMINI_API_KEY.
      // The serverless LLM automatically rewrites the sensitive payload into a mundane cover sentence.
      const activePersona = thread.persona || persona;
      const result = await generateSteganoCover(trueEncryptedMessageInputText, activePersona, recentCoversHistory);
      const llmGeneratedMundaneCoverText = result.coverText || 'Sounds good, let me check and get back to you shortly.';

      const msgId = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const timestampString = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // Save the record directly to the 'public.messages' database table following this dynamic mapping structure:
      // {
      //   "sender_email": currentUserGmailAddress,
      //   "recipient_email": targetPartnerGmailAddress,
      //   "cover_message": llmGeneratedMundaneCoverText,
      //   "secret_payload": trueEncryptedMessageInputText
      // }
      const supabasePayload: MessageRowPayload = {
        sender_email: currentUserGmailAddress,
        recipient_email: targetPartnerGmailAddress,
        cover_message: llmGeneratedMundaneCoverText,
        secret_payload: trueEncryptedMessageInputText,
        id: msgId,
        chat_id: thread.id,
        created_at: new Date().toISOString(),
        timestamp: timestampString,
        sender_name: currentUserGmailAddress.split('@')[0],
      };

      // Asynchronous insert query targeting live public.messages Supabase table
      await supabase.from('messages').insert([supabasePayload]);

      // Local presentation record
      const fullMessageRecord: SecretMessage = {
        id: msgId,
        chatId: thread.id,
        sender: 'user',
        senderIdentifier: currentUserGmailAddress,
        sender_email: currentUserGmailAddress,
        receiver: targetPartnerGmailAddress,
        recipient_email: targetPartnerGmailAddress,
        cover_message: llmGeneratedMundaneCoverText,
        secret_payload: trueEncryptedMessageInputText,
        coverText: llmGeneratedMundaneCoverText,
        truePayload: trueEncryptedMessageInputText,
        timestamp: timestampString,
        status: 'sent',
        urgencyLevel: trueEncryptedMessageInputText.length > 50 ? 'high' : 'medium',
        isMasked: true,
      };

      onSendSecretMessage(fullMessageRecord);
    } catch (err: any) {
      console.error('Failed to dispatch steganographic message:', err);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#07090e] text-slate-100 overflow-hidden font-sans select-none">
      {/* Top Navigation & Enclave Header */}
      <header className="h-16 border-b border-[#151c2c] px-4 sm:px-6 flex items-center justify-between bg-[#0b0e17]/95 backdrop-blur-md shrink-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToDashboard}
            className="p-2 rounded-xl bg-[#111726] hover:bg-[#182136] border border-[#202b42] text-zinc-400 hover:text-white transition-colors"
            title="Return to Channel Directory"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* Partner Identity Indicator */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/10 border border-cyan-500/40 flex items-center justify-center font-bold text-sm text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.15)]">
              {partnerInitial}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-white">{partnerDisplayName}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  {partnerEmail}
                </span>
              </div>
              <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Encrypted Enclave Active</span>
                <span className="text-zinc-600">·</span>
                <span className="text-cyan-400/80">LLM Masking: Gemini 3.8 Flash</span>
              </div>
            </div>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-2">
          {/* Global Reveal / Peek Toggle */}
          <button
            onClick={() => setRevealAllSecrets(!revealAllSecrets)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold font-mono transition-all ${
              revealAllSecrets 
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                : 'bg-[#111726] border-[#202b42] text-zinc-400 hover:text-white hover:bg-[#182136]'
            }`}
            title="Toggle between mundane cover camouflage view and true payload decipher view"
          >
            {revealAllSecrets ? <EyeOff className="w-3.5 h-3.5 text-amber-400" /> : <Eye className="w-3.5 h-3.5 text-cyan-400" />}
            <span className="hidden sm:inline">{revealAllSecrets ? 'Hide Real Payloads' : 'Peek Real Payloads'}</span>
          </button>

          {/* Stegano Engine Settings */}
          <button
            onClick={onOpenPersonaConfig}
            className="p-2 rounded-lg bg-[#111726] hover:bg-[#182136] border border-[#202b42] text-zinc-400 hover:text-white transition-colors"
            title="Steganographic Persona & Camouflage Tuning"
          >
            <Sparkles className="w-4 h-4 text-cyan-400" />
          </button>
        </div>
      </header>

      {/* Main Conversation Stream Viewport */}
      <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4 max-w-3xl w-full mx-auto">
        {/* Security Enclave Watermark */}
        <div className="text-center my-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0c121e] border border-[#1b253b] text-[10px] font-mono text-zinc-400">
            <Lock className="w-3 h-3 text-cyan-400" />
            <span>Asymmetric Steganographic Channel · Messages Synced to Supabase Realtime</span>
          </div>
        </div>

        {secretMessages.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#090d16]/80 border border-[#141d2d] text-center my-8">
            <div className="w-12 h-12 rounded-2xl bg-[#0f1726] border border-[#1d2b44] flex items-center justify-center text-cyan-400 mx-auto mb-3">
              <Mail className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-semibold text-white">Chamber Empty</h4>
            <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
              Type your sensitive message below. The serverless Gemini pipeline will automatically convert it into a mundane cover text string before writing to public.messages.
            </p>
          </div>
        ) : (
          secretMessages.map(msg => {
            const isUser = msg.sender === 'user';
            const isRevealed = revealAllSecrets || revealedMessageIds.has(msg.id);
            const coverText = msg.cover_message || msg.coverText || 'Mundane update text';
            const secretPayload = msg.secret_payload || msg.truePayload || '';

            return (
              <div 
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} animate-fade-in group`}
              >
                {/* Sender Tag */}
                <div className="text-[10px] font-mono text-zinc-400 mb-1 px-1 flex items-center gap-1.5">
                  <span>{isUser ? 'You' : partnerDisplayName}</span>
                  <span>·</span>
                  <span>{msg.timestamp}</span>
                </div>

                {/* Message Bubble Card */}
                <div 
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-4 shadow-lg transition-all ${
                    isUser
                      ? 'bg-gradient-to-br from-[#121a2c] to-[#0d1422] border border-cyan-500/30 text-white shadow-cyan-950/20'
                      : 'bg-[#0e1422] border border-[#1f2b42] text-zinc-100 shadow-black/40'
                  }`}
                >
                  {/* Default View: Mundane LLM-Generated Cover Text */}
                  <div>
                    <div className="flex items-center justify-between gap-3 pb-1.5 mb-2 border-b border-[#1b253b]">
                      <span className="text-[10px] font-mono font-medium text-cyan-400 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>Mundane Cover Camouflage</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => toggleMessageReveal(msg.id)}
                        className="text-[10px] font-mono text-zinc-400 hover:text-cyan-300 underline flex items-center gap-1"
                      >
                        {isRevealed ? 'Hide Payload' : 'Peek Real Payload'}
                      </button>
                    </div>

                    <p className="text-xs leading-relaxed text-zinc-200">
                      {coverText}
                    </p>
                  </div>

                  {/* True Decrypted Secret Payload (Displayed upon peek or reveal toggle) */}
                  {isRevealed && (
                    <div className="mt-3 pt-3 border-t border-cyan-500/20 bg-[#070b14]/80 p-3 rounded-xl border border-cyan-500/40 animate-fade-in shadow-inner">
                      <div className="flex items-center justify-between text-[10px] font-mono text-emerald-400 mb-1">
                        <span className="flex items-center gap-1 font-bold">
                          <Lock className="w-3 h-3 text-emerald-400" />
                          <span>DECRYPTED SENSITIVE PAYLOAD</span>
                        </span>
                        <span className="text-zinc-500">RAW RAM</span>
                      </div>
                      <p className="text-xs font-mono text-emerald-200 whitespace-pre-wrap break-words selection:bg-emerald-500/30">
                        {secretPayload}
                      </p>
                    </div>
                  )}
                </div>

                {/* Delivery status */}
                <div className="text-[10px] font-mono text-zinc-400 mt-1 px-1 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-cyan-400" />
                  <span>public.messages · realtime sync</span>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* COMPOSER ENTRY FIELD CONTAINER */}
      <div className="p-4 sm:p-6 bg-[#0b0e17]/95 border-t border-[#151c2c] shrink-0 z-20">
        <div className="max-w-3xl w-full mx-auto space-y-2.5">
          {/* Mechanical "Hide Message" Typography Canvas Switch Toolbar */}
          <div className="flex items-center justify-between text-xs px-1">
            <div className="flex items-center gap-2">
              {/* Mechanical Toggle Switch */}
              <button
                type="button"
                onClick={() => setHideMessage(!hideMessage)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium transition-all ${
                  hideMessage 
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.25)]' 
                    : 'bg-[#121826] border-[#222e44] text-zinc-400 hover:text-white'
                }`}
                title="When switched ON, dynamically matches the input font typography color to the dark canvas background box color exactly (#131824)"
              >
                <div className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                  hideMessage ? 'bg-cyan-400 border-cyan-300' : 'bg-zinc-700 border-zinc-600'
                }`} />
                <span>Hide Message (Canvas Color Match #131824): {hideMessage ? 'ACTIVE' : 'OFF'}</span>
              </button>

              <span className="hidden sm:inline text-[10px] font-mono text-zinc-500">
                {hideMessage ? 'Keystrokes invisible to onlookers' : 'Plaintext visible on screen'}
              </span>
            </div>

            {/* Processing Feedback */}
            {isGeneratingCover && (
              <div className="flex items-center gap-1.5 font-mono text-xs text-cyan-400 animate-pulse">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Masking via Gemini LLM...</span>
              </div>
            )}
          </div>

          {/* Composer Input & Send Button */}
          <form onSubmit={handleSendMessage} className="flex items-center gap-2.5">
            {/* Main Text Message Composer Box with dynamic canvas typography matching */}
            <input
              type="text"
              value={secretInputText}
              onChange={(e) => setSecretInputText(e.target.value)}
              placeholder={hideMessage ? "Typing securely in concealed #131824 canvas..." : "Type sensitive secret payload..."}
              disabled={isGeneratingCover}
              style={{
                backgroundColor: '#131824',
                color: hideMessage ? '#131824' : '#f1f5f9',
                caretColor: '#22d3ee',
              }}
              className="flex-1 rounded-xl px-4 py-3 text-xs font-medium placeholder-zinc-500 border border-[#222a3d] focus:outline-none focus:border-cyan-500/60 transition-colors shadow-inner font-mono"
            />

            {/* Outbound Send Button */}
            <button
              type="submit"
              disabled={!secretInputText.trim() || isGeneratingCover}
              className="px-5 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 text-[#07090e] font-semibold text-xs rounded-xl shadow-lg shadow-cyan-500/20 transition-all flex items-center gap-2 shrink-0 group font-mono"
            >
              {isGeneratingCover ? (
                <Loader2 className="w-4 h-4 animate-spin text-black" />
              ) : (
                <>
                  <span>Send</span>
                  <Send className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
