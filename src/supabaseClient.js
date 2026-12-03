import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env?.VITE_SUPABASE_URL || 'https://ghjqqhunswpawsqjjulx.supabase.co';
const supabaseAnonKey =
  import.meta.env?.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdoanFxaHVuc3dwYXdzcWpqdWx4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM2MTU4NDksImV4cCI6MjEwOTE5MTg0OX0.iK1tqYlMHcxsYfVWtMNA_u9QGg_CPN0_pxsIsWjYvhg';
export const geminiApiKey =
  import.meta.env?.VITE_GEMINI_API_KEY ||
  'AQ.Ab8RN6KNUDVr_hqF5hHIeqhsFUfnrumc0q_BN-B-KWlhLfIoqQ';

export const isDbConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
