export interface CoverHistoryTurn {
  role: 'me' | 'them';
  text: string;
}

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

export async function generateMchatCoverMessage(
  secretPayload: string,
  recentHistoryOrCovers: CoverHistoryTurn[] | string[],
  userApiKey?: string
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
      });
      recentTexts.push(clean);
    }
  }

  const trimmedHistory = recentHistory.slice(-12);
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
    }, 25000);
  });

  const apiCallPromise = (async (): Promise<string> => {
    const response = await fetch('/api/gemini/generate-cover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        secretPayload,
        recentHistory: trimmedHistory,
        recentCovers: recentTexts.slice(-12),
        userApiKey: userApiKey?.trim() || undefined,
      }),
    });

    const rawText = await response.text();
    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      throw new Error(`Cover generation failed (HTTP ${response.status}).`);
    }

    if (!response.ok) {
      throw new Error(json?.error || `Cover generation failed (HTTP ${response.status}).`);
    }

    const generated =
      typeof json?.coverText === 'string' ? json.coverText.trim() : '';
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
