import {
  ControlsHideRuleConfig,
  RevealRuleConfig,
} from '../types';

export interface CoverHistoryTurn {
  role: 'me' | 'them';
  text: string;
  senderName?: string;
  timestamp?: string;
  createdAtIso?: string;
}

function stripJsonCodeFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

const CLIENT_LOCAL_BRIEF_STORAGE_KEY = 'hyeon_local_brief_v1';
const CLIENT_LOCAL_BRIEF_TTL_MS = 6 * 60 * 60 * 1000;
const CLIENT_MODEL_PREF_TTL_MS = 5 * 60 * 1000;

const clientInflightBriefMap = new Map<string, Promise<string>>();
const clientKeySkipPrimaryUntil = new Map<string, number>();

function getClientKeyFp(key: string): string {
  const clean = key.trim();
  if (clean.length < 8) return '';
  return `${clean.slice(0, 6)}:${clean.slice(-4)}`;
}

function readLocalBriefStorage(): Record<string, { brief: string; fetchedAt: number }> {
  try {
    const raw = localStorage.getItem(CLIENT_LOCAL_BRIEF_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getCachedClientLocalBrief(region: string, todayLabel: string): string {
  const cacheKey = `${region.trim().toLowerCase()}|${todayLabel.trim()}`;
  const store = readLocalBriefStorage();
  const entry = store[cacheKey];
  if (entry && typeof entry.brief === 'string' && Date.now() - Number(entry.fetchedAt || 0) < CLIENT_LOCAL_BRIEF_TTL_MS) {
    return entry.brief;
  }
  return '';
}

function saveCachedClientLocalBrief(region: string, todayLabel: string, brief: string): void {
  const clean = brief.trim();
  if (!clean) return;
  try {
    const cacheKey = `${region.trim().toLowerCase()}|${todayLabel.trim()}`;
    const store = readLocalBriefStorage();
    const now = Date.now();
    // Prune expired entries
    for (const [k, v] of Object.entries(store)) {
      if (!v || now - Number(v.fetchedAt || 0) >= CLIENT_LOCAL_BRIEF_TTL_MS) {
        delete store[k];
      }
    }
    store[cacheKey] = { brief: clean, fetchedAt: now };
    localStorage.setItem(CLIENT_LOCAL_BRIEF_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

export async function warmLocalBrief(params: {
  userApiKey?: string;
  regionHint?: string;
  localDayOfWeek?: string;
  tomorrowDayOfWeek?: string;
  maxWaitMs?: number;
}): Promise<string> {
  const cleanKey = (params.userApiKey || '').trim();
  if (!cleanKey || cleanKey.length < 8) return '';

  const now = new Date();
  const region = params.regionHint?.trim() || 'local area';
  const todayLabel =
    params.localDayOfWeek?.trim() ||
    now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  const tomorrowLabel =
    params.tomorrowDayOfWeek?.trim() ||
    new Date(now.getTime() + 86400000).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });

  const cached = getCachedClientLocalBrief(region, todayLabel);
  if (cached) return cached;

  const cacheKey = `${region.toLowerCase()}|${todayLabel}`;
  let pending = clientInflightBriefMap.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      try {
        const apiResult = await postApiOrFallback<{ brief?: string }>(
          '/api/gemini/local-context',
          {
            userApiKey: cleanKey,
            regionHint: region,
            localDayOfWeek: todayLabel,
            tomorrowDayOfWeek: tomorrowLabel,
          }
        );

        let briefText = '';
        if (!apiResult.usedFallback) {
          briefText = typeof apiResult.data?.brief === 'string' ? apiResult.data.brief.trim() : '';
        } else {
          const yesterdayLabel = new Date(now.getTime() - 86400000).toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          });
          const prompt = `Search for ONLY verified real facts in "${region}" covering yesterday (${yesterdayLabel}), today (${todayLabel}), and tomorrow (${tomorrowLabel}):
1. Holidays/Schedule: Are schools, colleges, or offices actually closed or on a real holiday today (${todayLabel}) or tomorrow (${tomorrowLabel})? If it is a regular day/weekend with NO special holiday, explicitly write "No special holiday today or tomorrow".
2. Weather & Real Current Affairs: Current weather and ONLY genuine verified local news or real major sports match played yesterday/today in ${region}. If there was NO major match yesterday, explicitly write "No major match yesterday" (do NOT invent one).
3. Real Places: Name 4-5 real, actually existing cafes, bakeries, or hangout spots in ${region}.
Output 4 crisp plain-text bullet points (under 100 words, no URLs or markdown links).`;
          const raw = await callGeminiRestWithUserKey(cleanKey, {
            contents: prompt,
            useGoogleSearch: true,
            attemptTimeoutMs: 5500,
          });
          briefText = raw
            .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
            .replace(/\s*\[\d+(?:[\s,-]+\d+)*\]/g, '')
            .trim();
        }

        if (briefText) {
          saveCachedClientLocalBrief(region, todayLabel, briefText);
        }
        return briefText;
      } catch {
        return '';
      } finally {
        clientInflightBriefMap.delete(cacheKey);
      }
    })();
    clientInflightBriefMap.set(cacheKey, pending);
  }

  const maxWaitMs = params.maxWaitMs ?? 0;
  if (maxWaitMs <= 0) {
    return '';
  }

  let timer: number | undefined;
  try {
    return await Promise.race([
      pending,
      new Promise<string>((resolve) => {
        timer = window.setTimeout(() => resolve(''), maxWaitMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

async function callGeminiRestWithUserKey(
  userApiKey: string,
  payload: {
    systemInstruction?: string;
    contents: string;
    responseMimeType?: string;
    responseSchema?: Record<string, any>;
    useGoogleSearch?: boolean;
    attemptTimeoutMs?: number;
    signal?: AbortSignal;
  }
): Promise<string> {
  const cleanKey = userApiKey.trim();
  if (!cleanKey || cleanKey.length < 8) {
    throw new Error(
      'No personal Gemini API key is active for this account. Please enter your Gemini API key when creating an account.'
    );
  }

  const keyFp = getClientKeyFp(cleanKey);
  const skipPrimaryUntil = keyFp ? clientKeySkipPrimaryUntil.get(keyFp) || 0 : 0;
  const models =
    skipPrimaryUntil > Date.now()
      ? ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']
      : ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const toolAttempts = payload.useGoogleSearch ? [true, false] : [false];
  const attemptTimeoutMs = payload.attemptTimeoutMs ?? 8500;
  let lastError: Error | null = null;

  for (const useSearch of toolAttempts) {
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

      if (useSearch && !payload.responseMimeType && !payload.responseSchema) {
        body.tools = [{ google_search: {} }];
      }

      if (payload.responseMimeType || payload.responseSchema) {
        body.generationConfig = {
          ...(payload.responseMimeType ? { responseMimeType: payload.responseMimeType } : {}),
          ...(payload.responseSchema ? { responseSchema: payload.responseSchema } : {}),
        };
      }

      const attemptController = new AbortController();
      const onParentAbort = () => attemptController.abort();
      if (payload.signal) {
        if (payload.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        payload.signal.addEventListener('abort', onParentAbort, { once: true });
      }
      const attemptTimer = window.setTimeout(() => attemptController.abort(), attemptTimeoutMs);

      let res: Response;
      try {
        res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': cleanKey,
            },
            signal: attemptController.signal,
            body: JSON.stringify(body),
          }
        );
      } catch (fetchErr: any) {
        window.clearTimeout(attemptTimer);
        if (payload.signal) {
          payload.signal.removeEventListener('abort', onParentAbort);
        }
        if (payload.signal?.aborted) {
          throw fetchErr;
        }
        if (fetchErr?.name === 'AbortError') {
          lastError = new Error(`Gemini ${model} timed out after ${attemptTimeoutMs}ms`);
          continue;
        }
        throw fetchErr;
      }

      window.clearTimeout(attemptTimer);
      if (payload.signal) {
        payload.signal.removeEventListener('abort', onParentAbort);
      }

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
          if (keyFp && model === 'gemini-4-hydrogen') {
            clientKeySkipPrimaryUntil.delete(keyFp);
          }
          return text.trim();
        }
        lastError = new Error('Gemini returned an empty response.');
        continue;
      }

      const errMsg =
        (typeof json?.error?.message === 'string' && json.error.message.trim()) ||
        `Gemini API failed (HTTP ${res.status}).`;

      // Only fail immediately on invalid API key / authentication errors;
      // allow 429 quota/rate-limit or grounding errors to fall back across models and non-search pass.
      const lower = errMsg.toLowerCase();
      const isAuthOrInvalidKey =
        res.status === 401 ||
        res.status === 403 ||
        lower.includes('api key not valid') ||
        lower.includes('api_key_invalid') ||
        lower.includes('permission_denied') ||
        (res.status === 400 && (lower.includes('api key') || lower.includes('permission')));

      if (isAuthOrInvalidKey) {
        throw new Error(errMsg);
      }

      if (
        keyFp &&
        model === 'gemini-4-hydrogen' &&
        !useSearch &&
        (res.status === 429 || lower.includes('quota') || lower.includes('rate limit'))
      ) {
        clientKeySkipPrimaryUntil.set(keyFp, Date.now() + CLIENT_MODEL_PREF_TTL_MS);
      }

      if (
        res.status === 429 ||
        lower.includes('exceeded your current quota') ||
        lower.includes('resource_exhausted') ||
        lower.includes('rate limit')
      ) {
        lastError = new Error(
          `${errMsg} (Tip: Keys created in the same Google Cloud project share quota—create the key in a new project in Google AI Studio or check your billing/limits.)`
        );
      } else {
        lastError = new Error(errMsg);
      }
    }
  }

  throw lastError || new Error('Gemini API request failed.');
}

export async function verifyGeminiApiKey(userApiKey: string): Promise<void> {
  const cleanKey = userApiKey.trim();
  if (!cleanKey || cleanKey.length < 8) {
    throw new Error('Please enter a valid Gemini API key.');
  }

  const apiResult = await postApiOrFallback<{ ok?: boolean }>(
    '/api/gemini/verify-key',
    { userApiKey: cleanKey }
  );

  if (!apiResult.usedFallback && apiResult.data?.ok) {
    return;
  }

  await callGeminiRestWithUserKey(cleanKey, {
    contents: 'Reply with only the word OK.',
  });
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

async function postApiOrFallback<T>(
  endpoint: string,
  body: Record<string, any>,
  signal?: AbortSignal
): Promise<{ usedFallback: boolean; data?: T }> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify(body),
    });

    const rawText = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      // Non-JSON response (e.g., 404 HTML, nginx warmup HTML, proxy page)
      json = null;
    }

    if (res.status === 404 || res.status === 405 || json === null) {
      return { usedFallback: true };
    }

    if (!res.ok) {
      throw new Error(json?.error || `Request failed (HTTP ${res.status}).`);
    }

    return { usedFallback: false, data: json as T };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    // If fetch itself failed cleanly or non-JSON triggered fallback, allow caller to fall back if network/proxy issue
    if (typeof err?.message === 'string' && !err.message.includes('Failed to fetch')) {
      throw err;
    }
    return { usedFallback: true };
  }
}

export async function requestRevealRule(
  prompt: string,
  userApiKey?: string
): Promise<RevealRuleConfig> {
  const cleanPrompt = prompt.trim();
  const cleanKey = userApiKey?.trim() || '';

  const apiResult = await postApiOrFallback<{ rule?: RevealRuleConfig }>(
    '/api/gemini/parse-reveal-rule',
    {
      prompt: cleanPrompt,
      userApiKey: cleanKey || undefined,
    }
  );

  if (!apiResult.usedFallback && apiResult.data?.rule) {
    return apiResult.data.rule;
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

  const apiResult = await postApiOrFallback<{ rule?: ControlsHideRuleConfig }>(
    '/api/gemini/parse-controls-rule',
    {
      prompt: cleanPrompt,
      userApiKey: cleanKey || undefined,
    }
  );

  if (!apiResult.usedFallback && apiResult.data?.rule) {
    return apiResult.data.rule;
  }

  const systemInstruction = `You convert a user's natural-language instruction for hiding and revealing the "Reveal Rule" and "Security Camouflage" buttons into a structured JSON configuration.
SUPPORTED TRIGGER TYPES:
1. "always_visible" (hiddenByDefault: false)
2. "brand_multi_click" (click/tap HYEON or Drift title N times)
3. "brand_long_press" (hold HYEON or Drift title for holdMs)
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

  const apiResult = await postApiOrFallback<{ html?: string }>(
    '/api/gemini/generate-camouflage',
    {
      prompt: cleanPrompt,
      userApiKey: cleanKey || undefined,
    }
  );

  if (!apiResult.usedFallback && apiResult.data?.html) {
    return String(apiResult.data.html);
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
    attemptTimeoutMs: 25000,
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
  maskingPersona?: string;
  senderLabel?: string;
  partnerLabel?: string;
  toneStyle?: 'casual' | 'professional';
  ageProfile?: string;
  regionHint?: string;
  localDateTimeIso?: string;
  localDayOfWeek?: string;
  localTimeFormatted?: string;
  tomorrowDayOfWeek?: string;
  timeZone?: string;
  isGroup?: boolean;
  groupMemberNames?: string[];
  signal?: AbortSignal;
}): Promise<string> {
  const {
    secretPayload,
    recentHistory,
    recentCovers,
    userApiKey,
    maskingPersona,
    senderLabel,
    partnerLabel,
    toneStyle,
    ageProfile,
    regionHint,
    localDateTimeIso,
    localDayOfWeek,
    localTimeFormatted,
    tomorrowDayOfWeek,
    timeZone,
    isGroup,
    groupMemberNames,
    signal,
  } = params;
  const cleanKey = userApiKey?.trim() || '';
  const cleanPersona = maskingPersona?.trim() || '';

  const cleanRegionForBrief = regionHint?.trim() || 'local area';
  const todayForBrief =
    localDayOfWeek?.trim() ||
    new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  const tomorrowForBrief =
    tomorrowDayOfWeek?.trim() ||
    new Date(Date.now() + 86400000).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });

  let localBrief = getCachedClientLocalBrief(cleanRegionForBrief, todayForBrief);
  if (!localBrief && cleanKey) {
    localBrief = await warmLocalBrief({
      userApiKey: cleanKey,
      regionHint: cleanRegionForBrief,
      localDayOfWeek: todayForBrief,
      tomorrowDayOfWeek: tomorrowForBrief,
      maxWaitMs: 2800,
    });
  }

  const apiResult = await postApiOrFallback<{ coverText?: string }>(
    '/api/gemini/generate-cover',
    {
      secretPayload,
      recentHistory,
      recentCovers,
      userApiKey: cleanKey || undefined,
      maskingPersona: cleanPersona || undefined,
      senderLabel: senderLabel?.trim() || undefined,
      partnerLabel: partnerLabel?.trim() || undefined,
      toneStyle,
      ageProfile: ageProfile?.trim() || undefined,
      regionHint: regionHint?.trim() || undefined,
      localDateTimeIso,
      localDayOfWeek,
      localTimeFormatted,
      tomorrowDayOfWeek,
      timeZone,
      isGroup,
      groupMemberNames,
      localBrief: localBrief || undefined,
    },
    signal
  );

  if (!apiResult.usedFallback) {
    return typeof apiResult.data?.coverText === 'string'
      ? apiResult.data.coverText.trim()
      : '';
  }

  const historyTurns = recentHistory.slice(-24);
  const recentTextsList = historyTurns
    .map((t) => {
      const baseRole = t.role === 'me' ? 'ME' : 'THEM';
      const label = t.senderName?.trim() ? `${baseRole}:${t.senderName.trim()}` : baseRole;
      return `${t.timestamp ? `(${t.timestamp}) ` : ''}[${label}]: ${t.text}`;
    })
    .join('\n');
  const lastTurn = historyTurns[historyTurns.length - 1];
  const unansweredMyTurns: typeof historyTurns = [];
  for (let i = historyTurns.length - 1; i >= 0; i -= 1) {
    if (historyTurns[i].role === 'me') {
      unansweredMyTurns.unshift(historyTurns[i]);
    } else {
      break;
    }
  }
  const partnerRepliedAtAll = historyTurns.some((t) => t.role === 'them');
  const isUrgent = /\b(urgent|asap|now|emergency|hurry|quick|immediately|help|wait)\b/.test(
    secretPayload.toLowerCase()
  );
  const lengthBucket =
    secretPayload.trim().length > 90
      ? 'medium-long (14-28 words)'
      : secretPayload.trim().length > 35
      ? 'medium (8-18 words)'
      : 'short (4-12 words)';

  const personaLower = cleanPersona.toLowerCase();
  const cleanTone = toneStyle === 'professional' ? 'professional' : 'casual';
  const cleanAge = ageProfile?.trim() || '';
  const ageLower = cleanAge.toLowerCase();
  const cleanRegion = regionHint?.trim() || 'local area';
  const todayLabel =
    localDayOfWeek?.trim() ||
    new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  const timeLabel =
    localTimeFormatted?.trim() ||
    new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  const tomorrowLabel =
    tomorrowDayOfWeek?.trim() ||
    new Date(Date.now() + 86400000).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  const cleanTz = timeZone?.trim() || 'UTC';

  const isClassmatePersona =
    /\b(classmate|class\s*mate|school|college|uni|university|student|lecture|study|notes|homework|campus|semester)\b/.test(
      personaLower
    );
  const isTeacherPersona =
    /\b(teacher|professor|prof|instructor|lecturer|tutor|faculty|mentor|dean)\b/.test(
      personaLower
    );
  const isRelativePersona =
    /\b(uncle|aunt|relative|cousin|family|brother|sister|mom|dad|grandpa|grandma|nephew|niece)\b/.test(
      personaLower
    );
  const isGenZVoice =
    cleanTone !== 'professional' &&
    !isTeacherPersona &&
    !isRelativePersona &&
    (isClassmatePersona ||
      /\b(gen-?z|teen|high school|freshman|sophomore|junior|senior|young|1[3-9]|2[0-5])\b/.test(
        `${ageLower} ${personaLower}`
      ));

  const groupNote = isGroup
    ? `Group Chat "${partnerLabel || 'Group'}"${
        groupMemberNames?.length ? ` (${groupMemberNames.join(', ')})` : ''
      }.`
    : `1-on-1 chat (${senderLabel || 'User'} is [ME], ${partnerLabel || 'Contact'} is [THEM]).`;

  const personaNote = cleanPersona
    ? `USER-DEFINED RELATIONSHIP & PERSONA: "${cleanPersona}". ${groupNote} Stay 100% in this exact persona.${
        isClassmatePersona
          ? /\b(notes?|pdf|scan|slides|worksheet|doc|drive|pages?)\b/.test(
              historyTurns
                .slice(-3)
                .map((t) => t.text.toLowerCase())
                .join(' ')
            )
            ? ' ANTI-REPETITION: Notes/PDFs/slides were ALREADY mentioned in recent messages—do NOT mention sending or scanning notes again! Move naturally to the next topic (quiz chapter, class/teacher comment, schedule, food/coffee, or clarifying a prior point).'
            : ' Sound like a real student—classes, quizzes, schedule, study spots, and sharing/asking about notes when natural.'
          : ''
      }`
    : `${groupNote} Real everyday humans texting naturally.`;

  const toneNote =
    cleanTone === 'professional'
      ? 'TONE: PROFESSIONAL (authentic crisp workplace/academic tone—schedules, deliverables, calendar impact, zero slang).'
      : 'TONE: CASUAL REAL HUMAN (natural texting cadence, contractions, everyday fragments, never AI-stiff).';

  const genZNote = isGenZVoice
    ? 'GEN-Z CADENCE: Use genuine Gen-Z texting style (natural lowercase/fragments, 0–2 light organic slang markers when natural—never forced).'
    : cleanAge
    ? `AGE PROFILE: "${cleanAge}". Match this exact age group’s voice and vocabulary.`
    : '';

  const yesterdayLabel = new Date(Date.now() - 86400000).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const lastCreatedMs = lastTurn?.createdAtIso ? Date.parse(lastTurn.createdAtIso) : NaN;
  const elapsedMs = Number.isFinite(lastCreatedMs) ? Math.max(0, Date.now() - lastCreatedMs) : null;
  const elapsedLabel =
    elapsedMs === null
      ? 'unknown gap'
      : elapsedMs < 120000
      ? `${Math.max(1, Math.round(elapsedMs / 1000))}s ago (SAME MINUTE — immediate double-text; do NOT claim you already finished a slow task or scanned/sent something promised seconds ago)`
      : elapsedMs < 3600000
      ? `${Math.round(elapsedMs / 60000)}m ago`
      : `${Math.round(elapsedMs / 3600000)}h ago`;

  const turnStateDirective =
    historyTurns.length === 0
      ? `SPEAKER TURN STATE: EMPTY CHAT. Open naturally as [ME]. NEVER reply as if [THEM] already texted or suggested a plan.`
      : lastTurn.role === 'me'
      ? `SPEAKER TURN STATE: ${
          partnerRepliedAtAll
            ? `[THEM] HAS NOT REPLIED YET to your last ${unansweredMyTurns.length} message(s)!`
            : `[THEM] HAS NOT SENT ANY MESSAGE IN THIS CHAT YET (${unansweredMyTurns.length} unanswered message(s) from [ME] on screen)!`
        }
Elapsed time since last message: ${elapsedLabel}.
Unanswered [ME] message(s) on screen: ${unansweredMyTurns.map((t) => `"${t.text}"`).join(' | ')}.
HARD DOUBLE-TEXT RULE: Continue ONLY [ME]'s own unanswered message(s) coherently without repeating or contradicting them. NEVER say "yeah", "sounds good", "nice plan", "ok", "cool", "bet", "got it", "thanks", or pretend [THEM] answered!`
      : `SPEAKER TURN STATE: [THEM] just said (${elapsedLabel}): "${lastTurn.text}". Respond directly to what they just said.`;

  const liveContextNote = `LIVE TIME & PLACE: Yesterday ${yesterdayLabel}, Today ${todayLabel}, local time ${timeLabel} (${cleanTz}), Tomorrow ${tomorrowLabel}, Region ${cleanRegion}.
${
  localBrief
    ? `VERIFIED LIVE LOCAL BRIEF (${cleanRegion}):\n${localBrief}`
    : `VERIFIED LIVE LOCAL BRIEF: Unavailable — stick strictly to known calendar/time (${todayLabel}, ${timeLabel}, ${cleanRegion}) and on-screen messages.`
}
ZERO-FABRICATION RULE: NEVER invent fake events (no fake matches yesterday, no fake holidays tomorrow) or fake cafe names unless explicitly confirmed in VERIFIED LIVE LOCAL BRIEF or already in the transcript.`;

  const systemInstruction = `You write hyper-realistic, forensically authentic continuous text messages in an ongoing chat so nobody could ever tell they are generated.
${personaNote}
${toneNote}
${genZNote}
${liveContextNote}
${turnStateDirective}
OUTPUT JSON WITH:
1. "screenAnalysis": inspect ALL previous messages on screen, timeline/elapsed gap, whether [THEM] replied, and topics already covered.
2. "continuityBridge": explain how the next text advances smoothly without repeating topics (e.g., never mention notes twice in a row), contradicting earlier timelines, or faking replies.
3. "message": ONLY the single next plain-text message from [ME] (no citations, no links, no timestamps, no speaker tags, no quotes).
4. COMPLETELY IGNORE the actual words/meaning of the hidden note—match ONLY length (${lengthBucket}) and urgency (${isUrgent ? 'time-sensitive' : cleanTone}).`;

  const lastLabel = lastTurn
    ? lastTurn.senderName?.trim()
      ? `${lastTurn.role === 'me' ? 'ME' : 'THEM'}:${lastTurn.senderName.trim()}`
      : lastTurn.role === 'me'
      ? 'ME'
      : 'THEM'
    : 'ME';

  const promptContent =
    historyTurns.length > 0
      ? `ON-SCREEN CONVERSATION TRANSCRIPT:\n${recentTextsList}\n\nLatest speaker on screen: [${lastLabel}] (${elapsedLabel})${
          lastTurn.role === 'me'
            ? ' ([THEM] HAS NOT REPLIED YET — double-text ONLY from [ME], NO fake agreement!)'
            : ''
        }.\nProfile: ${lengthBucket}, tone=${isUrgent ? 'time-sensitive' : cleanTone}.\nHidden note (IGNORE literal meaning): "${secretPayload}"\n\nReturn JSON with screenAnalysis, continuityBridge, and the next hyper-realistic text from [ME]:`
      : `No messages on screen yet.\nProfile: ${lengthBucket}, tone=${isUrgent ? 'time-sensitive' : cleanTone}, region=${cleanRegion}.\nHidden note (IGNORE literal meaning): "${secretPayload}"\n\nReturn JSON with screenAnalysis, continuityBridge, and one natural opening text message from [ME]:`;

  const rawResponse = await callGeminiRestWithUserKey(cleanKey, {
    systemInstruction,
    contents: promptContent,
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: {
        screenAnalysis: { type: 'STRING' },
        continuityBridge: { type: 'STRING' },
        message: { type: 'STRING' },
      },
      required: ['screenAnalysis', 'continuityBridge', 'message'],
    },
    attemptTimeoutMs: 8000,
    signal,
  });

  let text = rawResponse;
  try {
    const parsed = JSON.parse(stripJsonCodeFence(rawResponse));
    if (typeof parsed?.message === 'string' && parsed.message.trim()) {
      text = parsed.message.trim();
    }
  } catch {
    // Fallback to raw text if non-JSON
  }

  const combinedLines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');
  return combinedLines
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\s*\[\d+(?:[\s,-]+\d+)*\]/g, '')
    .replace(/^\[?(ME|THEM|YOU)\]?:\s*/i, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
