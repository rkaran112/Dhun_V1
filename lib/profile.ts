import type { SupabaseClient } from "@supabase/supabase-js";
import { defaultUsername, usernameSchema } from "@/lib/validation/profile";

const UNIQUE_VIOLATION = "23505";

/**
 * Makes sure the signed-in user has a profile and returns its username.
 * An existing username is never touched, since the user may have chosen it.
 */
export async function syncProfile(
  supabase: SupabaseClient,
  userId: string,
  avatarUrl: string | null,
): Promise<string> {
  const { data: existing, error: readError } = await supabase
    .from("profiles")
    .select("username, avatar_url")
    .eq("id", userId)
    .maybeSingle();

  if (readError) throw new Error(readError.message);

  if (existing) {
    if (existing.avatar_url !== avatarUrl) {
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("id", userId);
      // A stale avatar is no reason to hide the user's profile from them.
      if (error) console.error("Error updating avatar", error.message);
    }
    return existing.username as string;
  }

  const username = defaultUsername(userId);
  const { error } = await supabase
    .from("profiles")
    .upsert(
      { id: userId, username, avatar_url: avatarUrl },
      // Another tab may have created the profile since the read above.
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (error) throw new Error(error.message);
  return username;
}

/** Saves a new username and returns it as stored. Throws on failure. */
export async function updateUsername(
  supabase: SupabaseClient,
  userId: string,
  rawUsername: string,
): Promise<string> {
  const username = usernameSchema.parse(rawUsername);

  const { data, error } = await supabase
    .from("profiles")
    .update({ username })
    .eq("id", userId)
    .select("username")
    .maybeSingle();

  if (error) {
    throw new Error(
      error.code === UNIQUE_VIOLATION
        ? "That username is already taken."
        : error.message,
    );
  }
  // An update that matches no row succeeds without changing anything.
  if (!data) throw new Error("Your profile could not be found.");

  return data.username as string;
}
