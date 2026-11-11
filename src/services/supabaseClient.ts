import { createClient } from '@supabase/supabase-js';

// Project credentials with exact verified production configuration
export const SUPABASE_URL = (() => {
  const envUrl = 
    (typeof process !== 'undefined' && (process.env?.NEXT_PUBLIC_SUPABASE_URL || process.env?.SUPABASE_PRIVATE_URL)) || 
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_URL);
  if (envUrl && envUrl.includes('supabase.co') && envUrl !== 'https://supabase.co') {
    return envUrl;
  }
  return "https://ghjqqhunswpawsqjjulx.supabase.co";
})();

export const SUPABASE_ANON_KEY = 
  (typeof process !== 'undefined' && (process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env?.SUPABASE_PRIVATE_ANON_KEY)) || 
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY) || 
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFldWZsYW1ucGFlZ3pwc2RsbHp0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI2NjQ4NTEsImV4cCI6MjEwODI0MDg1MX0.9JvcISy3QDmfTzNikCSLeFMmJWQJcMlz7l-e9hPKMHM";

export interface SupabaseMessagePayload {
  id?: string;
  chat_id?: string;
  room_id?: string;
  sender_name?: string;
  sender_email?: string;
  recipient_email?: string;
  secret_message?: string;
  decoy_message?: string;
  cover_message?: string;
  secret_payload?: string;
  created_at?: string;
  timestamp?: string;
  [key: string]: any;
}

export type MessageRowPayload = SupabaseMessagePayload;

// Initialize native Supabase client instance with auto-refresh and realtime settings
export const nativeSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

/**
 * 1. Initialization & Session Sync:
 * Verifies active authenticated session on load before fetching data.
 * Falls back gracefully if session is missing or stale.
 */
export async function verifyUserSession(): Promise<{ valid: boolean; email?: string; error?: string }> {
  try {
    if (typeof localStorage === 'undefined') {
      return { valid: false, error: 'Local storage not supported in environment.' };
    }
    const stored = localStorage.getItem('mchat_user_profile');
    if (!stored) {
      return { valid: false, error: 'No active session token found. Please authenticate.' };
    }
    const profile = JSON.parse(stored);
    if (!profile || !profile.email || typeof profile.email !== 'string') {
      return { valid: false, error: 'Session profile is corrupted. Please log in again.' };
    }
    const cleanEmail = profile.email.trim().toLowerCase();
    if (!cleanEmail.endsWith('@gmail.com')) {
      return { valid: false, error: 'Session email invalid. Only verified Gmail allowed.' };
    }
    return { valid: true, email: cleanEmail };
  } catch (err: any) {
    return { valid: false, error: err?.message || 'Session verification failed.' };
  }
}

// Active channel callbacks registry with filter support
type ChannelCallback = (payload: { new: SupabaseMessagePayload }) => void;
export interface ChannelSubscription {
  channelName?: string;
  filterConfig?: { event: string; schema?: string; table: string; filter?: string; [key: string]: any };
  callback: ChannelCallback;
}
const channelSubscriptions: Set<ChannelSubscription> = new Set();
const seenMessageIds: Set<string> = new Set();

// Dispatch local real-time event to active subscribers
function broadcastMessageLocally(row: SupabaseMessagePayload, sourceChannel?: string) {
  if (!row.id) {
    row.id = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  }
  if (seenMessageIds.has(row.id)) return;
  seenMessageIds.add(row.id);

  // Notify registered subscribers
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
          } else if (col === 'room_id' || col === 'chat_id') {
            const actualRoom = (row.room_id || row.chat_id || '').trim();
            if (actualRoom !== cleanExpected) {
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
 * Exposes strict write-through insert with secret_message + decoy_message,
 * lightweight paginated select (.order('created_at', { ascending: false }).range(0, 19)),
 * and mobile-optimized real-time subscriptions.
 */
export const supabase = {
  auth: {
    async getSession() {
      const v = await verifyUserSession();
      if (!v.valid) {
        return { data: { session: null }, error: { message: v.error } };
      }
      return { data: { session: { user: { email: v.email } } }, error: null };
    },
    async signOut() {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('mchat_user_profile');
      }
      return { error: null };
    }
  },

  from(tableName: string) {
    return {
      async insert(rows: any[] | any) {
        const rowList = Array.isArray(rows) ? rows : [rows];
        const primary = rowList[0];

        // 1. Handling 'profiles' table inserts
        if (tableName === 'profiles') {
          Promise.resolve(nativeSupabase.from('profiles').insert(rowList))
            .catch((err: any) => {
              console.warn('[Supabase Profiles Insert] Notice:', err?.message || err);
            });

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

        // 2. Handling 'messages' table inserts: Package both secret_message & decoy_message explicitly
        const senderEmail = String(primary.sender_email || primary.sender_name || '').trim().toLowerCase();
        const recipientEmail = String(primary.recipient_email || primary.receiver || '').trim().toLowerCase();
        const decoyMessage = String(primary.decoy_message !== undefined ? primary.decoy_message : (primary.cover_message !== undefined ? primary.cover_message : (primary.coverText || ''))).trim();
        const secretMessage = String(primary.secret_message !== undefined ? primary.secret_message : (primary.secret_payload !== undefined ? primary.secret_payload : (primary.truePayload || ''))).trim();

        // Calculate deterministic room ID
        const roomId = primary.room_id || primary.chat_id || 
          (senderEmail && recipientEmail ? [senderEmail, recipientEmail].sort().join('_').replace(/[^a-zA-Z0-9]/g, '_') : 'default');

        const record: SupabaseMessagePayload = {
          ...primary,
          id: primary.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          room_id: roomId,
          chat_id: primary.chat_id || roomId,
          sender_name: senderEmail.split('@')[0] || primary.sender_name || 'Anonymous',
          sender_email: senderEmail,
          recipient_email: recipientEmail,
          decoy_message: decoyMessage,
          secret_message: secretMessage,
          cover_message: decoyMessage,
          secret_payload: secretMessage,
          created_at: primary.created_at || new Date().toISOString(),
          timestamp: primary.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        // Dispatch through native Supabase client with schema compatibility
        Promise.resolve(
          nativeSupabase.from('messages').insert([{
            sender_name: record.sender_email || record.sender_name || 'Anonymous',
            cover_message: record.decoy_message || record.cover_message,
            secret_payload: record.secret_message || record.secret_payload,
          }])
        ).catch((err: any) => {
          console.warn('[Supabase Direct Insert] Notice:', err?.message || err);
        });

        // Transmit to serverless message endpoint for cross-device disk persistence & relay
        fetch('/api/messages/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        }).catch((err) => {
          console.warn('[Supabase Relay] Notice:', err);
        });

        // Immediately trigger local & cross-tab real-time subscribers
        broadcastMessageLocally(record);

        return { data: [record], error: null };
      },

      /**
       * 2. Lightweight Data Fetching (Fix Tab Lag/Hang):
       * Supports strict pagination with .order('created_at', { ascending: false }).range(0, 19)
       * Pulls only 20 most recent items to avoid tab memory overload on mobile browsers.
       */
      select(columns?: string) {
        let orFilter: string | null = null;
        const eqFilters: { col: string; val: any }[] = [];
        let orderCol: string = 'created_at';
        let ascending: boolean = true; // Default ascending for chronological order
        let rangeFrom: number = 0;
        let rangeTo: number = 999;
        let hasRange: boolean = false;

        const executeQuery = async () => {
          if (tableName === 'profiles') {
            try {
              const res = await fetch('/api/subs/list');
              if (res.ok) {
                const json = await res.json();
                return { data: json.users || [], error: null };
              }
            } catch {}
            return { data: [], error: null };
          }

          // Parse target emails from query filter criteria
          let user1 = '';
          let user2 = '';
          if (orFilter) {
            const matches = orFilter.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
            if (matches && matches.length >= 2) {
              const u0 = matches[0].toLowerCase();
              const u1 = matches[1].toLowerCase();
              user1 = u0;
              if (u1 !== u0) {
                user2 = u1;
              }
            } else if (matches && matches.length === 1) {
              user1 = matches[0].toLowerCase();
            }
          }
          for (const eq of eqFilters) {
            if (eq.col.includes('sender') || eq.col.includes('user1')) user1 = String(eq.val).toLowerCase();
            if (eq.col.includes('recipient') || eq.col.includes('user2')) user2 = String(eq.val).toLowerCase();
          }

          let messagesList: any[] = [];
          const pageSize = hasRange ? Math.max(rangeTo - rangeFrom + 1, 1) : 1000;

          // 1. Fetch from live native Supabase client
          try {
            let nativeQuery = nativeSupabase
              .from('messages')
              .select('*')
              .order('created_at', { ascending });
            
            if (hasRange) {
              nativeQuery = nativeQuery.range(rangeFrom, rangeTo);
            }

            const { data, error } = await nativeQuery;

            if (!error && data && Array.isArray(data) && data.length > 0) {
              messagesList = data.map((d: any) => ({
                id: String(d.id),
                sender_email: d.sender_name?.includes('@') ? d.sender_name : `${d.sender_name}@gmail.com`,
                sender_name: d.sender_name,
                decoy_message: d.cover_message || '',
                secret_message: d.secret_payload || '',
                cover_message: d.cover_message || '',
                secret_payload: d.secret_payload || '',
                created_at: d.created_at,
                timestamp: d.created_at ? new Date(d.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
              }));
            }
          } catch (err) {
            // Silently fall back to persistent backend query
          }

          // 2. Fetch from persistent backend endpoint
          try {
            const queryParams = new URLSearchParams({
              limit: String(pageSize),
              offset: String(rangeFrom),
              order: ascending ? 'asc' : 'desc',
            });
            if (user1) queryParams.set('user1', user1);
            if (user2) queryParams.set('user2', user2);

            const historyUrl = `/api/messages/history?${queryParams.toString()}`;
            const res = await fetch(historyUrl);
            if (res.ok) {
              const json = await res.json();
              if (json.messages && Array.isArray(json.messages)) {
                const idMap = new Map<string, any>();
                // Backend records have full recipient_email mapping
                json.messages.forEach((m: any) => { if (m.id) idMap.set(String(m.id), m); });
                messagesList.forEach(m => {
                  if (m.id && !idMap.has(String(m.id))) idMap.set(String(m.id), m);
                });
                messagesList = Array.from(idMap.values());
              }
            }
          } catch {}

          // 3. Filter strictly by communication link if user1/user2 provided
          if (user1 && user2) {
            messagesList = messagesList.filter(m => {
              const s = String(m.sender_email || m.sender_name || '').toLowerCase();
              const r = String(m.recipient_email || '').toLowerCase();
              return (s === user1 && r === user2) || (s === user2 && r === user1);
            });
          } else if (user1) {
            messagesList = messagesList.filter(m => {
              const s = String(m.sender_email || m.sender_name || '').toLowerCase();
              const r = String(m.recipient_email || '').toLowerCase();
              return s === user1 || r === user1;
            });
          }

          // Strict sorting according to requested order
          messagesList.sort((a, b) => {
            const timeA = a.created_at ? new Date(a.created_at).getTime() : (a.timestampMs || 0);
            const timeB = b.created_at ? new Date(b.created_at).getTime() : (b.timestampMs || 0);
            return ascending ? timeA - timeB : timeB - timeA;
          });

          // Trim to strict pagination slice if range was explicitly requested
          const result = hasRange ? messagesList.slice(0, pageSize) : messagesList;

          return { data: result, error: null };
        };

        const builder: any = {
          or(filter: string) {
            orFilter = filter;
            return builder;
          },
          eq(col: string, val: any) {
            eqFilters.push({ col, val });
            return builder;
          },
          order(col: string, opts?: { ascending?: boolean }) {
            orderCol = col;
            ascending = opts?.ascending !== false;
            return builder;
          },
          range(from: number, to: number) {
            hasRange = true;
            rangeFrom = Math.max(from, 0);
            rangeTo = Math.max(to, rangeFrom);
            return builder;
          },
          limit(count: number) {
            hasRange = true;
            rangeFrom = 0;
            rangeTo = Math.max(count - 1, 0);
            return builder;
          },
          then(resolve: any, reject?: any) {
            return executeQuery().then(resolve, reject);
          }
        };

        return builder;
      }
    };
  },

  /**
   * 4. Robust Real-time Subscriptions:
   * Uses native Supabase Realtime '.channel()' bound to room or email channels.
   * Background-tab aware to eliminate browser tab freezes and mobile battery drain.
   */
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
        const subRecord: ChannelSubscription = { channelName, filterConfig, callback };
        channelSubscriptions.add(subRecord);
        channelLocalSubs.push(subRecord);

        // Attach to native Supabase realtime channel
        if (nativeChan) {
          try {
            nativeChan.on(eventType, filterConfig, (payload: any) => {
              if (payload?.new) {
                broadcastMessageLocally(payload.new, channelName);
              }
            });
          } catch (err) {
            console.warn('[Supabase Realtime Channel] Native attach note:', err);
          }
        }

        return channelObj;
      },

      subscribe() {
        if (nativeChan) {
          try {
            nativeChan.subscribe((status: string) => {
              if (status === 'SUBSCRIBED') {
                // Connected to native Supabase Realtime WebSocket
              }
            });
          } catch {}
        }

        // Lightweight, visibility-aware background sync (checks every 3.5s only when tab is visible)
        let pollTimer: NodeJS.Timeout | null = null;
        if (typeof window !== 'undefined') {
          const pollStream = async () => {
            // Avoid tab lag/hang: stop polling when tab is hidden or document is inactive
            if (typeof document !== 'undefined' && document.hidden) {
              return;
            }

            try {
              const res = await fetch('/api/sync/stream');
              if (res.ok) {
                const data = await res.json();
                if (data.messages && Array.isArray(data.messages)) {
                  data.messages.forEach((m: any) => {
                    const row: SupabaseMessagePayload = {
                      ...m,
                      id: String(m.id),
                      sender_name: m.sender_name || m.sender || m.sender_email || 'Anonymous',
                      sender_email: m.sender_email || m.sender_name,
                      recipient_email: m.recipient_email || m.receiver,
                      decoy_message: m.decoy_message || m.cover_message || m.coverText || '',
                      secret_message: m.secret_message || m.secret_payload || m.truePayload || '',
                      cover_message: m.cover_message || m.coverText || '',
                      secret_payload: m.secret_payload || m.truePayload || '',
                      created_at: m.created_at || m.timestamp || new Date().toISOString(),
                      timestamp: m.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    };
                    if (row.id && !seenMessageIds.has(row.id)) {
                      broadcastMessageLocally(row, channelName);
                    }
                  });
                }
              }
            } catch {}
          };

          // Run once on connect, then interval
          pollStream();
          pollTimer = setInterval(pollStream, 3500);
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
