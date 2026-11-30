"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "@/lib/supabase/client";
import { describeMutationError } from "@/lib/http";

type FollowButtonProps = {
  profileId: string;
};

export function FollowButton({ profileId }: FollowButtonProps) {
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;

    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id ?? null;
      if (cancelled || !uid) return;
      setViewerId(uid);
      const { data: row } = await supabase
        .from("follows")
        .select("followed_id")
        .eq("follower_id", uid)
        .eq("followed_id", profileId)
        .maybeSingle();
      if (!cancelled) setFollowing(!!row);
    })();

    return () => {
      cancelled = true;
    };
  }, [profileId]);

  // Hidden when signed out or when viewing your own profile.
  if (!viewerId || viewerId === profileId) return null;

  async function toggle() {
    const supabase = getSupabaseClient();
    if (!supabase || !viewerId) return;
    setBusy(true);
    setError(null);
    try {
      const query = following
        ? supabase
            .from("follows")
            .delete()
            .eq("follower_id", viewerId)
            .eq("followed_id", profileId)
        : supabase
            .from("follows")
            .insert({ follower_id: viewerId, followed_id: profileId });
      const { error: dbError } = await query;
      if (dbError) throw dbError;
      setFollowing(!following);
    } catch (err) {
      setError(describeMutationError(err, "Could not update follow status."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant={following ? "outline" : "default"}
        disabled={busy}
        onClick={toggle}
      >
        {following ? "Following" : "Follow"}
      </Button>
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </div>
  );
}
