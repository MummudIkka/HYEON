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
export const INITIAL_CHAT_THREADS: ChatThread[] = [
  {
    id: 'chat-rahul',
    contactName: 'Rahul',
    masked_name: 'Rahul',
    recipientIdentifier: 'founder@mchat.network',
    recipient_email: 'founder@mchat.network',
    senderIdentifier: 'operator@mchat.network',
    sender_email: 'operator@mchat.network',
    roleOrBio: 'College roommate & sports buddy',
    avatarSeed: 'rahul',
    lastMessage: 'yo you watching the match tonight? let me know',
    lastTimestamp: '10:42 AM',
    unreadCount: 0,
    isSteganoTarget: true,
    category: 'direct',
    persona: DEFAULT_PERSONA,
    decoyMessages: [
      {
        id: 'r1',
        sender: 'contact',
        text: 'yo machan you free this weekend for badminton?',
        timestamp: '09:30 AM',
        status: 'read',
      },
      {
        id: 'r2',
        sender: 'user',
        text: 'yeah Saturday morning works. Koramangala club court 3?',
        timestamp: '09:34 AM',
        status: 'read',
      },
      {
        id: 'r3',
        sender: 'contact',
        text: 'cool booked it for 7am. also check the fpl table lol',
        timestamp: '09:36 AM',
        status: 'read',
      },
      {
        id: 'r4',
        sender: 'user',
        text: 'haha saw that, Haaland triple captain paid off',
        timestamp: '09:40 AM',
        status: 'read',
      },
      {
        id: 'r5',
        sender: 'contact',
        text: 'yo you watching the match tonight? let me know',
        timestamp: '10:42 AM',
        status: 'delivered',
      },
    ],
  },
  {
    id: 'chat-sarah',
    contactName: 'Mom (Sarah)',
    masked_name: 'Mom (Sarah)',
    roleOrBio: 'Family · Home Chat',
    avatarSeed: 'sarah',
    lastMessage: 'Let me know if you need anything from the farmer market!',
    lastTimestamp: '09:15 AM',
    unreadCount: 1,
    isSteganoTarget: false,
    category: 'personal',
    decoyMessages: [
      {
        id: 's1',
        sender: 'contact',
        text: 'Good morning honey! Dad and I are heading out to the market around 10.',
        timestamp: '08:50 AM',
        status: 'read',
      },
      {
        id: 's2',
        sender: 'user',
        text: 'Morning mom! Can you pick up sourdough and fresh avocados if they have them?',
        timestamp: '09:02 AM',
        status: 'read',
      },
      {
        id: 's3',
        sender: 'contact',
        text: 'Let me know if you need anything from the farmer market!',
        timestamp: '09:15 AM',
        status: 'delivered',
      },
    ],
  },
  {
    id: 'chat-jordan',
    contactName: 'Jordan Vance',
    masked_name: 'Jordan Vance',
    roleOrBio: 'Calculus II · Campus Study Partner',
    avatarSeed: 'jordan',
    lastMessage: 'Awesome, chapter 4 problem set done. See you in class!',
    lastTimestamp: 'Yesterday',
    unreadCount: 0,
    isSteganoTarget: false,
    category: 'work',
    decoyMessages: [
      {
        id: 'j1',
        sender: 'contact',
        text: 'Did you use integration by parts for question 14 on page 412?',
        timestamp: 'Yesterday 04:30 PM',
        status: 'read',
      },
      {
        id: 'j2',
        sender: 'user',
        text: 'Yeah, let u = ln(x) and dv = x^2 dx. Comes out to (x^3 ln(x))/3 - x^3/9 + C.',
        timestamp: 'Yesterday 04:38 PM',
        status: 'read',
      },
      {
        id: 'j3',
        sender: 'contact',
        text: 'Awesome, chapter 4 problem set done. See you in class!',
        timestamp: 'Yesterday 04:40 PM',
        status: 'read',
      },
    ],
  },
  {
    id: 'chat-alex',
    contactName: 'Alex Rivera',
    masked_name: 'Alex Rivera',
    roleOrBio: 'Design Lead · Sprint 14 Sync',
    avatarSeed: 'alex',
    lastMessage: 'Shared the updated Figma link in Slack, check the dark palette',
    lastTimestamp: 'Yesterday',
    unreadCount: 0,
    isSteganoTarget: false,
    category: 'work',
    decoyMessages: [
      {
        id: 'a1',
        sender: 'contact',
        text: 'Hey! Quick check on the wireframe tokens for sprint 14.',
        timestamp: 'Yesterday 02:15 PM',
        status: 'read',
      },
      {
        id: 'a2',
        sender: 'user',
        text: 'Reviewed the dark-mode canvas, contrast ratios look crisp and clean.',
        timestamp: 'Yesterday 02:22 PM',
        status: 'read',
      },
      {
        id: 'a3',
        sender: 'contact',
        text: 'Shared the updated Figma link in Slack, check the dark palette',
        timestamp: 'Yesterday 02:25 PM',
        status: 'read',
      },
    ],
  },
  {
    id: 'chat-soccer',
    contactName: 'City League Field B',
    masked_name: 'City League Field B',
    roleOrBio: 'Weekend Soccer · Team Roster',
    avatarSeed: 'soccer',
    lastMessage: 'Match moved to 11:00 AM due to wet field condition',
    lastTimestamp: '2 days ago',
    unreadCount: 0,
    isSteganoTarget: false,
    category: 'groups',
    decoyMessages: [
      {
        id: 'sc1',
        sender: 'contact',
        text: 'Heads up team: Match has been moved to Field B at 11:00 AM.',
        timestamp: 'Oct 16, 09:45 AM',
        status: 'read',
      },
      {
        id: 'sc2',
        sender: 'user',
        text: 'Got it coach. Bringing extra cones and cold water bottles.',
        timestamp: 'Oct 16, 10:05 AM',
        status: 'read',
      },
      {
        id: 'sc3',
        sender: 'contact',
        text: 'Match moved to 11:00 AM due to wet field condition',
        timestamp: 'Oct 16, 10:10 AM',
        status: 'read',
      },
    ],
  },
];

// Inside the real secure chat, this is completely blank for new sessions
export const INITIAL_SECRET_MESSAGES: SecretMessage[] = [];

// ==========================================
// STANDARD PIN VIEW INITIAL DATA
// ==========================================
export const INITIAL_STANDARD_THREADS: StandardChatThread[] = [
  {
    id: 'std-1',
    title: 'Biology 101 Lab Team',
    category: 'school-group',
    participantsCount: 5,
    lastMessage: 'Remember to submit the lab report before midnight tonight',
    lastTimestamp: '11:45 AM',
    unreadCount: 2,
    messages: [
      {
        id: 'sm1',
        sender: 'Marcus Chen',
        senderName: 'Marcus Chen',
        text: 'Hey everyone, did we finish typing up section 3 on enzyme kinetics?',
        timestamp: '11:30 AM',
        isUser: false,
      },
      {
        id: 'sm2',
        sender: 'user',
        senderName: 'You',
        text: 'Yes! Added the graph from yesterday experiment to slide 4.',
        timestamp: '11:38 AM',
        isUser: true,
      },
      {
        id: 'sm3',
        sender: 'Sarah Miller',
        senderName: 'Sarah Miller',
        text: 'Remember to submit the lab report before midnight tonight',
        timestamp: '11:45 AM',
        isUser: false,
      },
    ],
  },
  {
    id: 'std-2',
    title: 'Room 4B Hallway Chat',
    category: 'friends',
    participantsCount: 4,
    lastMessage: 'Anyone ordering pizza for tonight?',
    lastTimestamp: 'Yesterday',
    unreadCount: 0,
    messages: [
      {
        id: 'sm4',
        sender: 'David Kim',
        senderName: 'David Kim',
        text: 'Hey, whose turn is it to buy dish soap?',
        timestamp: 'Yesterday 05:10 PM',
        isUser: false,
      },
      {
        id: 'sm5',
        sender: 'user',
        senderName: 'You',
        text: 'I picked some up from Target this morning, it is by the sink.',
        timestamp: 'Yesterday 05:22 PM',
        isUser: true,
      },
      {
        id: 'sm6',
        sender: 'David Kim',
        senderName: 'David Kim',
        text: 'Anyone ordering pizza for tonight?',
        timestamp: 'Yesterday 06:00 PM',
        isUser: false,
      },
    ],
  },
];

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
