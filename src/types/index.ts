export type AuthRoutingProfile = 'onboarding' | 'locked' | 'decoy' | 'standard' | 'secure';

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  duressPassword: string; // Decoy partition trigger
  normalPassword: string; // Standard chat partition trigger
  securePassword: string; // Secure enclave trigger
  includeDecoyPartition: boolean;
  includeStandardPartition: boolean;
  hasCompletedOnboarding: boolean;
  createdAt: string;
}

export interface DecoyCustomConfig {
  name?: string;
  fakePhoneNumber?: string;
  customSampleString?: string;
}

export interface TriplePinConfig {
  decoyPin: string;    // e.g. "9999" - Bypasses active messaging and spins up prompt-based decoy log
  standardPin: string; // e.g. "1234" - Regular chats & school group text streams with zero masking
  securePin: string;   // e.g. "0429" - Encrypted enclave with steganographic masking & micro-gestures
}

export interface PersonaConfig {
  displayName: string;
  relationship: string;
  traits: string;
  location: string;
  writingStyle: string;
  backgroundDossier: string;
}

export interface SecretMessage {
  id: string;
  chatId: string;
  sender: 'user' | 'contact' | string;
  senderIdentifier?: string; // real sender username or ID
  receiver?: string;         // real recipient username or ID
  sender_id?: string;
  recipient_id?: string;
  cover_message?: string;
  secret_payload?: string;
  coverText: string;
  truePayload: string;
  timestamp: string;
  status: 'sent' | 'delivered' | 'read';
  urgencyLevel: 'low' | 'medium' | 'high';
  revealedUntil?: number; // timestamp in ms
  isMasked?: boolean; // false when "Hide Message" toggle is OFF, true when ON (default true)
  audioPayload?: {
    audioUrl?: string; // object URL or base64 data URL
    durationSeconds?: number;
    mimeType?: string;
  };
  reactions?: string[]; // e.g. ['❤️', '👍']
}

export interface DecoyMessage {
  id: string;
  sender: 'user' | 'contact';
  text: string;
  timestamp: string;
  status: 'sent' | 'delivered' | 'read';
}

export interface ChatRequest {
  id: string;
  fromRealUsername: string; // Real username shown ONLY during incoming invitation/request
  fromRealEmail?: string;
  toIdentifier: string; // Target real username or email used for delivery
  senderFakeName?: string;
  senderTone?: string;
  senderSample?: string;
  initialCoverText?: string;
  initialPayload?: string;
  initialSecretPayload?: string;
  status: 'pending' | 'accepted' | 'declined' | 'rejected';
  createdAt: string;
  recipientFakeName?: string;
  recipientTone?: string;
  recipientSample?: string;
}

export interface ChatThread {
  id: string;
  contactName: string; // The FAKE USERNAME / COVER PROFILE NAME (displayed in UI)
  masked_name?: string; // User-defined masked persona name assigned to that contact profile block
  recipientIdentifier?: string; // Real username or email, strictly hidden from active chat UI
  senderIdentifier?: string;
  connectedRequestId?: string;
  avatarSeed: string;
  roleOrBio: string;
  lastMessage: string;
  lastTimestamp: string;
  unreadCount: number;
  isSteganoTarget: boolean;
  decoyMessages: DecoyMessage[];
  category: 'direct' | 'work' | 'personal' | 'groups';
  persona?: PersonaConfig;
}

// Standard View: Regular chats and school group text streams
export interface StandardMessage {
  id: string;
  sender: string;
  senderName: string;
  text: string;
  timestamp: string;
  isUser: boolean;
}

export interface StandardChatThread {
  id: string;
  title: string;
  category: 'school-group' | 'friends' | 'study';
  participantsCount?: number;
  lastMessage: string;
  lastTimestamp: string;
  unreadCount: number;
  messages: StandardMessage[];
}

// Decoy View: Automated log of realistic mock chat rows generated from user prompts
export interface DecoyPromptGeneratedRow {
  id: string;
  promptUsed: string;
  contactName: string;
  roleOrContext: string;
  avatarSeed: string;
  timestamp: string;
  unreadCount: number;
  messages: {
    id: string;
    sender: 'contact' | 'user';
    senderName: string;
    text: string;
    timestamp: string;
  }[];
}

export type GestureTriggerMode = 'interaction' | 'multi-emoji' | 'stegano-codeword';

export interface GestureTriggerProtocol {
  rawInputString: string; // User-defined natural-language prompt or input string
  mode: GestureTriggerMode; // 'interaction' | 'multi-emoji' | 'stegano-codeword'
  action?: 'double-click' | 'double-tap' | 'long-press';
  emojiSequence?: string[]; // e.g. ['👍', '❤️']
  codeWord?: string; // e.g. 'chameleon'
  summaryDescription: string;
}

export interface ProtocolSettings {
  ttlSeconds: number; // 5 to 10 seconds
  microGestureType: 'long-press' | 'double-tap';
  longPressDurationMs: number; // 1500 ms
  secondaryPasswordHash: string; // secondary password to unlock real board
  pins: TriplePinConfig;
  primaryPin: string; // legacy fallback
  gesture_trigger_protocol?: GestureTriggerProtocol;
}
