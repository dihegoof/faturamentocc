import { supabase } from "@/integrations/supabase/client";

/**
 * Preferências do usuário guardadas no banco (tabela user_preferences),
 * para valerem em qualquer computador. Toda preferência nova entra aqui.
 */
export interface UserPreferences {
  sound_enabled: boolean;
  history_days_per_page: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  sound_enabled: true,
  history_days_per_page: 5,
};

export const PREFERENCES_EVENT = "user-preferences-changed";

let cache: UserPreferences = { ...DEFAULT_PREFERENCES };
let loadedFor: string | null = null;
let loading: Promise<UserPreferences> | null = null;

function emit() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PREFERENCES_EVENT));
}

export function getPreferences(): UserPreferences {
  return cache;
}

export async function loadPreferences(): Promise<UserPreferences> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id ?? null;
  if (!userId) return cache;
  if (loadedFor === userId) return cache;
  if (loading) return loading;
  loading = (async () => {
    // A tabela ainda não está nos tipos gerados do Supabase.
    const { data, error } = await supabase
      .from("user_preferences" as never)
      .select("sound_enabled, history_days_per_page")
      .eq("user_id", userId)
      .maybeSingle();
    if (!error && data) {
      cache = { ...DEFAULT_PREFERENCES, ...(data as Partial<UserPreferences>) };
    }
    loadedFor = userId;
    loading = null;
    emit();
    return cache;
  })();
  return loading;
}

export async function savePreferences(patch: Partial<UserPreferences>): Promise<void> {
  cache = { ...cache, ...patch };
  emit();
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return;
  await supabase
    .from("user_preferences" as never)
    .upsert({ user_id: userId, ...cache, updated_at: new Date().toISOString() } as never, {
      onConflict: "user_id",
    });
}
