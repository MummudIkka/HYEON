import { MchatMessage } from '../types';

export interface GroupEnvelopeMeta {
  id: string;
  name: string;
  members: string[];
  msgId: string;
}

export interface DecodedStoredMessage {
  secretText: string;
  hasHiddenPayload: boolean;
  group: GroupEnvelopeMeta | null;
}

const GROUP_DOMAIN = '@group.hyeon.local';

export function isGroupChatId(id?: string | null): boolean {
  return Boolean(id && id.trim().toLowerCase().endsWith(GROUP_DOMAIN));
}

export function buildGroupChatId(groupName: string): string {
  const slug = groupName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 24) || 'room';
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `grp.${slug}.${ts}${rand}${GROUP_DOMAIN}`;
}

export function normalizeGroupMembers(members: string[], includeEmail?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw?: string) => {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean || !clean.includes('@') || isGroupChatId(clean) || seen.has(clean)) return;
    seen.add(clean);
    out.push(clean);
  };
  if (includeEmail) push(includeEmail);
  for (const m of members) push(m);
  return out;
}

export function serializeGroupPayload(
  secretText: string,
  group: { id: string; name: string; members: string[]; msgId?: string }
): string {
  const msgId =
    group.msgId || `g-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return JSON.stringify({
    __hyeonGroup: {
      id: group.id.trim().toLowerCase(),
      name: group.name.trim() || 'Group Chat',
      members: normalizeGroupMembers(group.members),
      msgId,
    },
    text: secretText,
  });
}

export function parseStoredPayload(
  msg: Pick<MchatMessage, 'cover_message' | 'secret_payload'>
): DecodedStoredMessage {
  const rawSecret = typeof msg.secret_payload === 'string' ? msg.secret_payload : '';
  const coverText = typeof msg.cover_message === 'string' ? msg.cover_message : '';

  if (rawSecret.startsWith('{"__hyeonGroup"')) {
    try {
      const parsed = JSON.parse(rawSecret);
      const g = parsed?.__hyeonGroup;
      if (g && typeof g.id === 'string' && isGroupChatId(g.id)) {
        const text = typeof parsed.text === 'string' ? parsed.text : '';
        return {
          secretText: text,
          hasHiddenPayload: Boolean(text && text !== coverText),
          group: {
            id: g.id.trim().toLowerCase(),
            name: typeof g.name === 'string' && g.name.trim() ? g.name.trim() : 'Group Chat',
            members: Array.isArray(g.members) ? normalizeGroupMembers(g.members) : [],
            msgId: typeof g.msgId === 'string' ? g.msgId : '',
          },
        };
      }
    } catch {
      // Fall through to plain secret text if malformed
    }
  }

  return {
    secretText: rawSecret,
    hasHiddenPayload: Boolean(rawSecret && rawSecret !== coverText),
    group: null,
  };
}
