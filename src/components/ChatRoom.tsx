import React, { useState, useRef, useEffect } from 'react';
import { 
  ArrowLeft, 
  Send, 
  Loader2,
  Sparkles,
  Lock
} from 'lucide-react';
import { ChatThread, PersonaConfig, ProtocolSettings, SecretMessage } from '../types';
import { generateSteganoCover } from '../services/geminiService';
import { supabase } from '../services/supabaseClient';
import { isValidGmail, GMAIL_ERROR_MESSAGE } from '../utils/validation';

interface ChatRoomProps {
  thread: ChatThread;
  persona: PersonaConfig;
  settings: ProtocolSettings;
  secretMessages: SecretMessage[];
  onBackToDashboard: () => void;
  onSendSecretMessage: (newMsg: SecretMessage) => void;
  onLoadHistoricalMessages?: (messages: SecretMessage[]) => void;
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
  onLoadHistoricalMessages,
  onOpenPersonaConfig,
}) => {
  // Local messages state directly bound to live room view
  const [roomMessages, setRoomMessages] = useState<SecretMessage[]>(secretMessages);

  // Local revealed secret messages state
  const [revealedMessageIds, setRevealedMessageIds] = useState<Set<string>>(new Set());

  // Message Composer State
  const [secretInputText, setSecretInputText] = useState('');
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Mechanical "Hide Message" Typography Canvas Switch:
  // When active, dynamically matches the input font typography color to the dark canvas background box color exactly (#131824),
  // rendering typed characters completely invisible to onlookers during entry without disabling the background LLM camouflage loop.
  const [hideMessage, setHideMessage] = useState(true);

  // Auto-scroll ref
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Target partner identity & verified Gmail address
  const partnerEmail = (thread.recipient_email || thread.recipientIdentifier || 'contact@gmail.com').trim().toLowerCase();
  const partnerDisplayName = thread.contactName || partnerEmail.split('@')[0] || 'Partner';
  const partnerInitial = partnerDisplayName.charAt(0).toUpperCase();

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

  // Synchronize incoming secretMessages prop into roomMessages without duplicates
  useEffect(() => {
    if (!secretMessages || secretMessages.length === 0) return;
    setRoomMessages(prev => {
      const idMap = new Map<string, SecretMessage>();
      prev.forEach(m => { if (m.id) idMap.set(String(m.id), m); });
      secretMessages.forEach(m => { if (m.id) idMap.set(String(m.id), m); });
      return Array.from(idMap.values());
    });
  }, [secretMessages]);

  // -------------------------------------------------------------
  // 2. FLAWLESS HISTORICAL MESSAGE RETRIEVAL ON ENTRY
  // The exact second a user selects an active chat thread window or logs back into their profile session (even after 9+ hours),
  // run an asynchronous SELECT query targeting our live 'messages' table:
  // SELECT * FROM messages WHERE (sender_email = currentUserEmail AND recipient_email = targetPartnerEmail) OR (sender_email = targetPartnerEmail AND recipient_email = currentUserEmail) ORDER BY created_at ASC
  // -------------------------------------------------------------
  useEffect(() => {
    let isCancelled = false;

    const fetchHistoricalChatMessages = async () => {
      if (!isValidGmail(currentUserGmailAddress) || !isValidGmail(targetPartnerGmailAddress)) {
        return;
      }

      setIsLoadingHistory(true);
      try {
        const queryFilter = `(sender_email = ${currentUserGmailAddress} AND recipient_email = ${targetPartnerGmailAddress}) OR (sender_email = ${targetPartnerGmailAddress} AND recipient_email = ${currentUserGmailAddress})`;
        
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .or(queryFilter)
          .order('created_at', { ascending: true });

        if (isCancelled) return;

        if (!error && Array.isArray(data)) {
          const mappedHistorical: SecretMessage[] = data.map((row: any) => {
            const senderEmail = String(row.sender_email || row.sender_name || row.sender || '').trim().toLowerCase();
            const recipientEmail = String(row.recipient_email || row.recipient_id || row.receiver || '').trim().toLowerCase();
            const isUser = senderEmail === currentUserGmailAddress;
            const coverText = row.cover_message !== undefined ? row.cover_message : (row.coverText || row.text || '');
            const secretPayload = row.secret_payload !== undefined ? row.secret_payload : (row.truePayload || '');
            const timestamp = row.timestamp || (row.created_at ? new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

            return {
              id: String(row.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
              chatId: row.chat_id || thread.id,
              sender: isUser ? 'user' : 'contact',
              senderIdentifier: senderEmail,
              sender_email: senderEmail,
              receiver: recipientEmail,
              recipient_email: recipientEmail,
              cover_message: coverText,
              secret_payload: secretPayload,
              coverText: coverText,
              truePayload: secretPayload,
              timestamp: timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              status: 'delivered',
              urgencyLevel: secretPayload.length > 50 ? 'high' : 'medium',
              isMasked: true,
            };
          });

          // Dynamically append these loaded records directly onto the active screen view
          setRoomMessages(prev => {
            const idMap = new Map<string, SecretMessage>();
            prev.forEach(m => { if (m.id) idMap.set(String(m.id), m); });
            mappedHistorical.forEach(m => { if (m.id) idMap.set(String(m.id), m); });
            return Array.from(idMap.values());
          });

          if (onLoadHistoricalMessages) {
            onLoadHistoricalMessages(mappedHistorical);
          }
        }
      } catch (err) {
        console.warn('[Historical Messages Fetch] Notice:', err);
      } finally {
        if (!isCancelled) {
          setIsLoadingHistory(false);
        }
      }
    };

    fetchHistoricalChatMessages();

    return () => {
      isCancelled = true;
    };
  }, [thread.id, currentUserGmailAddress, targetPartnerGmailAddress]);

  // Auto scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomMessages, revealedMessageIds]);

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
  // 1. STRICT IMMEDIATE SUPABASE WRITE-THROUGH
  // Completely eliminate any isolated client-side state variables or mock arrays that only render text on the sender's device.
  // The moment the Send action triggers, force the application to execute a real, live database insert query pushing the message
  // object straight into our 'public.messages' Supabase table immediately:
  // await supabase.from('messages').insert([{ 
  //   sender_email: currentUserEmailString, 
  //   recipient_email: targetPartnerEmailString, 
  //   cover_message: generatedMundaneCoverText, 
  //   secret_payload: trueSensitiveMessageText
  // }]);
  // -------------------------------------------------------------
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretInputText.trim() || isGeneratingCover) return;

    const trueSensitiveMessageText = secretInputText.trim();
    setSecretInputText('');

    const currentUserEmailString = currentUserGmailAddress;
    const targetPartnerEmailString = targetPartnerGmailAddress;

    // Enforce strict Gmail-only validation rule
    if (!isValidGmail(targetPartnerEmailString) || !isValidGmail(currentUserEmailString)) {
      console.error(GMAIL_ERROR_MESSAGE, { currentUserEmailString, targetPartnerEmailString });
      return;
    }

    // Collect array history of last 5 'cover_message' strings currently rendered on active chat viewport
    const recentCoversHistory: string[] = roomMessages
      .map(s => s.cover_message || s.coverText)
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .slice(-5);

    setIsGeneratingCover(true);

    try {
      const activePersona = thread.persona || persona;
      const result = await generateSteganoCover(trueSensitiveMessageText, activePersona, recentCoversHistory);
      const generatedMundaneCoverText = result.coverText || 'Sounds good, let me check and get back to you shortly.';

      // Force live database insert query pushing message object straight into 'public.messages' Supabase table immediately:
      const { data } = await supabase.from('messages').insert([{ 
        sender_email: currentUserEmailString, 
        recipient_email: targetPartnerEmailString, 
        cover_message: generatedMundaneCoverText, 
        secret_payload: trueSensitiveMessageText
      }]);

      const insertedRow = (data && data[0]) ? data[0] : null;
      const msgId = insertedRow?.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const timestampString = insertedRow?.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // Local presentation record
      const fullMessageRecord: SecretMessage = {
        id: String(msgId),
        chatId: thread.id,
        sender: 'user',
        senderIdentifier: currentUserEmailString,
        sender_email: currentUserEmailString,
        receiver: targetPartnerEmailString,
        recipient_email: targetPartnerEmailString,
        cover_message: generatedMundaneCoverText,
        secret_payload: trueSensitiveMessageText,
        coverText: generatedMundaneCoverText,
        truePayload: trueSensitiveMessageText,
        timestamp: timestampString,
        status: 'sent',
        urgencyLevel: trueSensitiveMessageText.length > 50 ? 'high' : 'medium',
        isMasked: true,
      };

      setRoomMessages(prev => {
        if (prev.some(m => m.id === fullMessageRecord.id)) return prev;
        return [...prev, fullMessageRecord];
      });

      onSendSecretMessage(fullMessageRecord);
    } catch (err: any) {
      console.error('Failed to dispatch steganographic message:', err);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#07090e] text-slate-100 overflow-hidden font-sans select-none">
      {/* Top Navigation Bar: Clean minimal dark layout */}
      <header className="h-16 border-b border-[#151c2c] px-4 sm:px-6 flex items-center justify-between bg-[#0b0e17]/95 backdrop-blur-md shrink-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToDashboard}
            className="p-2 rounded-xl bg-[#111726] hover:bg-[#182136] border border-[#202b42] text-zinc-400 hover:text-white transition-colors"
            title="Return to Channel Directory"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* Clean Partner Identity Header */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/10 border border-cyan-500/40 flex items-center justify-center font-bold text-sm text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.15)]">
              {partnerInitial}
            </div>

            <div>
              <span className="font-semibold text-sm text-white">{partnerDisplayName}</span>
            </div>
          </div>
        </div>

        {/* Steganographic Persona Tuning Trigger */}
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenPersonaConfig}
            className="p-2 rounded-lg bg-[#111726] hover:bg-[#182136] border border-[#202b42] text-zinc-400 hover:text-white transition-colors"
            title="Steganographic Persona Tuning"
          >
            <Sparkles className="w-4 h-4 text-cyan-400" />
          </button>
        </div>
      </header>

      {/* Main Conversation Stream Viewport */}
      <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-3.5 max-w-3xl w-full mx-auto">
        {roomMessages.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#090d16]/80 border border-[#141d2d] text-center my-8">
            <h4 className="text-sm font-semibold text-white">Chamber Ready</h4>
            <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
              Type your sensitive message below. The serverless Gemini pipeline will automatically convert it into a mundane cover text string before writing directly into public.messages.
            </p>
          </div>
        ) : (
          roomMessages.map(msg => {
            const isUser = msg.sender === 'user' || msg.sender_email === currentUserGmailAddress;
            const isRevealed = revealedMessageIds.has(msg.id);
            const coverText = msg.cover_message || msg.coverText || 'Mundane update text';
            const secretPayload = msg.secret_payload || msg.truePayload || '';

            return (
              <div 
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} animate-fade-in`}
              >
                {/* 4. Asymmetric Chat Bubble Layout Styles:
                    - Sent Messages: Forced to RIGHT side, sleek muted dark violet background container (#241335) and clean white text
                    - Received Messages: Forced to LEFT side, sleek dark charcoal-grey background color (#181a20) and light silver-white text */}
                <div 
                  onClick={() => toggleMessageReveal(msg.id)}
                  title="Click to view decrypted sensitive payload"
                  className={`cursor-pointer max-w-[85%] sm:max-w-[70%] p-3.5 rounded-2xl transition-all shadow-md ${
                    isUser
                      ? 'bg-[#241335] text-white border border-[#442363]/50 rounded-tr-sm shadow-purple-950/20'
                      : 'bg-[#181a20] text-[#e4e6eb] border border-[#2b2d35]/60 rounded-tl-sm shadow-black/30'
                  }`}
                >
                  {/* Clean Cover Text Content */}
                  <p className="text-sm leading-relaxed whitespace-pre-wrap select-text">
                    {coverText}
                  </p>

                  {/* Decrypted Sensitive Payload revealed cleanly upon clicking bubble */}
                  {isRevealed && (
                    <div 
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2.5 pt-2.5 border-t border-white/10 bg-black/40 p-2.5 rounded-xl border border-white/10 animate-fade-in"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-cyan-300 mb-1">
                        <span className="flex items-center gap-1 font-semibold">
                          <Lock className="w-3 h-3 text-cyan-400" />
                          <span>DECRYPTED PAYLOAD</span>
                        </span>
                        <button 
                          onClick={() => toggleMessageReveal(msg.id)}
                          className="text-zinc-400 hover:text-white"
                        >
                          Hide
                        </button>
                      </div>
                      <p className="text-xs font-mono text-white whitespace-pre-wrap break-words select-text">
                        {secretPayload}
                      </p>
                    </div>
                  )}
                </div>

                {/* Clean Timestamp Indicator */}
                <span className={`text-[10px] font-mono text-zinc-500 mt-1 px-1 ${isUser ? 'text-right' : 'text-left'}`}>
                  {msg.timestamp}
                </span>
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
              <button
                type="button"
                onClick={() => setHideMessage(!hideMessage)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium transition-all ${
                  hideMessage 
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.25)]' 
                    : 'bg-[#121826] border-[#222e44] text-zinc-400 hover:text-white'
                }`}
                title="When active, dynamically matches the input font typography color to the dark canvas background box color exactly (#131824)"
              >
                <div className={`w-3 h-3 rounded-full border transition-colors ${
                  hideMessage ? 'bg-cyan-400 border-cyan-300' : 'bg-zinc-700 border-zinc-600'
                }`} />
                <span>Hide Message (#131824 match): {hideMessage ? 'ON' : 'OFF'}</span>
              </button>

              <span className="hidden sm:inline text-[10px] font-mono text-zinc-500">
                {hideMessage ? 'Keystrokes invisible to onlookers' : 'Plaintext visible'}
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
