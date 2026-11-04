import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  ArrowLeft, 
  Send, 
  Loader2,
  Sparkles,
  Lock,
  Eye,
  EyeOff
} from 'lucide-react';
import { ChatThread, PersonaConfig, ProtocolSettings, SecretMessage } from '../types';
import { generateSteganoCover } from '../services/geminiService';
import { supabase, SupabaseMessagePayload } from '../services/supabaseClient';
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
  // Trimmed 20-message window state to prevent DOM tree blooming and mobile tab lag
  const [roomMessages, setRoomMessages] = useState<SecretMessage[]>(() => {
    return secretMessages.slice(-20);
  });

  // Local revealed secret messages state
  const [revealedMessageIds, setRevealedMessageIds] = useState<Set<string>>(new Set());

  // Message Composer State
  const [secretInputText, setSecretInputText] = useState('');
  const [isGeneratingCover, setIsGeneratingCover] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Mechanical "Hide Message" Typography Canvas Switch:
  // When active, dynamically matches font color to canvas background box color (#131824),
  // rendering typed characters completely invisible to onlookers during entry without disabling LLM masking.
  const [hideMessage, setHideMessage] = useState(true);

  // Auto-scroll ref
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Partner display name & verified Gmail address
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

  // Deterministic room ID bound to the communication link
  const roomId = [currentUserGmailAddress, targetPartnerGmailAddress].sort().join('_').replace(/[^a-zA-Z0-9]/g, '_');

  // -------------------------------------------------------------
  // 2. LIGHTWEIGHT DATA FETCHING (FIX TAB LAG/HANG)
  // Completely avoid fetching the entire history.
  // Use .order('created_at', { ascending: false }) and .range(0, 19) to pull only the 20 most recent items.
  // Store only this trimmed window in active component state.
  // -------------------------------------------------------------
  useEffect(() => {
    let isCancelled = false;

    const fetchRecentPaginatedMessages = async () => {
      if (!isValidGmail(currentUserGmailAddress) || !isValidGmail(targetPartnerGmailAddress)) {
        return;
      }

      setIsLoadingHistory(true);
      try {
        const queryFilter = `(sender_email = ${currentUserGmailAddress} AND recipient_email = ${targetPartnerGmailAddress}) OR (sender_email = ${targetPartnerGmailAddress} AND recipient_email = ${currentUserGmailAddress})`;
        
        // Pull only 20 most recent items using strict pagination
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .or(queryFilter)
          .order('created_at', { ascending: false })
          .range(0, 19);

        if (isCancelled) return;

        if (!error && Array.isArray(data)) {
          // Parse both secret_message and decoy_message together
          const mappedRecent: SecretMessage[] = data.map((row: any) => {
            const senderEmail = String(row.sender_email || row.sender_name || row.sender || '').trim().toLowerCase();
            const recipientEmail = String(row.recipient_email || row.recipient_id || row.receiver || '').trim().toLowerCase();
            const isUser = senderEmail === currentUserGmailAddress;
            const decoyText = String(row.decoy_message !== undefined ? row.decoy_message : (row.cover_message !== undefined ? row.cover_message : (row.coverText || row.text || ''))).trim();
            const secretText = String(row.secret_message !== undefined ? row.secret_message : (row.secret_payload !== undefined ? row.secret_payload : (row.truePayload || ''))).trim();
            const timestamp = row.timestamp || (row.created_at ? new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

            return {
              id: String(row.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
              chatId: row.chat_id || thread.id,
              sender: isUser ? 'user' : 'contact',
              senderIdentifier: senderEmail,
              sender_email: senderEmail,
              receiver: recipientEmail,
              recipient_email: recipientEmail,
              decoy_message: decoyText,
              secret_message: secretText,
              cover_message: decoyText,
              secret_payload: secretText,
              coverText: decoyText,
              truePayload: secretText,
              timestamp: timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              status: 'delivered',
              urgencyLevel: secretText.length > 50 ? 'high' : 'medium',
              isMasked: true,
            };
          });

          // Reverse descending fetch result so chronological order flows from top to bottom
          const chronologicalWindow = mappedRecent.reverse();

          // Store only this trimmed 20-message window in active component state
          setRoomMessages(chronologicalWindow);

          if (onLoadHistoricalMessages) {
            onLoadHistoricalMessages(chronologicalWindow);
          }
        }
      } catch (err) {
        console.warn('[Paginated Fetch] Notice:', err);
      } finally {
        if (!isCancelled) {
          setIsLoadingHistory(false);
        }
      }
    };

    fetchRecentPaginatedMessages();

    return () => {
      isCancelled = true;
    };
  }, [thread.id, currentUserGmailAddress, targetPartnerGmailAddress]);

  // -------------------------------------------------------------
  // 4. ROBUST REAL-TIME SUBSCRIPTIONS
  // Listen to changes using .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, ...)
  // bound to the active room channel. Cleanly merge incoming rows with 20-message state.
  // -------------------------------------------------------------
  useEffect(() => {
    const handleIncomingInsert = (payload: any) => {
      const newRow = payload?.new as SupabaseMessagePayload;
      if (!newRow) return;

      const senderEmail = String(newRow.sender_email || newRow.sender_name || newRow.sender || '').trim().toLowerCase();
      const recipientEmail = String(newRow.recipient_email || newRow.recipient_id || newRow.receiver || '').trim().toLowerCase();

      // Check if this row belongs to this conversation room
      const isForCurrentRoom = 
        (senderEmail === currentUserGmailAddress && recipientEmail === targetPartnerGmailAddress) ||
        (senderEmail === targetPartnerGmailAddress && recipientEmail === currentUserGmailAddress) ||
        newRow.room_id === roomId ||
        newRow.chat_id === thread.id;

      if (!isForCurrentRoom) return;

      const isUser = senderEmail === currentUserGmailAddress;
      const decoyText = String(newRow.decoy_message !== undefined ? newRow.decoy_message : (newRow.cover_message !== undefined ? newRow.cover_message : (newRow.coverText || newRow.text || ''))).trim();
      const secretText = String(newRow.secret_message !== undefined ? newRow.secret_message : (newRow.secret_payload !== undefined ? newRow.secret_payload : (newRow.truePayload || ''))).trim();
      const timestamp = newRow.timestamp || (newRow.created_at ? new Date(newRow.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      const msgId = String(newRow.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`);

      const incomingMsg: SecretMessage = {
        id: msgId,
        chatId: newRow.chat_id || thread.id,
        sender: isUser ? 'user' : 'contact',
        senderIdentifier: senderEmail,
        sender_email: senderEmail,
        receiver: recipientEmail,
        recipient_email: recipientEmail,
        decoy_message: decoyText,
        secret_message: secretText,
        cover_message: decoyText,
        secret_payload: secretText,
        coverText: decoyText,
        truePayload: secretText,
        timestamp,
        status: 'delivered',
        urgencyLevel: secretText.length > 50 ? 'high' : 'medium',
        isMasked: true,
      };

      // Cleanly merge with the 20-message display state without mutation, preventing memory leak
      setRoomMessages(prev => {
        if (prev.some(m => String(m.id) === msgId)) return prev;
        const updated = [...prev, incomingMsg];
        return updated.slice(-20); // Strict 20 items ceiling
      });
    };

    // Initialize room-bound real-time subscription channel
    const roomChannel = supabase
      .channel(`room_${roomId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        handleIncomingInsert
      )
      .subscribe();

    return () => {
      roomChannel.unsubscribe();
    };
  }, [roomId, thread.id, currentUserGmailAddress, targetPartnerGmailAddress]);

  // Auto scroll to latest message smoothly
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
  // 3. SECURE & DECOY MESSAGE TRANSMISSION
  // Packages both secret_message & decoy_message explicitly.
  // Both users receive the unified payload via real-time stream.
  // The recipient interface displays decoy instantly while secret payload awaits decryption trigger.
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

    // Capture recent 5 decoy messages for contextual continuity
    const recentCoversHistory: string[] = roomMessages
      .map(s => s.decoy_message || s.cover_message || s.coverText)
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .slice(-5);

    setIsGeneratingCover(true);

    try {
      const activePersona = thread.persona || persona;
      const result = await generateSteganoCover(trueSensitiveMessageText, activePersona, recentCoversHistory);
      const generatedMundaneCoverText = result.coverText || 'Sounds good, let me check and get back to you shortly.';

      // Explicitly package both secret_message and decoy_message into the insert payload
      const insertPayload = { 
        sender_email: currentUserEmailString, 
        recipient_email: targetPartnerEmailString, 
        decoy_message: generatedMundaneCoverText, 
        secret_message: trueSensitiveMessageText,
        cover_message: generatedMundaneCoverText, 
        secret_payload: trueSensitiveMessageText,
        room_id: roomId,
        chat_id: thread.id,
      };

      const { data } = await supabase.from('messages').insert([insertPayload]);

      const insertedRow = (data && data[0]) ? data[0] : null;
      const msgId = String(insertedRow?.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
      const timestampString = insertedRow?.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // Cleanly append to local 20-message window
      const localRecord: SecretMessage = {
        id: msgId,
        chatId: thread.id,
        sender: 'user',
        senderIdentifier: currentUserEmailString,
        sender_email: currentUserEmailString,
        receiver: targetPartnerEmailString,
        recipient_email: targetPartnerEmailString,
        decoy_message: generatedMundaneCoverText,
        secret_message: trueSensitiveMessageText,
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
        if (prev.some(m => String(m.id) === msgId)) return prev;
        const updated = [...prev, localRecord];
        return updated.slice(-20);
      });

      onSendSecretMessage(localRecord);
    } catch (err: any) {
      console.error('Failed to dispatch message payload:', err);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-[100dvh] w-full bg-[#07090e] text-slate-100 overflow-hidden font-sans select-none overscroll-none">
      {/* Mobile-Responsive Header: Portrait & Landscape optimized */}
      <header className="h-14 sm:h-16 border-b border-[#151c2c] px-3 sm:px-6 flex items-center justify-between bg-[#0b0e17]/95 backdrop-blur-md shrink-0 z-20">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={onBackToDashboard}
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#111726] active:bg-[#1c253b] hover:bg-[#182136] border border-[#202b42] text-zinc-400 hover:text-white transition-colors"
            title="Return to Channel Directory"
            aria-label="Back to contacts"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* Partner Identity Indicator */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/10 border border-cyan-500/40 flex items-center justify-center font-bold text-xs sm:text-sm text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.15)] shrink-0">
              {partnerInitial}
            </div>

            <div className="leading-tight">
              <span className="font-semibold text-xs sm:text-sm text-white block truncate max-w-[150px] sm:max-w-[240px]">
                {partnerDisplayName}
              </span>
              <span className="text-[10px] font-mono text-zinc-500 block truncate max-w-[150px] sm:max-w-[240px]">
                {partnerEmail}
              </span>
            </div>
          </div>
        </div>

        {/* Steganographic Persona Tuning Trigger */}
        <div className="flex items-center gap-2">
          {isLoadingHistory && (
            <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono text-cyan-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Syncing 20 items...</span>
            </div>
          )}

          <button
            onClick={onOpenPersonaConfig}
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#111726] active:bg-[#1c253b] hover:bg-[#182136] border border-[#202b42] text-zinc-400 hover:text-white transition-colors"
            title="Steganographic Persona Tuning"
            aria-label="Persona configuration"
          >
            <Sparkles className="w-4 h-4 text-cyan-400" />
          </button>
        </div>
      </header>

      {/* Main Conversation Stream Viewport: Strict 20 Items Window (prevents tab lag/freeze) */}
      <div className="flex-1 p-3 sm:p-6 overflow-y-auto space-y-3 max-w-3xl w-full mx-auto overscroll-contain">
        {roomMessages.length === 0 ? (
          <div className="p-6 sm:p-8 rounded-2xl bg-[#090d16]/80 border border-[#141d2d] text-center my-6">
            <h4 className="text-sm font-semibold text-white">Chamber Ready</h4>
            <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
              Type your sensitive message below. The serverless Gemini pipeline will automatically convert it into a mundane decoy text before write-through.
            </p>
          </div>
        ) : (
          roomMessages.map(msg => {
            const isUser = msg.sender === 'user' || msg.sender_email === currentUserGmailAddress;
            const isRevealed = revealedMessageIds.has(msg.id);
            // Unified payload: decoy displayed immediately, secret displayed on tap trigger
            const decoyText = msg.decoy_message || msg.cover_message || msg.coverText || 'Mundane update text';
            const secretText = msg.secret_message || msg.secret_payload || msg.truePayload || '';

            return (
              <div 
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} animate-fade-in`}
              >
                {/* Asymmetric Chat Bubble Layout:
                    - Sent Messages: Forced to RIGHT side, sleek muted dark violet background container (#241335)
                    - Received Messages: Forced to LEFT side, sleek dark charcoal-grey background color (#181a20) */}
                <div 
                  onClick={() => toggleMessageReveal(msg.id)}
                  title="Tap to reveal decrypted sensitive payload"
                  className={`cursor-pointer max-w-[85%] sm:max-w-[70%] p-3 sm:p-3.5 rounded-2xl transition-all shadow-md active:scale-[0.99] touch-manipulation ${
                    isUser
                      ? 'bg-[#241335] text-white border border-[#442363]/50 rounded-tr-sm shadow-purple-950/20'
                      : 'bg-[#181a20] text-[#e4e6eb] border border-[#2b2d35]/60 rounded-tl-sm shadow-black/30'
                  }`}
                >
                  {/* Clean Decoy Text Content (mundane disguise displayed instantly) */}
                  <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap select-text">
                    {decoyText}
                  </p>

                  {/* Secret Payload revealed upon tap shortcut trigger */}
                  {isRevealed && (
                    <div 
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2.5 pt-2.5 border-t border-white/10 bg-black/50 p-2.5 rounded-xl border border-white/10 animate-fade-in"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-cyan-300 mb-1">
                        <span className="flex items-center gap-1 font-semibold">
                          <Lock className="w-3 h-3 text-cyan-400" />
                          <span>DECRYPTED PAYLOAD</span>
                        </span>
                        <button 
                          onClick={() => toggleMessageReveal(msg.id)}
                          className="text-zinc-400 hover:text-white p-1"
                        >
                          Hide
                        </button>
                      </div>
                      <p className="text-xs font-mono text-white whitespace-pre-wrap break-words select-text">
                        {secretText}
                      </p>
                    </div>
                  )}
                </div>

                {/* Clean Timestamp Indicator */}
                <span className={`text-[10px] font-mono text-zinc-500 mt-0.5 px-1 ${isUser ? 'text-right' : 'text-left'}`}>
                  {msg.timestamp}
                </span>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* COMPOSER ENTRY FIELD CONTAINER: Mobile-responsive and touch-optimized */}
      <div className="p-3 sm:p-5 bg-[#0b0e17]/95 border-t border-[#151c2c] shrink-0 z-20 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <div className="max-w-3xl w-full mx-auto space-y-2">
          {/* Mechanical "Hide Message" Typography Canvas Switch Toolbar */}
          <div className="flex items-center justify-between text-xs px-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHideMessage(!hideMessage)}
                className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border text-[11px] sm:text-xs font-mono font-medium transition-all min-h-[36px] ${
                  hideMessage 
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.25)]' 
                    : 'bg-[#121826] border-[#222e44] text-zinc-400 hover:text-white'
                }`}
                title="When active, dynamically matches the input font typography color to the dark canvas background box color exactly (#131824)"
              >
                <div className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border transition-colors ${
                  hideMessage ? 'bg-cyan-400 border-cyan-300' : 'bg-zinc-700 border-zinc-600'
                }`} />
                <span>Hide (#131824): {hideMessage ? 'ON' : 'OFF'}</span>
              </button>

              <span className="hidden sm:inline text-[10px] font-mono text-zinc-500">
                {hideMessage ? 'Keystrokes invisible to onlookers' : 'Plaintext visible'}
              </span>
            </div>

            {/* Processing Feedback */}
            {isGeneratingCover && (
              <div className="flex items-center gap-1.5 font-mono text-xs text-cyan-400 animate-pulse">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="text-[11px] sm:text-xs">Masking via LLM...</span>
              </div>
            )}
          </div>

          {/* Composer Input & Send Button */}
          <form onSubmit={handleSendMessage} className="flex items-center gap-2">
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
              className="flex-1 rounded-xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium placeholder-zinc-500 border border-[#222a3d] focus:outline-none focus:border-cyan-500/60 transition-colors shadow-inner font-mono min-h-[44px]"
            />

            <button
              type="submit"
              disabled={!secretInputText.trim() || isGeneratingCover}
              className="px-4 sm:px-5 py-2.5 sm:py-3 min-h-[44px] min-w-[44px] bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 active:scale-95 disabled:opacity-40 text-[#07090e] font-semibold text-xs sm:text-sm rounded-xl shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-1.5 shrink-0 group font-mono"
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
