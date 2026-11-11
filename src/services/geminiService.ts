import { PersonaConfig } from '../types';

// Configure Vercel Serverless Environment Variable Fetching:
// Initialize the model pipeline access token dynamically from the hosting environment.
const geminiApiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY || process.env.GEMINI_API_KEY;

if (!geminiApiKey || geminiApiKey === 'MY_GEMINI_API_KEY') {
  console.log('[Steganography Engine] Dynamic environment variable NEXT_PUBLIC_GEMINI_API_KEY is empty or undefined during compilation. Initializing model pipeline in resilient serverless fallback mode.');
} else {
  console.log('[Steganography Engine] Dynamic environment variable NEXT_PUBLIC_GEMINI_API_KEY successfully extracted from hosting environment.');
}

export interface GenerateCoverResult {
  coverText: string;
  engine: string;
  latencyMs: number;
}

export interface ConfigStatus {
  geminiConfigured: boolean;
  model: string;
  protocol: string;
}

export async function fetchConfigStatus(): Promise<ConfigStatus> {
  try {
    const res = await fetch('/api/config-status');
    if (!res.ok) throw new Error('Failed to fetch status');
    const data = await res.json();
    return {
      geminiConfigured: Boolean(data.geminiConfigured),
      model: data.model || 'gemini-3.8-flash',
      protocol: data.protocol || 'Mchat Steganographic Protocol',
    };
  } catch {
    return {
      geminiConfigured: false,
      model: 'gemini-3.8-flash',
      protocol: 'Mchat Steganographic Protocol (Local Fallback)',
    };
  }
}

export async function generateSteganoCover(
  secretPayload: string,
  persona: PersonaConfig,
  recentCovers?: string[]
): Promise<GenerateCoverResult> {
  const startTime = performance.now();
  const coversHistory = Array.isArray(recentCovers) 
    ? recentCovers.filter(c => typeof c === 'string' && c.trim()).slice(-5) 
    : [];

  try {
    const response = await fetch('/api/gemini/generate-cover', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        secretPayload,
        persona,
        recentCovers: coversHistory,
      }),
    });

    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status}`);
    }

    const data = await response.json();
    const latencyMs = Math.round(performance.now() - startTime);

    return {
      coverText: data.coverText,
      engine: data.engine || 'gemini-3.8-flash',
      latencyMs,
    };
  } catch (error) {
    console.warn('API cover generation failed, using local in-character generator:', error);
    const latencyMs = Math.round(performance.now() - startTime);
    
    // High-quality deterministic in-character fallback generator with anti-repetition filter
    const urgentWords = ['urgent', 'emergency', 'now', 'asap', 'alert', 'immediately', 'critical', 'danger', '22:00', 'code'];
    const isUrgent = urgentWords.some(w => secretPayload.toLowerCase().includes(w));
    
    const fallbackOptions = isUrgent
      ? [
          `Hey man, heads up—the booking window closes in 20 minutes! Can you confirm if you're coming so I can grab the passes?`,
          `Quick update: they rescheduled our team sync to 3 PM instead of tomorrow. Let me know if that works for you.`,
          `Call me back once you're free, need to finalize the table reservation before the weekend slots get taken up.`,
          `Traffic is completely blocked near the Indiranagar junction. Better take the metro right now if you're on the way.`,
          `Hey, did you check the shared drive link? Need your sign-off before the vendor call at noon.`,
          `Phone was on silent earlier, just seeing this now. Give me a ring if you're still nearby.`,
        ]
      : [
          `Hey, did you catch the match highlights earlier? That final over was completely wild.`,
          `Yo, quick check—are we still on for badminton this Saturday morning or Sunday?`,
          `Just finished that documentation. Grabbing some chai down the road if you're around.`,
          `Have you tried that new food spot near the metro station? Everyone's raving about it.`,
          `Let me know when you get a second, had a quick question about the shared spreadsheet.`,
          `Bro, the traffic near 100ft road is insane today. Take the inner ring road if you're heading out.`,
          `Checked out the playlist you sent yesterday, really solid background tracks for working.`,
          `Are we still meeting up with the rest of the gang around 6, or pushing it back an hour?`,
          `Got that package delivered earlier, looks like everything arrived in one piece.`,
          `Quick reminder to send across the receipt so I can split the bill on UPI.`,
        ];

    const nonRepeated = fallbackOptions.filter(opt => !coversHistory.some(ch => ch.toLowerCase().includes(opt.toLowerCase().slice(0, 15))));
    const candidateList = nonRepeated.length > 0 ? nonRepeated : fallbackOptions;

    const idx = Math.abs(secretPayload.length * 7 + secretPayload.charCodeAt(0) + coversHistory.length * 13) % candidateList.length;
    return {
      coverText: candidateList[idx],
      engine: 'client-heuristic-engine',
      latencyMs,
    };
  }
}

export async function generateDecoyLogFromPrompt(prompt: string): Promise<{
  contactName: string;
  roleOrContext: string;
  avatarSeed: string;
  messages: Array<{
    id: string;
    sender: 'contact' | 'user';
    senderName: string;
    text: string;
    timestamp: string;
  }>;
}> {
  try {
    const response = await fetch('/api/gemini/generate-decoy-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });

    if (response.ok) {
      const result = await response.json();
      if (result.data) {
        return {
          contactName: result.data.contactName,
          roleOrContext: result.data.roleOrContext,
          avatarSeed: result.data.avatarSeed || 'contact',
          messages: (result.data.messages || []).map((m: any, idx: number) => ({
            id: `gen-${Date.now()}-${idx}`,
            sender: m.sender || (idx % 2 === 0 ? 'contact' : 'user'),
            senderName: m.senderName || 'Contact',
            text: m.text,
            timestamp: m.timeOffset || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          })),
        };
      }
    }
  } catch (e) {
    console.warn('API decoy log fetch failed, using local builder:', e);
  }

  // Fallback builder
  const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return {
    contactName: 'Samira Patel',
    roleOrContext: 'Study & Course Project',
    avatarSeed: 'samira',
    messages: [
      {
        id: `fb-${Date.now()}-1`,
        sender: 'contact',
        senderName: 'Samira',
        text: `Hey, about ${prompt}: are you free to chat for a few minutes?`,
        timestamp: now,
      },
      {
        id: `fb-${Date.now()}-2`,
        sender: 'user',
        senderName: 'You',
        text: `Yeah definitely, just reviewing the details now. Everything looks clear!`,
        timestamp: now,
      },
    ],
  };
}

export async function processAudioStegano(
  audioBase64: string,
  mimeType: string,
  persona: PersonaConfig
): Promise<{
  transcription: string;
  coverText: string;
  engine: string;
}> {
  try {
    const response = await fetch('/api/gemini/process-audio-stegano', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64, mimeType, persona }),
    });

    if (response.ok) {
      const data = await response.json();
      return {
        transcription: data.transcription || 'Voice note recorded',
        coverText: data.coverText || 'Hey, did you catch up on the class notes from yesterday?',
        engine: data.engine || 'gemini-3.8-flash',
      };
    }
  } catch (error) {
    console.warn('Audio steganography API error:', error);
  }

  // Graceful client fallback
  return {
    transcription: 'Voice message audio buffer [encrypted payload]',
    coverText: `Hey, did you check out those class notes? Need to review them before tomorrow's lecture.`,
    engine: 'client-audio-fallback',
  };
}


