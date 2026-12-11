import { supabase } from '../supabaseClient.js';
import { MchatAccountVault, MchatMessage } from '../types';

export const VAULT_COVER_MARKER = '__MCHAT_ACCOUNT_VAULT__';

export function isVaultMessage(msg: Pick<MchatMessage, 'cover_message'>): boolean {
  return msg?.cover_message === VAULT_COVER_MARKER;
}

export async function saveProfileWithApiKey(params: {
  email: string;
  username: string;
  password: string;
  geminiApiKey: string;
}): Promise<{ data: any; error: any }> {
  const { email, username, password, geminiApiKey } = params;

  // Attempt insert with gemini_api_key column if present on public.profiles
  const firstAttempt = await supabase
    .from('profiles')
    .insert([{ email, username, password, gemini_api_key: geminiApiKey }])
    .select()
    .single();

  if (!firstAttempt.error) {
    return firstAttempt;
  }

  const errMsg = String(firstAttempt.error?.message || '').toLowerCase();
  const isMissingColumnError =
    firstAttempt.error?.code === 'PGRST204' ||
    firstAttempt.error?.code === '42703' ||
    errMsg.includes('gemini_api_key') ||
    errMsg.includes('schema cache');

  if (!isMissingColumnError) {
    return firstAttempt;
  }

  // Fall back cleanly to base columns when public.profiles has (email, username, password)
  // while the Gemini API key is persisted in the account vault row below.
  return supabase
    .from('profiles')
    .insert([{ email, username, password }])
    .select()
    .single();
}

export async function persistAccountVault(
  userEmail: string,
  vault: MchatAccountVault
): Promise<{ error: any }> {
  const cleanEmail = userEmail.trim().toLowerCase();
  const payload: MchatAccountVault = {
    ...vault,
    updatedAt: vault.updatedAt || new Date().toISOString(),
  };

  const { error } = await supabase.from('messages').insert([
    {
      sender_email: cleanEmail,
      recipient_email: cleanEmail,
      cover_message: VAULT_COVER_MARKER,
      secret_payload: JSON.stringify(payload),
    },
  ]);

  return { error };
}

export async function fetchLatestAccountVault(
  userEmail: string
): Promise<MchatAccountVault | null> {
  const cleanEmail = userEmail.trim().toLowerCase();
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('sender_email', cleanEmail)
    .eq('recipient_email', cleanEmail)
    .eq('cover_message', VAULT_COVER_MARKER)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  try {
    const parsed = JSON.parse(String(data[0].secret_payload || ''));
    if (parsed && typeof parsed === 'object') {
      return parsed as MchatAccountVault;
    }
  } catch {
    // Ignore malformed vault entry
  }
  return null;
}

export function extractLatestVaultFromMessages(
  rows: MchatMessage[],
  userEmail: string
): MchatAccountVault | null {
  const cleanEmail = userEmail.trim().toLowerCase();
  let latest: MchatMessage | null = null;
  let latestMs = -1;

  for (const row of rows) {
    if (
      row.cover_message === VAULT_COVER_MARKER &&
      String(row.sender_email || '').trim().toLowerCase() === cleanEmail &&
      String(row.recipient_email || '').trim().toLowerCase() === cleanEmail
    ) {
      const ms = row.created_at ? new Date(row.created_at).getTime() : 0;
      if (ms >= latestMs) {
        latestMs = ms;
        latest = row;
      }
    }
  }

  if (!latest) return null;
  try {
    const parsed = JSON.parse(String(latest.secret_payload || ''));
    if (parsed && typeof parsed === 'object') {
      return parsed as MchatAccountVault;
    }
  } catch {
    // Ignore malformed JSON
  }
  return null;
}
