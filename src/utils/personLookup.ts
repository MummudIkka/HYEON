import { KnownPersonProfile } from '../types';

export interface PersonResolveResult {
  status: 'matched' | 'ambiguous' | 'not_found' | 'empty' | 'self';
  profile?: KnownPersonProfile;
  candidates: KnownPersonProfile[];
}

export function filterOtherProfiles(
  profiles: KnownPersonProfile[],
  myEmail: string,
  query: string
): KnownPersonProfile[] {
  const cleanMe = myEmail.trim().toLowerCase();
  const cleanQuery = query.trim().toLowerCase();
  const others = profiles.filter((p) => p.email.trim().toLowerCase() !== cleanMe);
  if (!cleanQuery) return others;

  return others.filter(
    (p) =>
      p.name.toLowerCase().includes(cleanQuery) ||
      p.email.split('@')[0].toLowerCase().includes(cleanQuery)
  );
}

export function isValidEmailAddress(value: string): boolean {
  const clean = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function resolvePersonInput(
  rawInput: string,
  profiles: KnownPersonProfile[],
  myEmail: string
): PersonResolveResult {
  const cleanMe = myEmail.trim().toLowerCase();
  const clean = rawInput.trim().toLowerCase();
  if (!clean) {
    return { status: 'empty', candidates: [] };
  }

  const others = profiles.filter((p) => p.email.trim().toLowerCase() !== cleanMe);

  if (clean === cleanMe) {
    return { status: 'self', candidates: [] };
  }

  // Direct email lookup (handled silently without displaying the email)
  const exactEmail = others.find((p) => p.email.trim().toLowerCase() === clean);
  if (exactEmail) {
    return { status: 'matched', profile: exactEmail, candidates: [exactEmail] };
  }

  // Exact name match (case-insensitive)
  const exactNameMatches = others.filter(
    (p) => p.name.trim().toLowerCase() === clean
  );
  if (exactNameMatches.length === 1) {
    return { status: 'matched', profile: exactNameMatches[0], candidates: exactNameMatches };
  }
  if (exactNameMatches.length > 1) {
    return { status: 'ambiguous', candidates: exactNameMatches };
  }

  // Partial name or handle match
  const partialMatches = others.filter(
    (p) =>
      p.name.trim().toLowerCase().includes(clean) ||
      p.email.split('@')[0].trim().toLowerCase() === clean
  );
  if (partialMatches.length === 1) {
    return { status: 'matched', profile: partialMatches[0], candidates: partialMatches };
  }
  if (partialMatches.length > 1) {
    return { status: 'ambiguous', candidates: partialMatches };
  }

  // Accept any valid email address directly
  if (isValidEmailAddress(clean)) {
    return {
      status: 'matched',
      profile: { email: clean, name: clean.split('@')[0] },
      candidates: [],
    };
  }

  return { status: 'not_found', candidates: [] };
}

export function buildLocalContactEmail(displayName: string): string {
  const slug = displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return `${slug || 'contact'}.${Date.now().toString(36)}@mchat.local`;
}
