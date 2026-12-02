// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// 듀얼 모드 백엔드 어댑터: .env 키가 있으면 Supabase 실서비스 모드, 없으면 로컬 모드 자동 폴백

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthProvider, AuthUser } from '@/contracts/monetization';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

let supabaseClient: SupabaseClient | null = null;

export function isCloudBackendConfigured(): boolean {
  return SUPABASE_URL.length > 0 && SUPABASE_ANON_KEY.length > 0;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isCloudBackendConfigured()) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return supabaseClient;
}

export async function getCurrentAuthUser(): Promise<AuthUser | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getUser();
    if (!data.user) return null;
    const providerRaw = data.user.app_metadata?.provider;
    const provider: AuthProvider =
      providerRaw === 'apple' || providerRaw === 'google' ? providerRaw : 'email';
    return {
      id: data.user.id,
      email: data.user.email ?? null,
      displayName:
        (data.user.user_metadata?.full_name as string | undefined) ??
        data.user.email?.split('@')[0] ??
        'Dreamy User',
      provider,
    };
  } catch {
    return null;
  }
}

export async function signInWithOAuthProvider(
  provider: 'apple' | 'google',
): Promise<{ ok: boolean; mode: 'cloud' | 'local_demo'; user?: AuthUser; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    // 클라우드 키 미설정 시 로컬 데모 계정으로 로그인 흐름 미리보기
    return {
      ok: true,
      mode: 'local_demo',
      user: {
        id: `demo_${provider}`,
        email: `demo@${provider}.local`,
        displayName: provider === 'apple' ? 'Apple 데모 계정' : 'Google 데모 계정',
        provider,
      },
    };
  }
  const { error } = await client.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
  if (error) {
    return { ok: false, mode: 'cloud', error: error.message };
  }
  return { ok: true, mode: 'cloud' };
}

export async function signInWithEmailOtp(
  email: string,
): Promise<{ ok: boolean; mode: 'cloud' | 'local_demo'; user?: AuthUser; error?: string }> {
  const trimmed = email.trim();
  if (!trimmed || !trimmed.includes('@')) {
    return { ok: false, mode: isCloudBackendConfigured() ? 'cloud' : 'local_demo', error: 'INVALID_EMAIL' };
  }
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: true,
      mode: 'local_demo',
      user: {
        id: `demo_email_${Date.now()}`,
        email: trimmed,
        displayName: trimmed.split('@')[0] || 'Dreamy',
        provider: 'email',
      },
    };
  }
  const { error } = await client.auth.signInWithOtp({
    email: trimmed,
    options: { emailRedirectTo: window.location.origin + window.location.pathname },
  });
  if (error) {
    return { ok: false, mode: 'cloud', error: error.message };
  }
  return { ok: true, mode: 'cloud' };
}

export async function signOutBackend(): Promise<void> {
  const client = getSupabaseClient();
  if (client) {
    await client.auth.signOut().catch(() => {});
  }
}

export async function deleteAccountBackend(): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: true };
  }
  try {
    const { data, error } = await client.rpc('delete_my_account');
    if (error) return { ok: false, error: error.message };
    await client.auth.signOut().catch(() => {});
    return { ok: Boolean((data as { ok?: boolean } | null)?.ok ?? true) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'UNKNOWN' };
  }
}

export async function syncCloudUnlockSequential(
  episodeId: string,
): Promise<{ ok: boolean; coins?: number; unlockedIds?: string[]; error?: string } | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data: sessionData } = await client.auth.getSession();
  if (!sessionData.session) return null;

  const { data, error } = await client.rpc('unlock_episodes_sequential', {
    p_target_episode_id: episodeId,
  });
  if (error) return { ok: false, error: error.message };
  const payload = data as { ok?: boolean; coins?: number; unlocked_ids?: string[]; error?: string };
  return {
    ok: Boolean(payload?.ok),
    coins: payload?.coins,
    unlockedIds: payload?.unlocked_ids,
    error: payload?.error,
  };
}
