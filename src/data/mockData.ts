import { 
  ChatThread, 
  PersonaConfig, 
  ProtocolSettings, 
  SecretMessage,
  StandardChatThread,
  DecoyPromptGeneratedRow
} from '../types';

export const DEFAULT_PERSONA: PersonaConfig = {
  displayName: 'Rahul',
  relationship: 'College roommate & weekend sports buddy',
  traits: 'Passionate about cricket, informal, uses casual Bangalore tech slang, terse sentences, lowercase enthusiast',
  location: 'Indiranagar / Koramangala, Bangalore',
  writingStyle: 'Casual mobile texting, skips punctuation, uses "yo", "bro", "machan", occasional typo',
  backgroundDossier: 'Works as a frontend engineer at a fintech startup, plays badminton on weekends, obsessed with filter coffee and Premier League highlights',
};

export const DEFAULT_SETTINGS: ProtocolSettings = {
  ttlSeconds: 7, // 7 seconds (within 5-10s specification)
  microGestureType: 'long-press',
  longPressDurationMs: 1500, // exactly 1.5 seconds hold
  secondaryPasswordHash: 'cipher99', // designated secondary password to unlock real board inside secure enclave
  pins: {
    decoyPin: '9999',    // Decoy / Duress partition: spins up interactive prompt-generated mock chat log
    standardPin: '1234', // Standard partition: regular messaging with school group streams & zero masking
    securePin: '0429',   // Secure partition: real-time encrypted enclave with steganographic masking
  },
  primaryPin: '0429',
  gesture_trigger_protocol: {
    rawInputString: 'Hold message for 1.5s',
    mode: 'interaction',
    action: 'long-press',
    summaryDescription: 'Long-press hold on dark message container (1.5s)',
  },
};

// ==========================================
// SECURE ENCLAVE INITIAL DATA
// Usual chats shown on the home page with realistic mundane decoy conversations
// Inside the real secure chat (unlocked with "cipher99"), messages are completely blank for fresh sessions
// ==========================================
export const INITIAL_CHAT_THREADS: ChatThread[] = [];

// Inside the real secure chat, this is completely blank for new sessions
export const INITIAL_SECRET_MESSAGES: SecretMessage[] = [];

// ==========================================
// STANDARD PIN VIEW INITIAL DATA
// ==========================================
export const INITIAL_STANDARD_THREADS: StandardChatThread[] = [];

// ==========================================
// DECOY PIN VIEW INITIAL DATA
// (Dynamic frontend array with an automated log of realistic, mundane mock chat rows generated from user prompts)
// ==========================================
export const INITIAL_DECOY_PROMPT_ROWS: DecoyPromptGeneratedRow[] = [
  {
    id: 'decoy-row-1',
    promptUsed: 'Dinner plans with mom and sister',
    contactName: 'Mom (Sarah Adams)',
    roleOrContext: 'Family · Home Chat',
    avatarSeed: 'mom',
    timestamp: 'Just now',
    unreadCount: 1,
    messages: [
      {
        id: 'd1',
        sender: 'contact',
        senderName: 'Mom',
        text: 'Hey sweetheart! Are we still making pasta for dinner on Friday or did your sister want tacos?',
        timestamp: '12:15 PM',
      },
      {
        id: 'd2',
        sender: 'user',
        senderName: 'You',
        text: 'Pasta sounds great! I can pick up parmesan and fresh basil on my way back.',
        timestamp: '12:20 PM',
      },
      {
        id: 'd3',
        sender: 'contact',
        senderName: 'Mom',
        text: 'Perfect, dad already picked up the garlic bread. See you around 6:30!',
        timestamp: '12:22 PM',
      },
    ],
  },
  {
    id: 'decoy-row-2',
    promptUsed: 'Weekend soccer league match reschedule',
    contactName: 'Coach Dave (City League)',
    roleOrContext: 'Weekend League · Field 3',
    avatarSeed: 'coach',
    timestamp: '10:05 AM',
    unreadCount: 0,
    messages: [
      {
        id: 'd4',
        sender: 'contact',
        senderName: 'Coach Dave',
        text: 'Heads up team: Due to the rain yesterday, our match has been moved to Field B at 11:00 AM.',
        timestamp: '09:45 AM',
      },
      {
        id: 'd5',
        sender: 'user',
        senderName: 'You',
        text: 'Got it coach. Bringing the extra shin guards and water bottles.',
        timestamp: '10:05 AM',
      },
    ],
  },
  {
    id: 'decoy-row-3',
    promptUsed: 'Calculus homework partner discussion',
    contactName: 'Jordan Vance (Math Partner)',
    roleOrContext: 'Calculus II · Stewart 8th Ed',
    avatarSeed: 'jordan',
    timestamp: 'Yesterday',
    unreadCount: 0,
    messages: [
      {
        id: 'd6',
        sender: 'contact',
        senderName: 'Jordan',
        text: 'Did you use integration by parts for question 14 on page 412?',
        timestamp: 'Yesterday 04:30 PM',
      },
      {
        id: 'd7',
        sender: 'user',
        senderName: 'You',
        text: 'Yeah, let u = ln(x) and dv = x^2 dx. Comes out to (x^3 ln(x))/3 - x^3/9 + C.',
        timestamp: 'Yesterday 04:38 PM',
      },
      {
        id: 'd8',
        sender: 'contact',
        senderName: 'Jordan',
        text: 'Awesome, that matches my answer sheet. Thanks!',
        timestamp: 'Yesterday 04:40 PM',
      },
    ],
  },
];
