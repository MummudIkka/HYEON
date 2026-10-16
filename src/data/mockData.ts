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
};

// ==========================================
// SECURE ENCLAVE INITIAL DATA
// ==========================================
export const INITIAL_CHAT_THREADS: ChatThread[] = [
  {
    id: 'rahul-main',
    contactName: 'Rahul',
    avatarSeed: 'rahul',
    roleOrBio: 'Frontend Engineer @ FinTech · Active now',
    lastMessage: 'Hey man, did you see the match highlights earlier?',
    lastTimestamp: '10:42 PM',
    unreadCount: 2,
    isSteganoTarget: true,
    category: 'direct',
    decoyMessages: [
      {
        id: 'decoy-r-1',
        sender: 'contact',
        text: 'Yo, did you catch the match highlights earlier? That final over was completely wild.',
        timestamp: '10:30 PM',
        status: 'read',
      },
      {
        id: 'decoy-r-2',
        sender: 'user',
        text: 'Yeah saw the recap! Bowling in the death overs was top notch.',
        timestamp: '10:34 PM',
        status: 'read',
      },
      {
        id: 'decoy-r-3',
        sender: 'contact',
        text: 'Are we still on for badminton this Saturday morning near the stadium?',
        timestamp: '10:41 PM',
        status: 'read',
      },
      {
        id: 'decoy-r-4',
        sender: 'contact',
        text: 'Also let me know if you want me to bring the spare Yonex racket.',
        timestamp: '10:42 PM',
        status: 'delivered',
      },
    ],
  },
  {
    id: 'marcus-tech',
    contactName: 'Marcus Vance',
    avatarSeed: 'marcus',
    roleOrBio: 'Staff Platform Architect · Last seen 1h ago',
    lastMessage: 'Merged the migration PR. Staging pipeline is green.',
    lastTimestamp: '08:15 PM',
    unreadCount: 0,
    isSteganoTarget: false,
    category: 'work',
    decoyMessages: [
      {
        id: 'decoy-m-1',
        sender: 'contact',
        text: 'Hey, did you review the cache invalidation rollout?',
        timestamp: '07:45 PM',
        status: 'read',
      },
      {
        id: 'decoy-m-2',
        sender: 'user',
        text: 'Checked the traces, memory usage stayed under 420MB. Good to deploy.',
        timestamp: '07:58 PM',
        status: 'read',
      },
      {
        id: 'decoy-m-3',
        sender: 'contact',
        text: 'Merged the migration PR. Staging pipeline is green.',
        timestamp: '08:15 PM',
        status: 'read',
      },
    ],
  },
  {
    id: 'gym-crew',
    contactName: 'Indiranagar Fitness & Running',
    avatarSeed: 'fitness',
    roleOrBio: '14 members · 6 online',
    lastMessage: 'Karthik: 6K morning run at Cubbon Park tomorrow 6:00 AM sharp 🏃‍♂️',
    lastTimestamp: '06:22 PM',
    unreadCount: 5,
    isSteganoTarget: false,
    category: 'groups',
    decoyMessages: [
      {
        id: 'decoy-g-1',
        sender: 'contact',
        text: 'Karthik: 6K morning run at Cubbon Park tomorrow 6:00 AM sharp 🏃‍♂️',
        timestamp: '06:22 PM',
        status: 'delivered',
      },
      {
        id: 'decoy-g-2',
        sender: 'contact',
        text: 'Priya: I will be there! Bringing hydration packs.',
        timestamp: '06:30 PM',
        status: 'delivered',
      },
    ],
  },
  {
    id: 'elena-family',
    contactName: 'Elena Rostova',
    avatarSeed: 'elena',
    roleOrBio: 'Family · Available',
    lastMessage: 'Don’t forget grandma’s recipe notes on the counter.',
    lastTimestamp: 'Yesterday',
    unreadCount: 0,
    isSteganoTarget: false,
    category: 'personal',
    decoyMessages: [
      {
        id: 'decoy-e-1',
        sender: 'contact',
        text: 'Are you coming over for Sunday brunch?',
        timestamp: 'Yesterday 02:10 PM',
        status: 'read',
      },
      {
        id: 'decoy-e-2',
        sender: 'user',
        text: 'Yes! Baking sourdough early morning.',
        timestamp: 'Yesterday 02:25 PM',
        status: 'read',
      },
      {
        id: 'decoy-e-3',
        sender: 'contact',
        text: 'Don’t forget grandma’s recipe notes on the counter.',
        timestamp: 'Yesterday 04:40 PM',
        status: 'read',
      },
    ],
  },
  {
    id: 'product-ops',
    contactName: 'Core Platform Ops',
    avatarSeed: 'ops',
    roleOrBio: 'Automated Bot & Alerts',
    lastMessage: 'Alert resolved: AP-South latency back to normal (18ms).',
    lastTimestamp: 'Oct 09',
    unreadCount: 0,
    isSteganoTarget: false,
    category: 'work',
    decoyMessages: [
      {
        id: 'decoy-p-1',
        sender: 'contact',
        text: 'Alert resolved: AP-South latency back to normal (18ms).',
        timestamp: 'Oct 09',
        status: 'read',
      },
    ],
  },
];

export const INITIAL_SECRET_MESSAGES: SecretMessage[] = [
  {
    id: 'sec-msg-1',
    chatId: 'rahul-main',
    sender: 'user',
    coverText: 'Yo, did you catch the match highlights earlier? That final over was completely wild.',
    truePayload: 'Asset arrival confirmed at Sector 7. Locker code is 9144. Do not access until 22:00.',
    timestamp: '10:30 PM',
    status: 'read',
    urgencyLevel: 'high',
  },
  {
    id: 'sec-msg-2',
    chatId: 'rahul-main',
    sender: 'contact',
    coverText: 'Are we still on for badminton this Saturday morning near the stadium?',
    truePayload: 'Counter-surveillance team dispatched. Primary relay point is clean and operational.',
    timestamp: '10:41 PM',
    status: 'read',
    urgencyLevel: 'medium',
  },
  {
    id: 'sec-msg-3',
    chatId: 'rahul-main',
    sender: 'contact',
    coverText: 'Also let me know if you want me to bring the spare Yonex racket.',
    truePayload: 'Extraction window moved up by 45 minutes. Have your secondary key ready.',
    timestamp: '10:42 PM',
    status: 'delivered',
    urgencyLevel: 'high',
  },
];

// ==========================================
// STANDARD PIN VIEW INITIAL DATA
// (Traditional messaging display panel containing regular chats and school group text streams)
// ==========================================
export const INITIAL_STANDARD_THREADS: StandardChatThread[] = [
  {
    id: 'std-cs204',
    title: 'CS 204: Algorithms & Data Structures Study Group',
    category: 'school-group',
    participantsCount: 8,
    lastMessage: 'Liam: Does anyone have the test cases for problem 4 on Dijkstra?',
    lastTimestamp: '11:15 AM',
    unreadCount: 3,
    messages: [
      {
        id: 'm-1',
        sender: 'devin',
        senderName: 'Prof. Miller (TA)',
        text: 'Reminder: Problem Set 3 is due tomorrow night at 11:59 PM on Canvas. Office hours end at 4 PM.',
        timestamp: '09:30 AM',
        isUser: false,
      },
      {
        id: 'm-2',
        sender: 'sarah',
        senderName: 'Sarah K.',
        text: 'I pushed our priority queue implementation to the GitHub repo if anyone wants to cross-check runtime.',
        timestamp: '10:42 AM',
        isUser: false,
      },
      {
        id: 'm-3',
        sender: 'user',
        senderName: 'You',
        text: 'Just pulled it, passes all 12 edge cases with O(E log V). Looks clean.',
        timestamp: '11:02 AM',
        isUser: true,
      },
      {
        id: 'm-4',
        sender: 'liam',
        senderName: 'Liam Chen',
        text: 'Does anyone have the test cases for problem 4 on Dijkstra?',
        timestamp: '11:15 AM',
        isUser: false,
      },
    ],
  },
  {
    id: 'std-biolab',
    title: 'Bio-Chem Lab Section B (Group 4)',
    category: 'school-group',
    participantsCount: 4,
    lastMessage: 'Chloe: I will print out the spectrometry curves in the library.',
    lastTimestamp: 'Yesterday',
    unreadCount: 0,
    messages: [
      {
        id: 'm-b1',
        sender: 'marcus',
        senderName: 'Marcus T.',
        text: 'Did everyone finish entering their titration values in table 2.1?',
        timestamp: 'Yesterday 03:20 PM',
        isUser: false,
      },
      {
        id: 'm-b2',
        sender: 'user',
        senderName: 'You',
        text: 'Added my pH trial runs. Mean value is 7.38 with 0.04 variance.',
        timestamp: 'Yesterday 03:45 PM',
        isUser: true,
      },
      {
        id: 'm-b3',
        sender: 'chloe',
        senderName: 'Chloe Vance',
        text: 'I will print out the spectrometry curves in the library before class.',
        timestamp: 'Yesterday 04:10 PM',
        isUser: false,
      },
    ],
  },
  {
    id: 'std-highschool',
    title: 'High School Alumni & Campus Meetup',
    category: 'school-group',
    participantsCount: 16,
    lastMessage: 'Priya: Lunch at the student union cafe around 12:30?',
    lastTimestamp: 'Yesterday',
    unreadCount: 1,
    messages: [
      {
        id: 'm-h1',
        sender: 'arjun',
        senderName: 'Arjun',
        text: 'Who is going to the campus homecoming game on Saturday?',
        timestamp: 'Yesterday 01:15 PM',
        isUser: false,
      },
      {
        id: 'm-h2',
        sender: 'priya',
        senderName: 'Priya M.',
        text: 'Lunch at the student union cafe around 12:30? Grabbing ramen noodles.',
        timestamp: 'Yesterday 01:40 PM',
        isUser: false,
      },
    ],
  },
  {
    id: 'std-roommate',
    title: 'Alex (Campus Roommate)',
    category: 'friends',
    lastMessage: 'Alex: Did you grab milk from Trader Joe’s or should I?',
    lastTimestamp: '08:45 AM',
    unreadCount: 0,
    messages: [
      {
        id: 'm-r1',
        sender: 'alex',
        senderName: 'Alex',
        text: 'Left my keys on the kitchen counter, please lock the top deadbolt if you head out.',
        timestamp: '08:10 AM',
        isUser: false,
      },
      {
        id: 'm-r2',
        sender: 'user',
        senderName: 'You',
        text: 'Locked and took the laundry downstairs.',
        timestamp: '08:22 AM',
        isUser: true,
      },
      {
        id: 'm-r3',
        sender: 'alex',
        senderName: 'Alex',
        text: 'Did you grab milk from Trader Joe’s or should I?',
        timestamp: '08:45 AM',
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
