import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Returns the signed-in user's id, or null when signed out. A missing session
 * is just the signed-out state; any other auth error is a failure and throws,
 * so callers don't mistake it for "no data".
 */
export async function getCurrentUserId(
  supabase: Pick<SupabaseClient, "auth">,
): Promise<string | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") {
    throw new Error(error.message);
  }
  return data.user?.id ?? null;
}
