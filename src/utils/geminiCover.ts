import { CoverHistoryTurn, requestCoverMessage } from './geminiClientFallback';

export type { CoverHistoryTurn };

const VARIED_FALLBACK_LINES = [
  'Yeah sounds good, let me finish up here first.',
  'Wait did you end up grabbing food yet?',
  'Almost done with my part, give me like 10 mins.',
  'Honestly today flew by, I still have two things left.',
  'Cool, send me the details whenever you get a sec.',
  'Haha fair enough, we can figure it out later.',
  'Just got back, traffic was way slower than usual.',
  'Works for me, just let me know before you head out.',
];

function pickNonRepeatingFallback(recentTexts: string[]): string {
  const lowerRecent = new Set(recentTexts.map((t) => t.trim().toLowerCase()));
  const candidates = VARIED_FALLBACK_LINES.filter(
    (line) => !lowerRecent.has(line.trim().toLowerCase())
  );
  const pool = candidates.length > 0 ? candidates : VARIED_FALLBACK_LINES;
  return pool[Math.floor(Math.random() * pool.length)];
}

function inferRegionFromTimeZone(tz: string): string {
  const map: Record<string, string> = {
    'Asia/Kolkata': 'India',
    'Asia/Calcutta': 'India',
    'America/New_York': 'New York, US',
    'America/Chicago': 'Chicago / US Central',
    'America/Denver': 'Denver / US Mountain',
    'America/Los_Angeles': 'California, US',
    'America/Toronto': 'Toronto, Canada',
    'Europe/London': 'London, UK',
    'Europe/Paris': 'Paris, France',
    'Europe/Berlin': 'Berlin, Germany',
    'Asia/Tokyo': 'Tokyo, Japan',
    'Asia/Seoul': 'Seoul, South Korea',
    'Asia/Singapore': 'Singapore',
    'Asia/Dubai': 'Dubai, UAE',
    'Australia/Sydney': 'Sydney, Australia',
  };
  if (map[tz]) return map[tz];
  const parts = tz.split('/');
  if (parts.length >= 2) {
    return parts.slice(1).join(', ').replace(/_/g, ' ');
  }
  return 'local area';
}

export function getSuggestedBrowserRegion(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (!tz || tz === 'UTC' || tz === 'Etc/UTC') return '';
    return inferRegionFromTimeZone(tz);
  } catch {
    return '';
  }
}

export async function generateMchatCoverMessage(
  secretPayload: string,
  recentHistoryOrCovers: CoverHistoryTurn[] | string[],
  userApiKey?: string,
  options?: {
    maskingPersona?: string;
    senderLabel?: string;
    partnerLabel?: string;
    toneStyle?: 'casual' | 'professional';
    ageProfile?: string;
    regionHint?: string;
    isGroup?: boolean;
    groupMemberNames?: string[];
  }
): Promise<string> {
  const recentHistory: CoverHistoryTurn[] = [];
  const recentTexts: string[] = [];

  for (const item of recentHistoryOrCovers) {
    if (typeof item === 'string') {
      const clean = item.trim();
      if (clean) {
        recentHistory.push({ role: 'them', text: clean });
        recentTexts.push(clean);
      }
    } else if (item && typeof item.text === 'string' && item.text.trim()) {
      const clean = item.text.trim();
      recentHistory.push({
        role: item.role === 'me' ? 'me' : 'them',
        text: clean,
        senderName: item.senderName,
      });
      recentTexts.push(clean);
    }
  }

  const now = new Date();
  const timeZone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  })();
  const localDayOfWeek = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const localTimeFormatted = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const tomorrowDayOfWeek = new Date(now.getTime() + 86400000).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const resolvedRegion =
    options?.regionHint?.trim() || inferRegionFromTimeZone(timeZone);

  const trimmedHistory = recentHistory.slice(-24);
  const controller = new AbortController();
  let timeoutId: number | undefined;

  const timeoutPromise = new Promise<string>((resolve) => {
    timeoutId = window.setTimeout(() => {
      try {
        controller.abort();
      } catch {
        // Ignore abort error
      }
      resolve(pickNonRepeatingFallback(recentTexts));
    }, 30000);
  });

  const apiCallPromise = (async (): Promise<string> => {
    const generated = await requestCoverMessage({
      secretPayload,
      recentHistory: trimmedHistory,
      recentCovers: recentTexts.slice(-24),
      userApiKey,
      maskingPersona: options?.maskingPersona,
      senderLabel: options?.senderLabel,
      partnerLabel: options?.partnerLabel,
      toneStyle: options?.toneStyle,
      ageProfile: options?.ageProfile,
      regionHint: resolvedRegion,
      localDateTimeIso: now.toISOString(),
      localDayOfWeek,
      localTimeFormatted,
      tomorrowDayOfWeek,
      timeZone,
      isGroup: options?.isGroup,
      groupMemberNames: options?.groupMemberNames,
      signal: controller.signal,
    });

    if (!generated) {
      return pickNonRepeatingFallback(recentTexts);
    }

    return (
      generated.replace(/^["']|["']$/g, '').trim() ||
      pickNonRepeatingFallback(recentTexts)
    );
  })();

  try {
    return await Promise.race([apiCallPromise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  }
}
