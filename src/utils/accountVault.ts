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

function getVaultTimestampMs(row: MchatMessage, parsed: MchatAccountVault): number {
  const createdMs = row.created_at ? new Date(row.created_at).getTime() : 0;
  const updatedMs = parsed?.updatedAt ? new Date(parsed.updatedAt).getTime() : 0;
  const safeCreated = Number.isNaN(createdMs) ? 0 : createdMs;
  const safeUpdated = Number.isNaN(updatedMs) ? 0 : updatedMs;
  return Math.max(safeCreated, safeUpdated);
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
    .limit(10);

  if (error || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  let bestVault: MchatAccountVault | null = null;
  let bestMs = -1;

  for (const row of data as MchatMessage[]) {
    try {
      const parsed = JSON.parse(String(row.secret_payload || ''));
      if (parsed && typeof parsed === 'object') {
        const vault = parsed as MchatAccountVault;
        const ts = getVaultTimestampMs(row, vault);
        if (ts >= bestMs) {
          bestMs = ts;
          bestVault = vault;
        }
      }
    } catch {
      // Ignore malformed vault entry
    }
  }

  return bestVault;
}

export function extractLatestVaultFromMessages(
  rows: MchatMessage[],
  userEmail: string
): MchatAccountVault | null {
  const cleanEmail = userEmail.trim().toLowerCase();
  let bestVault: MchatAccountVault | null = null;
  let bestMs = -1;

  for (const row of rows) {
    if (
      row.cover_message === VAULT_COVER_MARKER &&
      String(row.sender_email || '').trim().toLowerCase() === cleanEmail &&
      String(row.recipient_email || '').trim().toLowerCase() === cleanEmail
    ) {
      try {
        const parsed = JSON.parse(String(row.secret_payload || ''));
        if (parsed && typeof parsed === 'object') {
          const vault = parsed as MchatAccountVault;
          const ms = getVaultTimestampMs(row, vault);
          if (ms >= bestMs) {
            bestMs = ms;
            bestVault = vault;
          }
        }
      } catch {
        // Ignore malformed JSON
      }
    }
  }

  return bestVault;
}
