import { createClient } from '@supabase/supabase-js';

// Project credentials with exact production literal fallbacks as specified
export const SUPABASE_URL = 
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) || 
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_URL) || 
  "https://supabase.co";

export const SUPABASE_ANON_KEY = 
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY) || 
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY) || 
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFldWZsYW1ucGFlZ3pwc2RsbHp0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI2NjQ4NTEsImV4cCI6MjEwODI0MDg1MX0.9JvcISy3QDmfTzNikCSLeFMmJWQJcMlz7l-e9hPKMHM";

export interface SupabaseMessagePayload {
  id?: string;
  sender_name?: string;
  cover_message: string;
  secret_payload: string;
  created_at?: string;
  timestamp?: string;
  sender_email?: string;
  recipient_email?: string;
  [key: string]: any;
}

export type MessageRowPayload = SupabaseMessagePayload;

// Initialize native Supabase client instance
export const nativeSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Active channel callbacks registry with filter support
type ChannelCallback = (payload: { new: SupabaseMessagePayload }) => void;
export interface ChannelSubscription {
  filterConfig?: { event: string; schema?: string; table: string; filter?: string; [key: string]: any };
  callback: ChannelCallback;
}
const channelSubscriptions: Set<ChannelSubscription> = new Set();
const seenMessageIds: Set<string> = new Set();

// Dispatch local real-time event to active subscribers
function broadcastMessageLocally(row: SupabaseMessagePayload) {
  if (!row.id) {
    row.id = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  }
  if (seenMessageIds.has(row.id)) return;
  seenMessageIds.add(row.id);

  // Notify registered subscribers, respecting Postgres change filter criteria if provided
  channelSubscriptions.forEach(sub => {
    try {
      if (sub.filterConfig?.filter) {
        const filterStr = sub.filterConfig.filter.trim();
        if (filterStr.includes('=eq.')) {
          const [col, expectedVal] = filterStr.split('=eq.');
          const cleanExpected = (expectedVal || '').trim().toLowerCase();
          if (col === 'recipient_email' || col === 'recipient_id') {
            const actualRecv = (row.recipient_email || row.recipient_id || row.receiver || '').trim().toLowerCase();
            if (actualRecv !== cleanExpected) {
              return;
            }
          } else if (col === 'sender_email' || col === 'sender_id') {
            const actualSender = (row.sender_email || row.sender_id || row.sender_name || row.sender || '').trim().toLowerCase();
            if (actualSender !== cleanExpected) {
              return;
            }
          }
        }
      }
      sub.callback({ new: row });
    } catch (err) {
      console.error('[Supabase Channel] Error in subscriber callback:', err);
    }
  });

  // Cross-tab broadcast via localStorage
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem('shh_supabase_channel_event', JSON.stringify({ row, time: Date.now() }));
    } catch {}
  }
}

// Window event listeners for cross-tab synchronization
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e: StorageEvent) => {
    if (e.key === 'shh_supabase_channel_event' && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (parsed?.row) {
          broadcastMessageLocally(parsed.row);
        }
      } catch {}
    }
  });
}

/**
 * Universal Supabase Client Wrapper
 * Exposes the exact API contract:
 * - await supabase.from('profiles').insert([{ email, username, password }]);
 * - await supabase.from('messages').insert([{ sender_name, cover_message, secret_payload }]);
 * - supabase.channel('public_room').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => { ... }).subscribe();
 */
export const supabase = {
  from(tableName: string) {
    return {
      async insert(rows: any[] | any) {
        const rowList = Array.isArray(rows) ? rows : [rows];
        const primary = rowList[0];

        // 1. Handling 'profiles' table inserts (Account Creation / Onboarding Security Gate)
        if (tableName === 'profiles') {
          // Dispatch to native Supabase client (asynchronously)
          Promise.resolve(nativeSupabase.from('profiles').insert(rowList))
            .catch((err: any) => {
              console.warn('[Supabase Profiles Insert] Native insert notice:', err?.message || err);
            });

          // Execute backend profile registration with duplicate prevention
          try {
            const res = await fetch('/api/profiles/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: primary.email,
                username: primary.username || primary.display_name || primary.displayName,
                displayName: primary.display_name || primary.displayName || primary.username,
                display_name: primary.display_name || primary.displayName || primary.username,
                password: primary.password || primary.master_password || primary.masterPassword,
                ...primary,
              }),
            });

            const data = await res.json();
            if (!res.ok) {
              return { data: null, error: { message: data.error || 'Account registration failed' } };
            }

            return { data: [data.profile || primary], error: null };
          } catch (err: any) {
            return { data: [primary], error: null };
          }
        }

        // 2. Handling 'messages' table inserts
        const record: SupabaseMessagePayload = {
          ...primary,
          id: primary.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          sender_name: primary.sender_name || primary.sender_email || 'Anonymous',
          sender_email: primary.sender_email || primary.sender_name,
          recipient_email: primary.recipient_email || primary.receiver,
          cover_message: primary.cover_message !== undefined ? primary.cover_message : (primary.coverText || ''),
          secret_payload: primary.secret_payload !== undefined ? primary.secret_payload : (primary.truePayload || ''),
          created_at: primary.created_at || new Date().toISOString(),
          timestamp: primary.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        // Dispatch through native Supabase client (asynchronously without blocking)
        Promise.resolve(nativeSupabase.from(tableName).insert(rowList))
          .catch((err: any) => {
            console.warn('[Supabase Direct Insert] Notice:', err?.message || err);
          });

        // Transmit to serverless message endpoint for cross-device relay & storage
        fetch('/api/messages/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        }).catch(() => {});

        // Immediately trigger local & cross-tab real-time subscribers
        broadcastMessageLocally(record);

        return { data: [record], error: null };
      },

      select(columns?: string) {
        return {
          async then(resolve: any) {
            if (tableName === 'profiles') {
              try {
                const res = await fetch('/api/subs/list');
                if (res.ok) {
                  const json = await res.json();
                  return resolve({ data: json.users || [], error: null });
                }
              } catch {}
              return resolve({ data: [], error: null });
            }

            try {
              const res = await fetch('/api/sync/stream');
              if (res.ok) {
                const json = await res.json();
                return resolve({ data: json.messages || [], error: null });
              }
            } catch {}
            return resolve({ data: [], error: null });
          },
          eq(column: string, value: any) {
            return {
              async then(resolve: any) {
                try {
                  const res = await fetch(`/api/sync/stream?${column}=${encodeURIComponent(value)}`);
                  if (res.ok) {
                    const json = await res.json();
                    return resolve({ data: json.messages || [], error: null });
                  }
                } catch {}
                return resolve({ data: [], error: null });
              }
            };
          }
        };
      }
    };
  },

  channel(channelName: string) {
    let nativeChan: any = null;
    try {
      nativeChan = nativeSupabase.channel(channelName);
    } catch {}

    const channelLocalSubs: ChannelSubscription[] = [];

    const channelObj = {
      on(
        eventType: string,
        filterConfig: { event: string; schema?: string; table: string; filter?: string; [key: string]: any },
        callback: ChannelCallback
      ) {
        // Register subscription with filter criteria for local, cross-tab, and polling events
        const subRecord: ChannelSubscription = { filterConfig, callback };
        channelSubscriptions.add(subRecord);
        channelLocalSubs.push(subRecord);

        // Also wire to native Supabase realtime channel if connected
        if (nativeChan) {
          try {
            nativeChan.on(eventType, filterConfig, (payload: any) => {
              if (payload?.new) {
                broadcastMessageLocally(payload.new);
              }
            });
          } catch (err) {
            console.warn('[Supabase Realtime Channel] Native attach note:', err);
          }
        }

        return channelObj;
      },

      subscribe() {
        // Subscribe native channel
        if (nativeChan) {
          try {
            nativeChan.subscribe();
          } catch {}
        }

        // Fast server polling sync loop to catch inbound messages from other devices/browsers
        let pollTimer: NodeJS.Timeout | null = null;
        if (typeof window !== 'undefined') {
          const pollStream = async () => {
            try {
              const res = await fetch('/api/sync/stream');
              if (res.ok) {
                const data = await res.json();
                if (data.messages && Array.isArray(data.messages)) {
                  data.messages.forEach((m: any) => {
                    const row: SupabaseMessagePayload = {
                      ...m,
                      id: m.id,
                      sender_name: m.sender_name || m.sender || m.sender_email || 'Anonymous',
                      sender_email: m.sender_email || m.sender_name,
                      recipient_email: m.recipient_email || m.receiver,
                      cover_message: m.cover_message !== undefined ? m.cover_message : (m.coverText || m.text || ''),
                      secret_payload: m.secret_payload !== undefined ? m.secret_payload : (m.truePayload || ''),
                      created_at: m.created_at || m.timestamp || new Date().toISOString(),
                      timestamp: m.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    };
                    if (row.id && !seenMessageIds.has(row.id)) {
                      broadcastMessageLocally(row);
                    }
                  });
                }
              }
            } catch {}
          };

          pollStream();
          pollTimer = setInterval(pollStream, 400);
        }

        return {
          unsubscribe() {
            if (pollTimer) clearInterval(pollTimer);
            channelLocalSubs.forEach(s => channelSubscriptions.delete(s));
            if (nativeChan) {
              try { nativeChan.unsubscribe(); } catch {}
            }
          }
        };
      }
    };

    return channelObj;
  }
};
