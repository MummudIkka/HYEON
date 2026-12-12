export interface MchatUser {
  id?: string | number;
  email: string;
  username?: string;
  display_name?: string;
  gemini_api_key?: string;
  created_at?: string;
}

export interface MchatMessage {
  id: string | number;
  sender_email: string;
  recipient_email: string;
  cover_message: string;
  secret_payload: string;
  created_at?: string;
}

export interface KnownPersonProfile {
  email: string;
  name: string;
}

export interface MchatContact {
  email: string;
  displayName: string;
  lastCoverMessage: string;
  lastTimestamp: string;
  lastCreatedAtMs: number;
  isGroup?: boolean;
  groupMembers?: string[];
}

export type RevealTriggerType =
  | 'multi_click'
  | 'double_click'
  | 'like_reaction'
  | 'long_press'
  | 'timestamp_click';

export interface RevealRuleConfig {
  prompt: string;
  triggerType: RevealTriggerType;
  requiredCount: number;
  holdMs: number;
  revealDurationMs: number;
  likeIcon: 'heart' | 'thumbsup';
  summary: string;
}

export const DEFAULT_REVEAL_RULE: RevealRuleConfig = {
  prompt: 'Tap any message once to reveal secret for 6 seconds',
  triggerType: 'multi_click',
  requiredCount: 1,
  holdMs: 1200,
  revealDurationMs: 6000,
  likeIcon: 'heart',
  summary: 'Tap any bubble to reveal secret for 6s',
};

export type ControlsRevealTriggerType =
  | 'always_visible'
  | 'brand_multi_click'
  | 'brand_long_press'
  | 'header_double_click'
  | 'keyboard_shortcut'
  | 'secret_keyword';

export interface ControlsHideRuleConfig {
  prompt: string;
  hiddenByDefault: boolean;
  triggerType: ControlsRevealTriggerType;
  requiredCount: number;
  holdMs: number;
  shortcutKey: string;
  secretPhrase: string;
  summary: string;
}

export const DEFAULT_CONTROLS_HIDE_RULE: ControlsHideRuleConfig = {
  prompt: 'Keep Reveal Rule and Security Camouflage buttons visible',
  hiddenByDefault: false,
  triggerType: 'always_visible',
  requiredCount: 3,
  holdMs: 1200,
  shortcutKey: 'h',
  secretPhrase: '/controls',
  summary: 'Buttons visible in header',
};

export type MchatUiMode = 'normal' | 'drift';

export type DriftDecayHours = 1 | 6 | 24;

export interface DriftBranchNote {
  id: string;
  parentMessageId: string;
  author: string;
  authorEmail?: string;
  text: string;
  coverText?: string;
  secretPayload?: string;
  createdAt: string;
}

export type ChatToneStyle = 'casual' | 'professional';

export interface ChatMaskingConfig {
  enabled: boolean;
  displayName?: string;
  presetId?: string;
  presetLabel?: string;
  personaPrompt: string;
  toneStyle?: ChatToneStyle;
  ageProfile?: string;
  regionHint?: string;
  isGroup?: boolean;
  groupMembers?: string[];
  updatedAt?: string;
}

export interface MchatAccountVault {
  geminiApiKey?: string;
  uiMode?: MchatUiMode;
  revealRule?: RevealRuleConfig;
  controlsHideRule?: ControlsHideRuleConfig;
  camouflagePrompt?: string;
  camouflageHtml?: string;
  camouflageActive?: boolean;
  chatMaskingConfigs?: Record<string, ChatMaskingConfig>;
  updatedAt?: string;
}
