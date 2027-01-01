"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { AlbumSearch } from "@/components/log/album-search";
import { RecentLogs } from "@/components/log/recent-logs";
import { signOutUser } from "@/lib/auth/sign-out";
import { syncProfile } from "@/lib/profile";
import { UsernameDialog } from "@/components/profile/username-dialog";

type SessionUser = {
  id: string;
  email?: string;
  display_name?: string;
  username?: string;
};

async function loadSessionUser(): Promise<SessionUser | null> {
  // Simple test-mode bypass for E2E tests where Supabase isn't configured.
  if (window.localStorage.getItem("MUSICD_E2E_TEST_USER") === "true") {
    return {
      id: "test-user-id",
      email: "test@example.com",
      display_name: "Test User",
    };
  }

  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser();

  // "Auth session missing" is the normal logged-out state when no one is signed in.
  // Avoid treating it as a hard error in development overlays.
  if (
    error &&
    error.name !== "AuthSessionMissingError" &&
    error.message !== "Auth session missing!"
  ) {
    console.error("Error fetching Supabase user", error.message);
  }
  if (error || !data.user) return null;

  const metadata = data.user.user_metadata as {
    avatar_url?: string;
    full_name?: string;
  };

  // Left undefined on failure: guessing a username would link "View profile"
  // to a page that may not exist.
  let username: string | undefined;
  try {
    username = await syncProfile(
      supabase,
      data.user.id,
      metadata?.avatar_url ?? null,
    );
  } catch (profileSyncError) {
    console.error("Profile sync error", profileSyncError);
  }

  return {
    id: data.user.id,
    email: data.user.email ?? undefined,
    display_name: metadata?.full_name ?? undefined,
    username,
  };
}

function useAuthUser() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSessionUser()
      .then(setUser)
      .catch((err: unknown) => console.error("Error loading user", err))
      .finally(() => setLoading(false));
  }, []);

  return { user, setUser, loading } as const;
}

async function signInWithSpotify() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    alert(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
    return;
  }

  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}`
      : undefined;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "spotify",
    options: {
      redirectTo,
    },
  });

  if (error) {
    alert(`Spotify sign-in failed: ${error.message}`);
  }
}

export default function HomePage() {
  const { user, setUser, loading } = useAuthUser();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    const result = await signOutUser(getSupabaseClient());
    setSigningOut(false);
    if (result.ok) {
      setUser(null);
    } else {
      setSignOutError(result.error);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex flex-col">
            <span className="text-xl font-semibold tracking-tight">Musicd</span>
            <span className="text-xs text-muted-foreground">
              Log what you listen to. Like Letterboxd, for albums.
            </span>
          </div>
          <div className="flex items-center gap-3">
            {loading ? (
              <span className="text-xs text-muted-foreground">Loading…</span>
            ) : user ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">
                  Signed in
                  {user.display_name ? ` as ${user.display_name}` : ""}
                </span>
                {user.username ? (
                  <>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/${user.username}`}>View profile</Link>
                    </Button>
                    <UsernameDialog
                      userId={user.id}
                      username={user.username}
                      onSaved={(username) => setUser({ ...user, username })}
                    />
                  </>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleSignOut}
                  disabled={signingOut}
                >
                  {signingOut ? "Signing out…" : "Sign out"}
                </Button>
                {signOutError ? (
                  <span role="alert" className="text-xs text-destructive">
                    {signOutError}
                  </span>
                ) : null}
              </div>
            ) : (
              <Button size="sm" onClick={signInWithSpotify}>
                Sign in with Spotify
              </Button>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">
        <section>
          <h1 className="mb-2 text-2xl font-semibold tracking-tight">
            Log an album
          </h1>
          <p className="mb-4 text-sm text-muted-foreground">
            Search Spotify, pick an album, rate it, and add it to your
            shelves.
          </p>
          <AlbumSearch isAuthenticated={!!user} />
        </section>
        <section className="mt-4 border-t pt-4">
          <h2 className="mb-2 text-lg font-semibold tracking-tight">
            Recent activity
          </h2>
          <RecentLogs isAuthenticated={!!user} />
        </section>
      </main>
    </div>
  );
}

