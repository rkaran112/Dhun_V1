import { notFound } from "next/navigation";
import { getServerSupabaseClient } from "@/lib/supabase/server";
import { ProfileHeader } from "@/components/profile/profile-header";
import { Suspense } from "react";
import { ShelfFilterWithLogs } from "./shelf-filter-with-logs";
import { getProfileData } from "./data";

type ProfilePageProps = {
  params: Promise<{ username: string }>;
};

export default async function ProfilePage({ params }: ProfilePageProps) {
  const { username: rawUsername } = await params;
  const username = decodeURIComponent(rawUsername);
  const supabase = getServerSupabaseClient();
  const data = supabase ? await getProfileData(supabase, username) : null;

  if (!data) {
    notFound();
  }

  const { profile, logs, stats } = data;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">
      <ProfileHeader
        profileId={profile.id}
        username={profile.username}
        totalLogs={stats.totalLogs}
        averageRating={stats.averageRating}
        listenedCount={stats.listenedCount}
        wantToListenCount={stats.wantToListenCount}
      />
      <section className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">Logs</h2>
        <Suspense fallback={null}>
          <ShelfFilterWithLogs logs={logs} />
        </Suspense>
      </section>
      {stats.totalLogs > logs.length ? (
        <p className="text-center text-xs text-muted-foreground">
          Showing the {logs.length} most recent of {stats.totalLogs} logs.
        </p>
      ) : null}
    </div>
  );
}

