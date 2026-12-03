import { geminiApiKey } from '../supabaseClient.js';

export const FALLBACK_COVER_MESSAGE =
  "Hey, just checking in—let me know when you're free!";

export async function generateMchatCoverMessage(
  secretPayload: string,
  recentCovers: string[]
): Promise<string> {
  const last5 = recentCovers
    .filter((c) => typeof c === 'string' && c.trim().length > 0)
    .slice(-5);

  const historyContext =
    last5.length > 0
      ? `Last 5 cover messages in this chat (continue naturally from these without repeating or shifting topics abruptly):\n${last5
          .map((msg, idx) => `${idx + 1}. "${msg}"`)
          .join('\n')}`
      : 'No prior messages in this chat yet. Start a casual, completely ordinary daily conversation.';

  const prompt = `You are a cover-text writer for a private messaging app.
Rewrite the hidden note's conversational weight and urgency into ONE completely ordinary, realistic everyday text message (about coffee, schedules, errands, traffic, work, or food) that continues the conversation below naturally.
STRICT RULES:
- NEVER mention, hint at, or echo any words, codes, numbers, names, or topics from the hidden note.
- Do not repeat any previous sentence structure.
- Output ONLY the single plain cover sentence with no quotes or extra commentary.

${historyContext}

Hidden note length: ${secretPayload.length} characters.
Hidden note: "${secretPayload}"

Cover sentence:`;

  const apiKey = geminiApiKey ? String(geminiApiKey).trim() : '';
  if (!apiKey) {
    return FALLBACK_COVER_MESSAGE;
  }

  const controller = new AbortController();
  let timeoutId: number | undefined;

  const timeoutPromise = new Promise<string>((resolve) => {
    timeoutId = window.setTimeout(() => {
      try {
        controller.abort();
      } catch {
        // Ignore abort error
      }
      resolve(FALLBACK_COVER_MESSAGE);
    }, 4000);
  });

  const apiCallPromise = (async (): Promise<string> => {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        }),
      });

      if (!response.ok) {
        return FALLBACK_COVER_MESSAGE;
      }

      const json = await response.json();
      const generated = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!generated) {
        return FALLBACK_COVER_MESSAGE;
      }

      return generated.replace(/^["']|["']$/g, '').trim() || FALLBACK_COVER_MESSAGE;
    } catch {
      return FALLBACK_COVER_MESSAGE;
    }
  })();

  try {
    return await Promise.race([apiCallPromise, timeoutPromise]);
  } catch {
    return FALLBACK_COVER_MESSAGE;
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  }
}
