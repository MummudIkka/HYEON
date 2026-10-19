import { GestureTriggerProtocol, GestureTriggerMode } from '../types';

export interface CustomGestureRulesObject {
  gesture_trigger_protocol: GestureTriggerProtocol;
  updatedAt: string;
  version: number;
}

export const DEFAULT_GESTURE_PROTOCOL: GestureTriggerProtocol = {
  rawInputString: 'Hold message for 1.5s',
  mode: 'interaction',
  action: 'long-press',
  summaryDescription: 'Long-press hold on dark message container (1.5s)',
};

/**
 * Natural-language parser that analyzes user input string to dynamically assign
 * and switch between three distinct trigger event modes:
 * 1. Interaction States (standard UI mouse actions: double-click, double-tap, long-press)
 * 2. Multi-Emoji Combinations (specific sequential emoji interactions)
 * 3. Steganographic Code Words (unique alpha-numeric text sequence or secret phrase)
 */
export function parseGestureTriggerPrompt(input: string): GestureTriggerProtocol {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    return DEFAULT_GESTURE_PROTOCOL;
  }
  const lower = trimmed.toLowerCase();

  // 1. Check for Literal Emojis (e.g. "👍❤️" or "tap 👍 then ❤️" or "🔥")
  const emojiRegex = /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu;
  const matchedEmojis = trimmed.match(emojiRegex);

  if (matchedEmojis && matchedEmojis.length > 0) {
    const seq = Array.from(matchedEmojis).slice(0, 3);
    return {
      rawInputString: trimmed,
      mode: 'multi-emoji',
      emojiSequence: seq,
      summaryDescription: `Tap sequential emoji reaction: ${seq.join(' → ')}`,
    };
  }

  // Check for English emoji names: e.g. "thumbs up and heart", "like then love", "fire"
  const emojiKeywordsMap: Array<{ pattern: RegExp; emoji: string }> = [
    { pattern: /\b(thumbs[\s-]?up|like)\b/i, emoji: '👍' },
    { pattern: /\b(heart|love)\b/i, emoji: '❤️' },
    { pattern: /\b(fire|flame)\b/i, emoji: '🔥' },
    { pattern: /\b(smile|happy)\b/i, emoji: '😊' },
    { pattern: /\b(check|verified)\b/i, emoji: '✅' },
    { pattern: /\b(star)\b/i, emoji: '⭐' },
  ];

  const detectedEmojiSeq: string[] = [];
  for (const { pattern, emoji } of emojiKeywordsMap) {
    if (pattern.test(lower) && !detectedEmojiSeq.includes(emoji)) {
      detectedEmojiSeq.push(emoji);
    }
  }

  if (detectedEmojiSeq.length > 0 && (lower.includes('emoji') || lower.includes('reaction') || lower.includes('tap') || detectedEmojiSeq.length >= 2)) {
    return {
      rawInputString: trimmed,
      mode: 'multi-emoji',
      emojiSequence: detectedEmojiSeq.slice(0, 3),
      summaryDescription: `Tap sequential emoji reaction: ${detectedEmojiSeq.slice(0, 3).join(' → ')}`,
    };
  }

  // 2. Check for Standard UI Interaction States (double-click, double-tap, long-press)
  if (/\b(double[\s-]?click|double[\s-]?tap|twice|2[\s-]?taps)\b/i.test(lower)) {
    const isClick = lower.includes('click');
    return {
      rawInputString: trimmed,
      mode: 'interaction',
      action: isClick ? 'double-click' : 'double-tap',
      summaryDescription: isClick 
        ? 'Double-click on dark message bubble container' 
        : 'Double-tap on dark message bubble container',
    };
  }

  if (/\b(long[\s-]?press|hold|press[\s-]?and[\s-]?hold|touch[\s-]?hold)\b/i.test(lower)) {
    return {
      rawInputString: trimmed,
      mode: 'interaction',
      action: 'long-press',
      summaryDescription: 'Long-press hold for 1.5s on dark message container',
    };
  }

  // 3. Steganographic Code Words:
  // Extracts secret keyword or phrase typed into composer input (e.g., 'chameleon', 'code: stealth', 'cipher99')
  let code = trimmed
    .replace(/^(code[\s-]?word|secret[\s-]?word|keyword|secret[\s-]?phrase|phrase|code|secret)[\s:=]+/i, '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();

  if (!code) code = 'chameleon';

  return {
    rawInputString: trimmed,
    mode: 'stegano-codeword',
    codeWord: code.toLowerCase(),
    summaryDescription: `Type secret code word "${code}" into chat composer input`,
  };
}

/**
 * Serverless Puter.js Key-Value Integration:
 * Saves the packaged user custom gesture rules using native puter.kv.set('user_gesture_rules', customRuleObject)
 * with robust local storage mirror for zero-lag cross-session synchronization.
 */
export async function saveUserGestureRules(rules: GestureTriggerProtocol): Promise<CustomGestureRulesObject> {
  const customRuleObject: CustomGestureRulesObject = {
    gesture_trigger_protocol: rules,
    updatedAt: new Date().toISOString(),
    version: 1,
  };

  // 1. Puter.js serverless KV set
  try {
    const puter = (typeof window !== 'undefined' ? (window as any).puter : null);
    if (puter && puter.kv && typeof puter.kv.set === 'function') {
      await puter.kv.set('user_gesture_rules', customRuleObject);
      console.log('[Puter.js KV] Synchronized user_gesture_rules successfully');
    }
  } catch (err) {
    console.warn('[Puter.js KV] Warning saving to puter.kv, fallback local store active:', err);
  }

  // 2. Persistent local storage mirror
  try {
    localStorage.setItem('user_gesture_rules', JSON.stringify(customRuleObject));
  } catch {}

  return customRuleObject;
}

/**
 * Loads the user custom gesture rules using native puter.kv.get('user_gesture_rules')
 * falling back gracefully to local storage.
 */
export async function loadUserGestureRules(): Promise<GestureTriggerProtocol | null> {
  // 1. Attempt puter.kv read
  try {
    const puter = (typeof window !== 'undefined' ? (window as any).puter : null);
    if (puter && puter.kv && typeof puter.kv.get === 'function') {
      const res = await puter.kv.get('user_gesture_rules');
      if (res && res.gesture_trigger_protocol) {
        localStorage.setItem('user_gesture_rules', JSON.stringify(res));
        return res.gesture_trigger_protocol;
      }
    }
  } catch (err) {
    console.warn('[Puter.js KV] Error reading from puter.kv:', err);
  }

  // 2. Fallback to local storage mirror
  try {
    const cached = localStorage.getItem('user_gesture_rules');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.gesture_trigger_protocol) {
        return parsed.gesture_trigger_protocol;
      }
    }
  } catch {}

  return null;
}
