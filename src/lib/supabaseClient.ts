import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const PLACEHOLDER_URL = 'GANTI_DENGAN_SUPABASE_URL';
const PLACEHOLDER_KEY = 'GANTI_DENGAN_SUPABASE_ANON_KEY';

function cleanEnvValue(raw: unknown, placeholder: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/^['"]|['"]$/g, '').trim();
  if (!trimmed || trimmed === placeholder) return '';
  return trimmed;
}

/**
 * Normalisasi URL Supabase agar selalu berupa root origin
 * (misal: https://<project-ref>.supabase.co), menghapus spasi,
 * slash berlebih, serta path /rest/v1 atau /auth/v1 yang terbawa.
 */
export function normalizeSupabaseUrl(raw: string): string {
  if (!raw) return '';
  const stripped = raw
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\/(rest|auth|storage|realtime|functions)\/v1.*$/i, '')
    .replace(/\/+$/, '');

  try {
    const parsed = new URL(stripped);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

const rawUrl = cleanEnvValue(import.meta.env.VITE_SUPABASE_URL, PLACEHOLDER_URL);
const rawAnonKey = cleanEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY, PLACEHOLDER_KEY);
const normalizedUrl = normalizeSupabaseUrl(rawUrl);

export const supabaseConfigError: string | null = (() => {
  if (!rawUrl && !rawAnonKey) {
    return null;
  }
  if (!rawUrl) {
    return 'VITE_SUPABASE_URL masih kosong. Isi dengan URL root proyek Supabase Anda (contoh: https://<project-ref>.supabase.co).';
  }
  if (!normalizedUrl) {
    return 'Format VITE_SUPABASE_URL tidak valid. Gunakan URL root proyek Supabase (contoh: https://<project-ref>.supabase.co).';
  }
  if (!rawAnonKey) {
    return 'VITE_SUPABASE_ANON_KEY masih kosong. Isi dengan kunci publik anon/publishable Supabase Anda.';
  }
  return null;
})();

export const isSupabaseConfigured = Boolean(normalizedUrl && rawAnonKey && !supabaseConfigError);

let client: SupabaseClient | null = null;

if (isSupabaseConfigured) {
  client = createClient(normalizedUrl, rawAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export const supabase = client;
export const supabaseClient = client;
