import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProfileLog } from "@/components/profile/logs-grid";
import { computeStats, type StatsLog } from "./utils";

export const PROFILE_LOGS_LIMIT = 60;
const STATS_PAGE_SIZE = 1000;

// Supabase caps how many rows one request returns, so page until every log is
// counted instead of trusting a single response to be complete.
async function fetchStatsLogs(
  supabase: SupabaseClient,
  userId: string,
): Promise<StatsLog[]> {
  const all: StatsLog[] = [];

  for (;;) {
    const { data, error, count } = await supabase
      .from("logs")
      .select("rating, shelves", { count: "exact" })
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(all.length, all.length + STATS_PAGE_SIZE - 1);

    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return all;

    all.push(...(data as StatsLog[]));
    if (all.length >= (count ?? 0)) return all;
  }
}

/** Null means there is no such profile; a failed query throws. */
export async function getProfileData(
  supabase: SupabaseClient,
  username: string,
) {
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, username")
    .eq("username", username)
    .maybeSingle();

  if (profileError) throw new Error(profileError.message);
  if (!profile) return null;

  const [logsResult, statsLogs] = await Promise.all([
    supabase
      .from("logs")
      .select(
        "id, album_name, artist_name, cover_url, rating, shelves, created_at",
      )
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(PROFILE_LOGS_LIMIT),
    fetchStatsLogs(supabase, profile.id as string),
  ]);

  if (logsResult.error) throw new Error(logsResult.error.message);

  return {
    profile: profile as { id: string; username: string },
    logs: (logsResult.data ?? []) as ProfileLog[],
    stats: computeStats(statsLogs),
  };
}
