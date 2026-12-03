import { geminiApiKey } from '../supabaseClient.js';

export const FALLBACK_COVER_MESSAGE = "Got it, let's catch up on that later today.";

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

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 4000);

  try {
    if (geminiApiKey && String(geminiApiKey).trim().length > 0) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        String(geminiApiKey).trim()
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

      if (response.ok) {
        const json = await response.json();
        const generated = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (generated) {
          return generated.replace(/^["']|["']$/g, '').trim() || FALLBACK_COVER_MESSAGE;
        }
      }
    }

    // Secondary server-side endpoint backup within the same 4-second timeout budget
    const serverRes = await fetch('/api/gemini/generate-cover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        secretPayload,
        recentCovers: last5,
      }),
    });

    if (serverRes.ok) {
      const serverJson = await serverRes.json();
      if (serverJson?.coverText && typeof serverJson.coverText === 'string') {
        return serverJson.coverText.trim() || FALLBACK_COVER_MESSAGE;
      }
    }

    return FALLBACK_COVER_MESSAGE;
  } catch {
    return FALLBACK_COVER_MESSAGE;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
