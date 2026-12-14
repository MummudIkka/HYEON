import {
  CoverHistoryTurn,
  requestCoverMessage,
  warmLocalBrief,
} from './geminiClientFallback';

export type { CoverHistoryTurn };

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

export function prewarmMchatLocalContext(
  regionHint?: string,
  userApiKey?: string
): void {
  const cleanKey = userApiKey?.trim() || '';
  if (!cleanKey || cleanKey.length < 8) return;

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
  const tomorrowDayOfWeek = new Date(now.getTime() + 86400000).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const resolvedRegion = regionHint?.trim() || inferRegionFromTimeZone(timeZone);

  void warmLocalBrief({
    userApiKey: cleanKey,
    regionHint: resolvedRegion,
    localDayOfWeek,
    tomorrowDayOfWeek,
    maxWaitMs: 0,
  });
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
        timestamp: item.timestamp,
        createdAtIso: item.createdAtIso,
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

  const timeoutPromise = new Promise<string>((_resolve, reject) => {
    timeoutId = window.setTimeout(() => {
      try {
        controller.abort();
      } catch {
        // Ignore abort error
      }
      reject(new Error('Masking timed out. Please tap Send again.'));
    }, 18000);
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

    const cleaned = generated ? generated.replace(/^["']|["']$/g, '').trim() : '';
    if (!cleaned) {
      throw new Error('Gemini returned an empty masked message. Please tap Send again.');
    }

    return cleaned;
  })();

  try {
    return await Promise.race([apiCallPromise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  }
}
