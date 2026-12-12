import {
  ControlsHideRuleConfig,
  RevealRuleConfig,
} from '../types';

export interface CoverHistoryTurn {
  role: 'me' | 'them';
  text: string;
}

function stripJsonCodeFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

async function callGeminiRestWithUserKey(
  userApiKey: string,
  payload: {
    systemInstruction?: string;
    contents: string;
    responseMimeType?: string;
    responseSchema?: Record<string, any>;
    signal?: AbortSignal;
  }
): Promise<string> {
  const cleanKey = userApiKey.trim();
  if (!cleanKey || cleanKey.length < 8) {
    throw new Error(
      'No personal Gemini API key is active for this account. Please enter your Gemini API key when creating an account.'
    );
  }

  const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  let lastError: Error | null = null;

  for (const model of models) {
    const body: Record<string, any> = {
      contents: [
        {
          role: 'user',
          parts: [{ text: payload.contents }],
        },
      ],
    };

    if (payload.systemInstruction) {
      body.systemInstruction = {
        parts: [{ text: payload.systemInstruction }],
      };
    }

    if (payload.responseMimeType || payload.responseSchema) {
      body.generationConfig = {
        ...(payload.responseMimeType ? { responseMimeType: payload.responseMimeType } : {}),
        ...(payload.responseSchema ? { responseSchema: payload.responseSchema } : {}),
      };
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cleanKey,
        },
        signal: payload.signal,
        body: JSON.stringify(body),
      }
    );

    const raw = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(raw);
    } catch {
      // ignore non-JSON parse failure
    }

    if (res.ok) {
      const parts = json?.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts)
        ? parts.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('')
        : '';
      if (text.trim()) {
        return text.trim();
      }
      lastError = new Error('Gemini returned an empty response.');
      continue;
    }

    const errMsg =
      (typeof json?.error?.message === 'string' && json.error.message.trim()) ||
      `Gemini API failed (HTTP ${res.status}).`;

    // Do not retry on invalid key, auth, or quota errors
    if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 429) {
      const lower = errMsg.toLowerCase();
      if (
        res.status !== 400 ||
        lower.includes('api key') ||
        lower.includes('permission') ||
        lower.includes('quota')
      ) {
        throw new Error(errMsg);
      }
    }

    lastError = new Error(errMsg);
  }

  throw lastError || new Error('Gemini API request failed.');
}

function normalizeRevealRule(prompt: string, parsed: any): RevealRuleConfig {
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

  return {
    prompt: prompt.trim(),
    triggerType,
    requiredCount,
    holdMs,
    revealDurationMs,
    likeIcon,
    summary,
  };
}

function normalizeControlsRule(prompt: string, parsed: any): ControlsHideRuleConfig {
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
  const rawShortcut =
    typeof parsed?.shortcutKey === 'string' ? parsed.shortcutKey.trim().toLowerCase() : '';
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

  return {
    prompt: prompt.trim(),
    hiddenByDefault,
    triggerType,
    requiredCount,
    holdMs,
    shortcutKey,
    secretPhrase,
    summary,
  };
}

export async function requestRevealRule(
  prompt: string,
  userApiKey?: string
): Promise<RevealRuleConfig> {
  const cleanPrompt = prompt.trim();
  const cleanKey = userApiKey?.trim() || '';

  const res = await fetch('/api/gemini/parse-reveal-rule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: cleanPrompt,
      userApiKey: cleanKey || undefined,
    }),
  });

  if (res.status !== 404 && res.status !== 405) {
    const rawText = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      throw new Error(`Reveal rule setup failed (HTTP ${res.status}).`);
    }
    if (!res.ok || !json?.rule) {
      throw new Error(json?.error || `Failed to configure rule (HTTP ${res.status}).`);
    }
    return json.rule as RevealRuleConfig;
  }

  const systemInstruction = `You convert a user's natural-language rule for how hidden messages in a chat app should be opened/revealed into a structured JSON configuration.
SUPPORTED TRIGGER TYPES:
1. "multi_click": User wants to click or tap the message bubble N times.
2. "double_click": User specifically asks to double-click or double-tap the message -> requiredCount: 2.
3. "like_reaction": User wants to "like", "heart", "love", or "react" to a message to reveal it (revealDurationMs: 0 unless timeout specified).
4. "long_press": User wants to hold / press-and-hold the message (default holdMs: 1200).
5. "timestamp_click": User wants to click or tap the message timestamp N times.
Defaults: revealDurationMs 6000 (0 for like_reaction), clamp requiredCount 1..10, holdMs 400..5000, concise 4-to-10-word summary.`;

  const text = await callGeminiRestWithUserKey(cleanKey, {
    systemInstruction,
    contents: `User reveal rule prompt: "${cleanPrompt}"`,
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        triggerType: { type: 'STRING' },
        requiredCount: { type: 'INTEGER' },
        holdMs: { type: 'INTEGER' },
        revealDurationMs: { type: 'INTEGER' },
        likeIcon: { type: 'STRING' },
        summary: { type: 'STRING' },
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
  });

  return normalizeRevealRule(cleanPrompt, JSON.parse(stripJsonCodeFence(text)));
}

export async function requestControlsRule(
  prompt: string,
  userApiKey?: string
): Promise<ControlsHideRuleConfig> {
  const cleanPrompt = prompt.trim();
  const cleanKey = userApiKey?.trim() || '';

  const res = await fetch('/api/gemini/parse-controls-rule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: cleanPrompt,
      userApiKey: cleanKey || undefined,
    }),
  });

  if (res.status !== 404 && res.status !== 405) {
    const rawText = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      throw new Error(`Hidden controls rule setup failed (HTTP ${res.status}).`);
    }
    if (!res.ok || !json?.rule) {
      throw new Error(
        json?.error || `Could not configure hidden control buttons (HTTP ${res.status}).`
      );
    }
    return json.rule as ControlsHideRuleConfig;
  }

  const systemInstruction = `You convert a user's natural-language instruction for hiding and revealing the "Reveal Rule" and "Security Camouflage" buttons into a structured JSON configuration.
SUPPORTED TRIGGER TYPES:
1. "always_visible" (hiddenByDefault: false)
2. "brand_multi_click" (click/tap Mchat or Drift title N times)
3. "brand_long_press" (hold Mchat or Drift title for holdMs)
4. "header_double_click" (double-click top header bar)
5. "keyboard_shortcut" (Ctrl+Shift+<letter>, put single lowercase letter in shortcutKey)
6. "secret_keyword" (exact secretPhrase typed in chat box)
Set hiddenByDefault false ONLY for always_visible. Clamp requiredCount 2..10, holdMs 400..5000.`;

  const text = await callGeminiRestWithUserKey(cleanKey, {
    systemInstruction,
    contents: `User controls hide/reveal prompt: "${cleanPrompt}"`,
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        hiddenByDefault: { type: 'BOOLEAN' },
        triggerType: { type: 'STRING' },
        requiredCount: { type: 'INTEGER' },
        holdMs: { type: 'INTEGER' },
        shortcutKey: { type: 'STRING' },
        secretPhrase: { type: 'STRING' },
        summary: { type: 'STRING' },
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
  });

  return normalizeControlsRule(cleanPrompt, JSON.parse(stripJsonCodeFence(text)));
}

export async function requestCamouflageHtml(
  prompt: string,
  userApiKey?: string
): Promise<string> {
  const cleanPrompt = prompt.trim();
  const cleanKey = userApiKey?.trim() || '';

  const res = await fetch('/api/gemini/generate-camouflage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: cleanPrompt,
      userApiKey: cleanKey || undefined,
    }),
  });

  if (res.status !== 404 && res.status !== 405) {
    const rawText = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      throw new Error(`Camouflage generation failed (HTTP ${res.status}).`);
    }
    if (!res.ok || !json?.html) {
      throw new Error(json?.error || `Generation failed (HTTP ${res.status}).`);
    }
    return String(json.html);
  }

  const systemInstruction = `You are an expert game and UI engineer. Build a complete, single-file, self-contained HTML5 + CSS + Vanilla JS interactive web app matching the user's description.
CRITICAL RULES:
1. Output ONLY raw valid HTML starting with <!DOCTYPE html> and ending with </html>. Zero markdown fences.
2. NEVER use localStorage, sessionStorage, document.cookie, alert(), confirm(), prompt(), or external CDN scripts/CSS/images.
3. Responsive 100vw x 100vh layout with no overflow.
4. Implement the user's exact secret unlock trigger for desktop AND mobile touch, and execute window.parent.postMessage('UNLOCK_MCHAT', '*'); when unlocked.`;

  let html = await callGeminiRestWithUserKey(cleanKey, {
    systemInstruction,
    contents: cleanPrompt,
  });

  html = html
    .replace(/^```(?:html)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const docMatch =
    html.match(/<!DOCTYPE html[\s\S]*<\/html>/i) || html.match(/<html[\s\S]*<\/html>/i);
  if (docMatch) {
    html = docMatch[0].trim();
  }

  if (
    !html ||
    (!html.toLowerCase().includes('<!doctype html') && !html.toLowerCase().includes('<html'))
  ) {
    throw new Error('Gemini did not return valid HTML output.');
  }

  if (!html.includes('UNLOCK_MCHAT')) {
    throw new Error(
      'Generated camouflage missed the UNLOCK_MCHAT trigger. Please try again or clarify the secret unlock gesture.'
    );
  }

  const sandboxShim = `<script>(function(){window.alert=function(){};window.confirm=function(){return true};window.prompt=function(){return null};var m={};var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}}};try{window.localStorage.getItem('_')}catch(e){try{Object.defineProperty(window,'localStorage',{value:s})}catch(_){}}try{window.sessionStorage.getItem('_')}catch(e){try{Object.defineProperty(window,'sessionStorage',{value:s})}catch(_){}}})();</script>`;
  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (tag) => `${tag}\n${sandboxShim}`);
  } else {
    html = `${sandboxShim}\n${html}`;
  }

  return html;
}

export async function requestCoverMessage(params: {
  secretPayload: string;
  recentHistory: CoverHistoryTurn[];
  recentCovers: string[];
  userApiKey?: string;
  signal?: AbortSignal;
}): Promise<string> {
  const { secretPayload, recentHistory, recentCovers, userApiKey, signal } = params;
  const cleanKey = userApiKey?.trim() || '';

  const res = await fetch('/api/gemini/generate-cover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      secretPayload,
      recentHistory,
      recentCovers,
      userApiKey: cleanKey || undefined,
    }),
  });

  if (res.status !== 404 && res.status !== 405) {
    const rawText = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      throw new Error(`Cover generation failed (HTTP ${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(json?.error || `Cover generation failed (HTTP ${res.status}).`);
    }
    return typeof json?.coverText === 'string' ? json.coverText.trim() : '';
  }

  const historyTurns = recentHistory.slice(-12);
  const recentTextsList = historyTurns
    .map((t) => `[${t.role === 'me' ? 'ME' : 'THEM'}]: ${t.text}`)
    .join('\n');
  const lastTurn = historyTurns[historyTurns.length - 1];
  const isUrgent = /\b(urgent|asap|now|emergency|hurry|quick|immediately|help|wait)\b/.test(
    secretPayload.toLowerCase()
  );
  const lengthBucket =
    secretPayload.trim().length > 90
      ? 'medium-long (14-26 words)'
      : secretPayload.trim().length > 35
      ? 'medium (8-16 words)'
      : 'short (4-11 words)';

  const systemInstruction = `You write completely realistic everyday text messages between two friends or coworkers. Output ONLY the single next plain-text message from [ME] matching the conversation flow without repeating any prior phrases and completely ignoring the literal meaning/words of the hidden note.`;

  const promptContent =
    historyTurns.length > 0
      ? `CONVERSATION TRANSCRIPT:\n${recentTextsList}\n\nLatest speaker: [${lastTurn.role === 'me' ? 'ME' : 'THEM'}].\nProfile: ${lengthBucket}, tone=${isUrgent ? 'time-sensitive' : 'casual'}.\nHidden note (IGNORE literal meaning): "${secretPayload}"\n\nWrite ONLY the next realistic text from [ME]:`
      : `New conversation.\nProfile: ${lengthBucket}, tone=${isUrgent ? 'time-sensitive' : 'casual'}.\nHidden note (IGNORE literal meaning): "${secretPayload}"\n\nWrite ONLY one natural opening text message from [ME]:`;

  const text = await callGeminiRestWithUserKey(cleanKey, {
    systemInstruction,
    contents: promptContent,
    signal,
  });

  const firstLine =
    text
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) || '';
  return firstLine
    .replace(/^\[?(ME|THEM|YOU)\]?:\s*/i, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
}
