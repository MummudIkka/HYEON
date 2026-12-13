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
    protocol: 'HYEON Steganographic Protocol',
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/gemini/verify-key', async (req: Request, res: Response) => {
  try {
    const { userApiKey } = req.body || {};
    const client = await getGeminiClient(userApiKey);
    if (!client) {
      res.status(400).json({ error: 'Please enter a valid Gemini API key.' });
      return;
    }

    const { text, modelUsed } = await generateWithModelFallback(
      client,
      'Reply with only the word OK.',
      {}
    );

    if (!text) {
      res.status(500).json({ error: 'Gemini returned an empty response during key verification.' });
      return;
    }

    res.json({ ok: true, model: modelUsed });
  } catch (error: any) {
    res
      .status(getClientSafeErrorStatus(error))
      .json({ error: extractGeminiErrorMessage(error, 'Gemini API key verification failed.') });
  }
});

function extractGeminiErrorMessage(err: any, fallback: string): string {
  const raw = typeof err?.message === 'string' ? err.message.trim() : '';
  if (!raw) return fallback;
  let extracted = raw;
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      const nestedMsg = parsed?.error?.message || parsed?.message;
      if (typeof nestedMsg === 'string' && nestedMsg.trim()) {
        extracted = nestedMsg.trim();
      }
    }
  } catch {
    // Ignore nested JSON parse error
  }
  const lower = extracted.toLowerCase();
  if (
    lower.includes('exceeded your current quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit')
  ) {
    return `${extracted} (Tip: Keys created in the same Google Cloud project share quota—create the key in a new project in Google AI Studio or check your billing/limits.)`;
  }
  return extracted;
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
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevelEnum.MINIMAL },
  ];

  const attemptSequence =
    Array.isArray(baseConfig.tools) && baseConfig.tools.length > 0
      ? [
          { withTools: true },
          { withTools: false },
        ]
      : [{ withTools: false }];

  let lastError: any = null;

  for (const pass of attemptSequence) {
    for (const candidate of candidates) {
      try {
        const config: Record<string, any> = { ...baseConfig };
        if (!pass.withTools) {
          delete config.tools;
        }
        if (candidate.thinkingLevel !== undefined) {
          config.thinkingConfig = { thinkingLevel: candidate.thinkingLevel };
        }

        const response = await client.models.generateContent({
          model: candidate.model,
          contents,
          config,
        });

        const rawText = response.text?.trim() || '';
        if (rawText) {
          return {
            text: rawText,
            modelUsed: pass.withTools ? `${candidate.model}+search` : candidate.model,
          };
        }
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || '').toLowerCase();
        const status = Number(err?.status || err?.code || 0);

        // Immediately fail ONLY on invalid API key / authentication errors
        if (
          status === 401 ||
          status === 403 ||
          msg.includes('api key not valid') ||
          msg.includes('api_key_invalid') ||
          msg.includes('permission_denied')
        ) {
          throw err;
        }

        const isRecoverableFallback =
          status === 404 ||
          status === 400 ||
          status === 429 ||
          status === 500 ||
          status === 502 ||
          status === 503 ||
          status === 504 ||
          msg.includes('quota') ||
          msg.includes('rate limit') ||
          msg.includes('resource_exhausted') ||
          msg.includes('overloaded') ||
          msg.includes('unavailable') ||
          msg.includes('not found') ||
          msg.includes('not supported') ||
          msg.includes('thinking') ||
          msg.includes('search') ||
          msg.includes('tool') ||
          msg.includes('invalid argument');

        if (!isRecoverableFallback) {
          throw err;
        }
      }
    }
  }

  throw lastError || new Error('Gemini API request failed.');
}

function cleanGroundedCoverText(raw: string): string {
  const combinedLines = raw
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

app.post('/api/gemini/generate-cover', async (req: Request, res: Response) => {
  try {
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
    } = req.body || {};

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

    // Build chronological speaker-attributed transcript (up to last 24 turns for full story continuity)
    const historyTurns: Array<{ role: 'ME' | 'THEM'; speaker: string; text: string }> = [];
    if (Array.isArray(recentHistory) && recentHistory.length > 0) {
      for (const item of recentHistory.slice(-24)) {
        if (item && typeof item.text === 'string' && item.text.trim()) {
          const role = item.role === 'me' ? 'ME' : 'THEM';
          const speaker =
            typeof item.senderName === 'string' && item.senderName.trim()
              ? `${role}:${item.senderName.trim()}`
              : role;
          historyTurns.push({
            role,
            speaker,
            text: item.text.trim(),
          });
        }
      }
    } else if (Array.isArray(recentCovers)) {
      for (const line of recentCovers.slice(-24)) {
        if (typeof line === 'string' && line.trim()) {
          historyTurns.push({ role: 'THEM', speaker: 'THEM', text: line.trim() });
        }
      }
    }

    const secretLower = secretPayload.toLowerCase();
    const isUrgent = /\b(urgent|asap|now|emergency|hurry|quick|immediately|help|wait)\b/.test(
      secretLower
    );
    const lengthBucket =
      secretPayload.trim().length > 90
        ? 'medium-long (14-28 words)'
        : secretPayload.trim().length > 35
        ? 'medium (8-18 words)'
        : 'short (4-12 words)';

    const cleanPersona =
      typeof maskingPersona === 'string' && maskingPersona.trim()
        ? maskingPersona.trim()
        : '';
    const personaLower = cleanPersona.toLowerCase();
    const cleanTone = toneStyle === 'professional' ? 'professional' : 'casual';
    const cleanAge = typeof ageProfile === 'string' ? ageProfile.trim() : '';
    const ageLower = cleanAge.toLowerCase();
    const cleanRegion =
      typeof regionHint === 'string' && regionHint.trim() ? regionHint.trim() : 'local area';

    const nowDate =
      typeof localDateTimeIso === 'string' && !Number.isNaN(Date.parse(localDateTimeIso))
        ? new Date(localDateTimeIso)
        : new Date();
    const todayLabel =
      typeof localDayOfWeek === 'string' && localDayOfWeek.trim()
        ? localDayOfWeek.trim()
        : nowDate.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
    const timeLabel =
      typeof localTimeFormatted === 'string' && localTimeFormatted.trim()
        ? localTimeFormatted.trim()
        : nowDate.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          });
    const tomorrowLabel =
      typeof tomorrowDayOfWeek === 'string' && tomorrowDayOfWeek.trim()
        ? tomorrowDayOfWeek.trim()
        : new Date(nowDate.getTime() + 86400000).toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          });
    const cleanTz = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : 'UTC';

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
    const numericAgeMatch = `${cleanAge} ${cleanPersona}`.match(/\b(1[3-9]|2[0-6])\s*(?:yo|yr|yrs|years?)?\b/i);
    const isGenZVoice =
      cleanTone !== 'professional' &&
      !isTeacherPersona &&
      !isRelativePersona &&
      (isClassmatePersona ||
        Boolean(numericAgeMatch) ||
        /\b(gen-?z|teen|high school|freshman|sophomore|junior|senior|young|15|16|17|18|19|20|21|22|23|24|25)\b/.test(
          `${ageLower} ${personaLower}`
        ));

    const cleanSenderName =
      typeof senderLabel === 'string' && senderLabel.trim() ? senderLabel.trim() : 'User';
    const cleanPartnerName =
      typeof partnerLabel === 'string' && partnerLabel.trim() ? partnerLabel.trim() : 'Contact';
    const groupParticipantsText =
      Boolean(isGroup) && Array.isArray(groupMemberNames) && groupMemberNames.length > 0
        ? groupMemberNames.filter((n: unknown) => typeof n === 'string' && n.trim()).join(', ')
        : '';

    const lastTurn = historyTurns[historyTurns.length - 1];
    const recentTextsList = historyTurns.map((t) => `[${t.speaker}]: ${t.text}`).join('\n');

    const personaStarterPool =
      cleanTone === 'professional'
        ? [
            `checking whether tomorrow's (${tomorrowLabel}) schedule or regional holiday impacts the team handoff`,
            `following up on the shared deck and asking if everyone is aligned before ${timeLabel} wrap-up`,
            `discussing a local coffee/lunch spot near the office in ${cleanRegion} for tomorrow's client sync`,
          ]
        : isClassmatePersona
        ? [
            `asking if tomorrow (${tomorrowLabel}) is off/half-day in ${cleanRegion} or if morning classes are still on, and offering class notes`,
            `mentioning a real nearby cafe/hangout spot in ${cleanRegion} after class and sharing cleaned-up lecture notes`,
            `sending a quick summary from today's lecture and checking what chapter is on the next quiz`,
            `checking if they saw the lab sheet PDF in the shared folder`,
          ]
        : isTeacherPersona
        ? [
            `following up on yesterday's assignment rubric and whether tomorrow's (${tomorrowLabel}) regional schedule changes class timing`,
            `sharing a quick note about syllabus reading pages and extra review questions`,
            `asking whether they received the updated practice worksheet`,
          ]
        : isRelativePersona
        ? [
            `checking in on everyone at home and asking about tomorrow's (${tomorrowLabel}) weekend/holiday dinner plans in ${cleanRegion}`,
            `mentioning local weather/traffic in ${cleanRegion} and asking whether anything needs picking up on the way`,
            `following up about a family photo, recipe, or cousin's update from earlier this week`,
          ]
        : [
            `asking if they tried a specific popular cafe or food spot in ${cleanRegion} recently`,
            `reacting to today's local weather or weekend/holiday timing (${tomorrowLabel}) in ${cleanRegion}`,
            `coffee/dinner plans or running a quick local errand`,
          ];

    const topicHint =
      personaStarterPool[
        Math.abs(secretPayload.length * 13 + Date.now()) % personaStarterPool.length
      ];

    const toneDirective =
      cleanTone === 'professional'
        ? `TONE REGISTER: PROFESSIONAL.
- Use authentic, crisp workplace/academic messaging tone (like Slack, Teams, or work SMS): clear phrasing, natural contractions allowed ("we'll", "didn't"), realistic project/schedule/meeting/calendar details, NO slang or sloppy texting.`
        : `TONE REGISTER: CASUAL REAL HUMAN.
- Write like an actual person texting on their phone—natural contractions, casual flow, occasional imperfect capitalization or light conversational fragments ("wait", "yeah", "tbh", "did u"). NEVER sound like a polished AI paragraph.`;

    const ageVoiceDirective = cleanAge
      ? `AGE / VOICE PROFILE: "${cleanAge}". Match this exact age group's vocabulary, pacing, cultural references, and texting habits.`
      : isGenZVoice
      ? 'AGE / VOICE PROFILE: High-school / college Gen-Z peer (approx. 16-23).'
      : '';

    const genZDirective = isGenZVoice
      ? `GEN-Z CADENCE & SLANG:
- Because this persona is a peer/classmate/Gen-Z voice in casual mode, write with genuine Gen-Z texting cadence: mostly lowercase or unforced casing, rapid conversational rhythm, and natural restraint (0 to 2 organic slang terms ONLY where natural, like "fr", "ngl", "lowkey", "bet", "rn", "tbh", "wdym", "wait no", "deadass", "valid"—NEVER force awkward slang stacks).`
      : '';

    const groupDirective = isGroup
      ? `CHAT FORMAT: GROUP CHAT ("${cleanPartnerName}"${groupParticipantsText ? ` with ${groupParticipantsText}` : ''}).
- [ME] is texting inside an active multi-person group thread. Address the group naturally ("guys", "y'all", "anyone", "who has...") or reply directly to the latest message while keeping everyone included.`
      : `CHAT FORMAT: 1-ON-1 CHAT (${cleanSenderName} as [ME], messaging ${cleanPartnerName} as [THEM]).`;

    const realWorldContextBlock = `LIVE REAL-WORLD TIME & PLACE CONTEXT:
- Current Date: ${todayLabel}
- Current Local Time: ${timeLabel} (${cleanTz})
- Tomorrow: ${tomorrowLabel}
- Region / City: ${cleanRegion}
- GROUNDING INSTRUCTION: You have Google Search enabled. When natural to the conversation (and WITHOUT forcing random trivia), use real live awareness of ${cleanRegion} for ${todayLabel} / ${tomorrowLabel}:
  * Check if schools, colleges, or offices have a holiday, weekend break, festival, or schedule shift today or tomorrow (${tomorrowLabel}) in ${cleanRegion}.
  * Know real local weather, current everyday local news/events/sports/exams, or actual real cafes, bakeries, study spots, or food chains in ${cleanRegion} (e.g., "did u try that cafe in [neighborhood/spot]?" or "wait is tomorrow off for [real local holiday] or do we still have morning class?").
  * CRITICAL: Only bring up a holiday, weather, cafe, or news item if it fits smoothly into the ongoing story or opens an unstarted thread naturally. Never sound like an encyclopedia or news anchor.`;

    const personaDirective = cleanPersona
      ? `USER-DEFINED RELATIONSHIP & MASKING PERSONA:
"${cleanPersona}"
${groupDirective}
${toneDirective}
${ageVoiceDirective}
${genZDirective}
- Stay 100% faithful to this exact relationship, voice, vocabulary, and everyday world across every single message.
${
  isClassmatePersona
    ? '- CLASSMATE REALISM & NOTES: Sound like an actual student texting on their phone. Whenever it fits naturally into the ongoing thread, include sending, attaching, sharing, or asking about class notes, notebook photos, study sheets, PDFs, or shared doc links (e.g. "just sent over the bio notes from earlier, lmk if page 2 is blurry"). Make note-sharing progressive—follow up if notes were promised earlier!'
    : isTeacherPersona
    ? '- TEACHER REALISM: Authentically academic yet human messaging (assignments, rubrics, office hours, reading pages, handouts, schedule changes).'
    : isRelativePersona
    ? '- FAMILY/RELATIVE REALISM: Warm, grounded familial check-ins (family updates, weekend/holiday meals, local errands, weather, recipes).'
    : '- Stay deeply grounded in this exact persona’s real daily life and texting rhythm.'
}`
      : `${groupDirective}
${toneDirective}
${ageVoiceDirective}
${genZDirective}`;

    const systemPrompt = `You write hyper-realistic, forensically indistinguishable everyday text messages in an ongoing real conversation. Even an FBI linguist inspecting the transcript from top to bottom must find zero AI telltales, zero robotic transitions, and 100% authentic human continuity.
Your job is to output the NEXT single text message sent by [ME].

${personaDirective}

${realWorldContextBlock}

STRICT RULES:
1. CONTINUOUS STORY & DEEP CONTEXT MEMORY:
   - Read the ENTIRE previous masked conversation transcript carefully from top to bottom BEFORE writing.
   - Track every active detail: questions asked, cafes/places mentioned, notes promised, tomorrow's holiday/schedule plans, errands, and mood.
   - Your message MUST logically advance that exact ongoing thread—never reset to unrelated small talk.
   - If another speaker asked a question or reacted last, [ME] MUST directly answer, react, or build on that exact point.
   - If [ME] spoke last (consecutive messages), write a natural follow-up addendum from [ME] (never answer yourself).
   - Only if the transcript is completely empty, open naturally around: ${topicHint}.
2. ANTI-DETECTION HUMAN AUTHENTICITY:
   - Use concrete real-world specificity (real local spot names in ${cleanRegion}, actual day/time awareness around ${timeLabel} / ${tomorrowLabel}, specific page numbers or filenames).
   - NEVER repeat greetings, sentence structures, or phrases from earlier in the transcript.
   - NEVER use AI clichés ("just checking in", "hope you're doing well", "sounds great!", "let me know if you need anything", "I totally understand").
   - NEVER output citations like [1], [2], URLs, or markdown links.
3. TOTAL SECRECY:
   - Match ONLY the hidden note's conversational weight (${lengthBucket}, ${isUrgent ? 'slightly time-sensitive tone' : 'relaxed everyday tone'}).
   - COMPLETELY IGNORE every actual word, name, number, or meaning inside the hidden note. Zero leakage.
4. FORMAT:
   - Output ONLY the single plain text message string (no "[ME]:", no speaker prefix, no quotes, no options).`;

    const promptContent =
      historyTurns.length > 0
        ? `PREVIOUSLY MASKED CONVERSATION TRANSCRIPT (READ CAREFULLY TO CONTINUE THE EXACT STORY):\n${recentTextsList}\n\nLatest speaker: [${lastTurn.speaker}].\nHidden note conversational profile: ${lengthBucket}, tone=${isUrgent ? 'time-sensitive' : cleanTone}.\nHidden note (IGNORE literal meaning completely, match ONLY tone/length): "${secretPayload}"\n\nWrite ONLY the next continuous, hyper-realistic text message from [ME]:`
        : `No prior messages in this chat yet.\nHidden note conversational profile: ${lengthBucket}, tone=${isUrgent ? 'time-sensitive' : cleanTone}.\nHidden note (IGNORE literal meaning completely, match ONLY tone/length): "${secretPayload}"\n\nWrite ONLY one natural, hyper-realistic opening text message from [ME] fitting the persona and ${cleanRegion} context (${topicHint}):`;

    const { text, modelUsed } = await generateWithModelFallback(client, promptContent, {
      systemInstruction: systemPrompt,
      tools: [{ googleSearch: {} }],
    });

    const coverText = cleanGroundedCoverText(text);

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
2. "brand_multi_click": User wants the buttons hidden until they click/tap the app title/logo ("HYEON" or "Drift") N times (e.g., "hide until I click HYEON 3 times" -> requiredCount: 3; "double click the logo" -> requiredCount: 2).
3. "brand_long_press": User wants the buttons hidden until they press and hold the app title/logo ("HYEON" or "Drift") for N ms (default holdMs: 1200).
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
    console.log(`HYEON server running on http://${HOST}:${PORT}`);
  });

  server.on('error', (err) => {
    console.error(`Server failed to listen on ${HOST}:${PORT}:`, err);
    process.exitCode = 1;
  });
}

startServer();
