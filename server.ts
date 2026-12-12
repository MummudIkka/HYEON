import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import type { GoogleGenAI, ThinkingLevel } from '@google/genai';

type GenAiModule = typeof import('@google/genai');
let genAiModulePromise: Promise<GenAiModule> | null = null;

function loadGenAiModule(): Promise<GenAiModule> {
  if (!genAiModulePromise) {
    genAiModulePromise = import('@google/genai');
  }
  return genAiModulePromise;
}

dotenv.config();

const app = express();

function readCliArg(flag: string): string | undefined {
  const eqPrefix = `${flag}=`;
  for (let i = 0; i < process.argv.length; i += 1) {
    const arg = process.argv[i];
    if (arg === flag && i + 1 < process.argv.length) {
      return process.argv[i + 1];
    }
    if (arg.startsWith(eqPrefix)) {
      return arg.slice(eqPrefix.length);
    }
  }
  return undefined;
}

const cliPortRaw = readCliArg('--port');
const cliPort = cliPortRaw ? parseInt(cliPortRaw, 10) : NaN;
const HOST = readCliArg('--host') || '0.0.0.0';
const PORT = Number.isFinite(cliPort)
  ? cliPort
  : process.env.NODE_ENV === 'production' && process.env.PORT
  ? parseInt(process.env.PORT, 10)
  : 3000;

app.use(express.json());

async function getGeminiClient(userApiKey?: unknown): Promise<GoogleGenAI | null> {
  const customKey = typeof userApiKey === 'string' ? userApiKey.trim() : '';
  if (!customKey || customKey === 'MY_GEMINI_API_KEY' || customKey.length < 8) {
    return null;
  }

  const { GoogleGenAI: GoogleGenAIClass } = await loadGenAiModule();
  return new GoogleGenAIClass({
    apiKey: customKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, status: 'healthy' });
});

app.get('/api/config-status', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    geminiConfigured: false,
    keyMode: 'user_provided',
    model: 'gemini-4-hydrogen',
    protocol: 'Mchat Steganographic Protocol',
    serverTime: new Date().toISOString(),
  });
});

function extractGeminiErrorMessage(err: any, fallback: string): string {
  const raw = typeof err?.message === 'string' ? err.message.trim() : '';
  if (!raw) return fallback;
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const nestedMsg = parsed?.error?.message || parsed?.message;
      if (typeof nestedMsg === 'string' && nestedMsg.trim()) {
        return nestedMsg.trim();
      }
    }
  } catch {
    // Ignore nested JSON parse error
  }
  return raw;
}

function getClientSafeErrorStatus(err: any): number {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    msg.includes('api key') ||
    msg.includes('api_key') ||
    msg.includes('permission')
  ) {
    return 400;
  }
  if (status === 429 || msg.includes('quota') || msg.includes('rate limit')) {
    return 429;
  }
  return 500;
}

function stripJsonCodeFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

async function generateWithModelFallback(
  client: GoogleGenAI,
  contents: string,
  baseConfig: Record<string, any>
): Promise<{ text: string; modelUsed: string }> {
  const { ThinkingLevel: ThinkingLevelEnum } = await loadGenAiModule();
  const candidates: Array<{ model: string; thinkingLevel?: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevelEnum.LOW },
    { model: 'gemini-2.5-flash' },
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevelEnum.MINIMAL },
  ];

  let lastError: any = null;

  for (const candidate of candidates) {
    try {
      const config = { ...baseConfig };
      if (candidate.thinkingLevel !== undefined) {
        config.thinkingConfig = { thinkingLevel: candidate.thinkingLevel };
      }

      const response = await client.models.generateContent({
        model: candidate.model,
        contents,
        config,
      });

      return {
        text: response.text?.trim() || '',
        modelUsed: candidate.model,
      };
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '').toLowerCase();
      const status = Number(err?.status || err?.code || 0);

      // Immediately fail on invalid API key / permission / quota errors
      if (
        status === 401 ||
        status === 403 ||
        status === 429 ||
        msg.includes('api key not valid') ||
        msg.includes('api_key_invalid') ||
        msg.includes('permission_denied')
      ) {
        throw err;
      }

      // Only fall back when the model name or thinkingConfig isn't supported for this key/endpoint
      const isModelOrParamFallback =
        status === 404 ||
        status === 400 ||
        msg.includes('not found') ||
        msg.includes('not supported') ||
        msg.includes('thinking') ||
        msg.includes('invalid argument');

      if (!isModelOrParamFallback) {
        throw err;
      }
    }
  }

  throw lastError || new Error('Gemini API request failed.');
}

app.post('/api/gemini/generate-cover', async (req: Request, res: Response) => {
  try {
    const { secretPayload, recentHistory, recentCovers, userApiKey } = req.body || {};

    if (!secretPayload || typeof secretPayload !== 'string') {
      res.status(400).json({ error: 'secretPayload is required' });
      return;
    }

    const client = await getGeminiClient(userApiKey);
    if (!client) {
      res.status(400).json({
        error:
          'No personal Gemini API key is active for this account. Please enter your Gemini API key when creating an account.',
      });
      return;
    }

    // Build chronological speaker-attributed transcript (up to last 12 turns)
    const historyTurns: Array<{ role: 'ME' | 'THEM'; text: string }> = [];
    if (Array.isArray(recentHistory) && recentHistory.length > 0) {
      for (const item of recentHistory.slice(-12)) {
        if (item && typeof item.text === 'string' && item.text.trim()) {
          historyTurns.push({
            role: item.role === 'me' ? 'ME' : 'THEM',
            text: item.text.trim(),
          });
        }
      }
    } else if (Array.isArray(recentCovers)) {
      for (const line of recentCovers.slice(-12)) {
        if (typeof line === 'string' && line.trim()) {
          historyTurns.push({ role: 'THEM', text: line.trim() });
        }
      }
    }

    const secretLower = secretPayload.toLowerCase();
    const isUrgent = /\b(urgent|asap|now|emergency|hurry|quick|immediately|help|wait)\b/.test(
      secretLower
    );
    const lengthBucket =
      secretPayload.trim().length > 90
        ? 'medium-long (14-26 words)'
        : secretPayload.trim().length > 35
        ? 'medium (8-16 words)'
        : 'short (4-11 words)';

    const lastTurn = historyTurns[historyTurns.length - 1];
    const recentTextsList = historyTurns.map((t) => `[${t.role}]: ${t.text}`).join('\n');

    const starterTopics = [
      'picking up dinner or lunch plans',
      'a class assignment, slide deck, or meeting update',
      'weekend hangout timing or movie/coffee plans',
      'traffic, commute, or running an errand',
      'a game, show, or music recommendation',
      'groceries or splitting a bill',
    ];
    const topicHint =
      starterTopics[
        Math.abs(secretPayload.length * 13 + Date.now()) % starterTopics.length
      ];

    const systemPrompt = `You write completely realistic, natural everyday text messages between two real friends or coworkers.
Your job is to output the NEXT single text message sent by [ME] in an ongoing real chat.

STRICT RULES:
1. CONTINUITY & CORRELATION:
   - Read the conversation transcript carefully from top to bottom.
   - Directly connect to and progress the exact topic of the latest message(s).
   - If [THEM] asked a question or brought something up last, [ME] MUST respond directly to it naturally (answering, agreeing, reacting, or asking a logical follow-up).
   - If [ME] spoke last (sending two texts in a row), write a natural second follow-up text from [ME] that builds on what [ME] just said—never reply to yourself as if someone else said it.
   - If the conversation just started (empty transcript), start a casual, natural everyday thread about ${topicHint}.
2. ZERO REPETITION:
   - NEVER repeat phrases, greetings, openers, or sentence structures from any prior message in the transcript.
   - NEVER use generic robotic lines like "just checking in", "let me know when you're free", or "hope you're doing well".
3. TOTAL SECRECY:
   - You are given a hidden note's conversational weight ONLY (${lengthBucket}, ${isUrgent ? 'slightly time-sensitive tone' : 'relaxed everyday tone'}).
   - COMPLETELY IGNORE the actual words, names, numbers, or literal meaning of the hidden note. Never leak or hint at any word from it.
4. FORMAT:
   - Output ONLY the plain text message string (no "[ME]:", no quotes, no options, no bullet points, no markdown).`;

    const promptContent =
      historyTurns.length > 0
        ? `CONVERSATION TRANSCRIPT SO FAR:\n${recentTextsList}\n\nLatest speaker: [${lastTurn.role}].\nHidden note conversational profile: ${lengthBucket}, tone=${isUrgent ? 'time-sensitive' : 'casual'}.\nHidden note (IGNORE literal meaning, match ONLY tone/length): "${secretPayload}"\n\nWrite ONLY the single next realistic text message from [ME]:`
        : `No prior messages in this chat yet.\nHidden note conversational profile: ${lengthBucket}, tone=${isUrgent ? 'time-sensitive' : 'casual'}.\nHidden note (IGNORE literal meaning, match ONLY tone/length): "${secretPayload}"\n\nWrite ONLY one natural opening text message from [ME] about ${topicHint}:`;

    const { text, modelUsed } = await generateWithModelFallback(client, promptContent, {
      systemInstruction: systemPrompt,
    });

    const firstLine =
      text
        .split('\n')
        .map((line) => line.trim())
        .find(Boolean) || '';
    const coverText = firstLine
      .replace(/^\[?(ME|THEM|YOU)\]?:\s*/i, '')
      .replace(/^["'`]+|["'`]+$/g, '')
      .trim();

    if (!coverText) {
      res.status(500).json({ error: 'Gemini returned an empty cover response.' });
      return;
    }

    res.json({
      success: true,
      coverText,
      engine: modelUsed,
    });
  } catch (error: any) {
    console.error('Error generating cover text:', error);
    res
      .status(getClientSafeErrorStatus(error))
      .json({ error: extractGeminiErrorMessage(error, 'Failed to generate cover text') });
  }
});

app.post('/api/gemini/generate-camouflage', async (req: Request, res: Response) => {
  try {
    const { prompt, userApiKey } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'A camouflage protocol description prompt is required.' });
      return;
    }

    const client = await getGeminiClient(userApiKey);
    if (!client) {
      res.status(400).json({
        error:
          'No personal Gemini API key is active for this account. Please enter your Gemini API key when creating an account.',
      });
      return;
    }

    const systemInstruction = `You are an expert game and UI engineer. Build a complete, single-file, self-contained HTML5 + CSS + Vanilla JS interactive web app matching the user's description (e.g., a fully playable HTML5 Canvas Pacman game with arrow-key/touch controls, ghosts, dots, and score, or a working calculator, or a weather dashboard, or anything custom).

CRITICAL SANDBOX & EXECUTION RULES:
1. Output ONLY raw valid HTML starting with <!DOCTYPE html> and ending with </html>. Zero markdown fences or commentary.
2. NEVER use localStorage, sessionStorage, document.cookie, alert(), confirm(), prompt(), or external CDN scripts/CSS/images—everything runs inside a sandboxed iframe and must store all state purely in in-memory JS variables.
3. Make the layout 100% responsive for both mobile portrait and desktop viewports (100vw x 100vh, no overflow).
4. SECRET UNLOCK TRIGGER (MANDATORY):
   - Implement the user's exact secret unlock trigger reliably for BOTH desktop mouse/keyboard AND mobile touch.
   - For canvas sprites (like Pacman), map pointer coordinates accurately using canvas.getBoundingClientRect() scaling, handle both dblclick and rapid tap timing (< 450ms between taps) with generous hit tolerance around the sprite.
   - For typed codes or button sequences (like 1337=), track the exact keystrokes/button taps cleanly.
   - For multi-tap DOM elements (like triple-tapping a temperature number), track tap timestamps within 700ms using pointerdown/click without needing native dblclick.
   - The moment the secret trigger succeeds, execute:
     window.parent.postMessage('UNLOCK_MCHAT', '*');`;

    const { text, modelUsed } = await generateWithModelFallback(client, prompt.trim(), {
      systemInstruction,
    });

    let html = text
      .replace(/^```(?:html)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const docMatch =
      html.match(/<!DOCTYPE html[\s\S]*<\/html>/i) ||
      html.match(/<html[\s\S]*<\/html>/i);
    if (docMatch) {
      html = docMatch[0].trim();
    }

    if (
      !html ||
      (!html.toLowerCase().includes('<!doctype html') &&
        !html.toLowerCase().includes('<html'))
    ) {
      res.status(500).json({ error: 'Gemini did not return valid HTML output.' });
      return;
    }

    if (!html.includes('UNLOCK_MCHAT')) {
      res.status(422).json({
        error:
          'Generated camouflage missed the UNLOCK_MCHAT trigger. Please try again or clarify the secret unlock gesture.',
      });
      return;
    }

    // Defensive sandbox shim so accidental localStorage/sessionStorage/alert calls inside sandboxed iframe never crash or block unlock
    const sandboxShim = `<script>(function(){window.alert=function(){};window.confirm=function(){return true};window.prompt=function(){return null};var m={};var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}}};try{window.localStorage.getItem('_')}catch(e){try{Object.defineProperty(window,'localStorage',{value:s})}catch(_){}}try{window.sessionStorage.getItem('_')}catch(e){try{Object.defineProperty(window,'sessionStorage',{value:s})}catch(_){}}})();</script>`;
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (tag) => `${tag}\n${sandboxShim}`);
    } else {
      html = `${sandboxShim}\n${html}`;
    }

    res.json({
      success: true,
      html,
      engine: modelUsed,
    });
  } catch (error: any) {
    console.error('Error generating camouflage protocol:', error);
    res.status(getClientSafeErrorStatus(error)).json({
      error: extractGeminiErrorMessage(error, 'Failed to generate camouflage protocol'),
    });
  }
});

app.post('/api/gemini/parse-reveal-rule', async (req: Request, res: Response) => {
  try {
    const { prompt, userApiKey } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'A reveal rule prompt is required.' });
      return;
    }

    const client = await getGeminiClient(userApiKey);
    if (!client) {
      res.status(400).json({
        error:
          'No personal Gemini API key is active for this account. Please enter your Gemini API key when creating an account.',
      });
      return;
    }

    const { Type } = await loadGenAiModule();

    const systemInstruction = `You convert a user's natural-language rule for how hidden messages in a chat app should be opened/revealed into a structured JSON configuration.

SUPPORTED TRIGGER TYPES:
1. "multi_click": User wants to click or tap the message bubble N times (e.g., "click the message 3 times" -> requiredCount: 3; "tap twice" -> requiredCount: 2; "click 5 times" -> requiredCount: 5).
2. "double_click": User specifically asks to double-click or double-tap the message -> requiredCount: 2.
3. "like_reaction": User wants to "like", "heart", "love", or "react" to a message to make the real message appear (e.g., "when I like the message the real message appears", "react with thumbs up"). Set likeIcon to "thumbsup" if thumbs up/upvote is mentioned, otherwise "heart". For like_reaction, set revealDurationMs to 0 so the real message stays visible as long as the message is liked (unless the user explicitly asks for a timeout like "for 5 seconds").
4. "long_press": User wants to hold / press-and-hold the message (e.g., "hold for 2 seconds" -> holdMs: 2000; default holdMs: 1200).
5. "timestamp_click": User wants to click or tap the message timestamp / time label N times (e.g., "double click the timestamp" -> requiredCount: 2).

DEFAULTS:
- If the user does not mention how long the message stays open:
  - Use revealDurationMs: 6000 for multi_click, double_click, long_press, and timestamp_click.
  - Use revealDurationMs: 0 (toggle / stays open while liked) for like_reaction.
- Clamp requiredCount between 1 and 10.
- Clamp holdMs between 400 and 5000.
- Write a concise, clear 4-to-10-word "summary" describing the rule.`;

    const { text } = await generateWithModelFallback(
      client,
      `User reveal rule prompt: "${prompt.trim()}"`,
      {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            triggerType: {
              type: Type.STRING,
              description:
                'One of: multi_click, double_click, like_reaction, long_press, timestamp_click',
            },
            requiredCount: {
              type: Type.INTEGER,
              description: 'Number of clicks/taps required (1 to 10)',
            },
            holdMs: {
              type: Type.INTEGER,
              description: 'Hold duration in milliseconds for long_press (400 to 5000)',
            },
            revealDurationMs: {
              type: Type.INTEGER,
              description:
                'How long secret stays open in ms (0 means stays open until toggled/unliked)',
            },
            likeIcon: {
              type: Type.STRING,
              description: 'One of: heart, thumbsup',
            },
            summary: {
              type: Type.STRING,
              description: 'Short UI hint describing how to reveal messages',
            },
          },
          required: [
            'triggerType',
            'requiredCount',
            'holdMs',
            'revealDurationMs',
            'likeIcon',
            'summary',
          ],
        },
      }
    );

    const parsed = JSON.parse(stripJsonCodeFence(text));

    const allowedTriggers = new Set([
      'multi_click',
      'double_click',
      'like_reaction',
      'long_press',
      'timestamp_click',
    ]);

    const triggerType = allowedTriggers.has(parsed?.triggerType)
      ? parsed.triggerType
      : 'multi_click';
    const requiredCount = Math.min(
      10,
      Math.max(1, Number.isFinite(Number(parsed?.requiredCount)) ? Math.round(Number(parsed.requiredCount)) : 1)
    );
    const holdMs = Math.min(
      5000,
      Math.max(400, Number.isFinite(Number(parsed?.holdMs)) ? Math.round(Number(parsed.holdMs)) : 1200)
    );
    const revealDurationMs = Math.max(
      0,
      Math.min(
        60000,
        Number.isFinite(Number(parsed?.revealDurationMs))
          ? Math.round(Number(parsed.revealDurationMs))
          : triggerType === 'like_reaction'
          ? 0
          : 6000
      )
    );
    const likeIcon = parsed?.likeIcon === 'thumbsup' ? 'thumbsup' : 'heart';
    const summary =
      typeof parsed?.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : 'Custom message reveal active';

    res.json({
      success: true,
      rule: {
        prompt: prompt.trim(),
        triggerType,
        requiredCount,
        holdMs,
        revealDurationMs,
        likeIcon,
        summary,
      },
    });
  } catch (error: any) {
    console.error('Error parsing reveal rule:', error);
    res
      .status(getClientSafeErrorStatus(error))
      .json({ error: extractGeminiErrorMessage(error, 'Failed to parse reveal rule') });
  }
});

app.post('/api/gemini/parse-controls-rule', async (req: Request, res: Response) => {
  try {
    const { prompt, userApiKey } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'A controls visibility prompt is required.' });
      return;
    }

    const client = await getGeminiClient(userApiKey);
    if (!client) {
      res.status(400).json({
        error:
          'No personal Gemini API key is active for this account. Please enter your Gemini API key when creating an account.',
      });
      return;
    }

    const { Type } = await loadGenAiModule();

    const systemInstruction = `You convert a user's natural-language instruction for hiding and revealing the "Reveal Rule" and "Security Camouflage" buttons into a structured JSON configuration.

SUPPORTED TRIGGER TYPES:
1. "always_visible": User explicitly wants the buttons always visible / not hidden (hiddenByDefault: false).
2. "brand_multi_click": User wants the buttons hidden until they click/tap the app title/logo ("Mchat" or "Drift") N times (e.g., "hide until I click Mchat 3 times" -> requiredCount: 3; "double click the logo" -> requiredCount: 2).
3. "brand_long_press": User wants the buttons hidden until they press and hold the app title/logo ("Mchat" or "Drift") for N ms (default holdMs: 1200).
4. "header_double_click": User wants the buttons hidden until they double-click the top header bar.
5. "keyboard_shortcut": User wants a keyboard shortcut like Ctrl+Shift+H or Cmd+Shift+K to toggle visibility (extract ONLY the single lowercase letter into shortcutKey, e.g., 'h' or 'k').
6. "secret_keyword": User wants to type a secret word/command (e.g., "/admin", "open vault", "1337") in the chat box to reveal the hidden buttons (extract exact secretPhrase, e.g., "/admin").

RULES:
- Set hiddenByDefault to false ONLY if triggerType is "always_visible". Otherwise set hiddenByDefault to true.
- Clamp requiredCount between 2 and 10 (default 3).
- Clamp holdMs between 400 and 5000 (default 1200).
- Provide a concise 4-to-12-word "summary" describing how the hidden buttons are accessed.`;

    const { text } = await generateWithModelFallback(
      client,
      `User controls hide/reveal prompt: "${prompt.trim()}"`,
      {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            hiddenByDefault: { type: Type.BOOLEAN },
            triggerType: {
              type: Type.STRING,
              description:
                'One of: always_visible, brand_multi_click, brand_long_press, header_double_click, keyboard_shortcut, secret_keyword',
            },
            requiredCount: { type: Type.INTEGER },
            holdMs: { type: Type.INTEGER },
            shortcutKey: { type: Type.STRING },
            secretPhrase: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: [
            'hiddenByDefault',
            'triggerType',
            'requiredCount',
            'holdMs',
            'shortcutKey',
            'secretPhrase',
            'summary',
          ],
        },
      }
    );

    const parsed = JSON.parse(stripJsonCodeFence(text));

    const allowedTriggers = new Set([
      'always_visible',
      'brand_multi_click',
      'brand_long_press',
      'header_double_click',
      'keyboard_shortcut',
      'secret_keyword',
    ]);

    const triggerType = allowedTriggers.has(parsed?.triggerType)
      ? parsed.triggerType
      : 'brand_multi_click';
    const hiddenByDefault =
      triggerType === 'always_visible' ? false : parsed?.hiddenByDefault !== false;
    const requiredCount = Math.min(
      10,
      Math.max(2, Number.isFinite(Number(parsed?.requiredCount)) ? Math.round(Number(parsed.requiredCount)) : 3)
    );
    const holdMs = Math.min(
      5000,
      Math.max(400, Number.isFinite(Number(parsed?.holdMs)) ? Math.round(Number(parsed.holdMs)) : 1200)
    );
    const rawShortcut = typeof parsed?.shortcutKey === 'string' ? parsed.shortcutKey.trim().toLowerCase() : '';
    const lastShortcutPart = rawShortcut.includes('+')
      ? rawShortcut.split('+').pop()?.trim() || ''
      : rawShortcut;
    const shortcutKey = lastShortcutPart ? lastShortcutPart.charAt(0) : 'h';
    const secretPhrase =
      typeof parsed?.secretPhrase === 'string' && parsed.secretPhrase.trim()
        ? parsed.secretPhrase.trim()
        : '/controls';
    const summary =
      typeof parsed?.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : 'Click app title 3× to show controls';

    res.json({
      success: true,
      rule: {
        prompt: prompt.trim(),
        hiddenByDefault,
        triggerType,
        requiredCount,
        holdMs,
        shortcutKey,
        secretPhrase,
        summary,
      },
    });
  } catch (error: any) {
    console.error('Error parsing controls hide rule:', error);
    res.status(getClientSafeErrorStatus(error)).json({
      error: extractGeminiErrorMessage(error, 'Failed to parse controls visibility rule'),
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vitePromise = import('vite').then(({ createServer }) =>
      createServer({
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
          watch: process.env.DISABLE_HMR === 'true' ? null : {},
        },
        appType: 'spa',
      })
    );

    vitePromise.catch((err) => {
      console.error('Vite dev middleware initialization failed:', err);
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.join(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`Mchat server running on http://${HOST}:${PORT}`);
  });

  server.on('error', (err) => {
    console.error(`Server failed to listen on ${HOST}:${PORT}:`, err);
    process.exitCode = 1;
  });
}

startServer();
