import type { SupabaseClient } from "@supabase/supabase-js";
import { getProfileData } from "@/app/(profile)/[username]/data";

type Row = { id: string; rating: number; shelves: string[] };
type Failure = { message: string } | null;

function makeClient({
  profile = { id: "p1", username: "ana" } as object | null,
  rows = [] as Row[],
  profileError = null as Failure,
  logsError = null as Failure,
  serverMaxRows = 1000,
}) {
  const from = (table: string) => {
    let slice = rows;
    const builder = {
      select: () => builder,
      eq: () => builder,
      order: () => builder,
      limit: (n: number) => {
        slice = rows.slice(0, n);
        return builder;
      },
      range: (start: number, end: number) => {
        slice = rows.slice(start, end + 1).slice(0, serverMaxRows);
        return builder;
      },
      maybeSingle: async () => ({ data: profile, error: profileError }),
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({
          data: logsError ? null : slice,
          error: logsError,
          count: rows.length,
        }).then(resolve),
    };
    expect(["profiles", "logs"]).toContain(table);
    return builder;
  };
  return { from } as unknown as SupabaseClient;
}

const makeRows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i),
    rating: i < 60 ? 5 : 1,
    shelves: ["listened"],
  }));

describe("getProfileData", () => {
  it("computes stats from every log, not just the 60 shown", async () => {
    const data = await getProfileData(makeClient({ rows: makeRows(120) }), "ana");
    expect(data?.logs).toHaveLength(60);
    expect(data?.stats).toMatchObject({
      totalLogs: 120,
      averageRating: 3,
      listenedCount: 120,
    });
  });

  it("keeps paging when the server returns fewer rows than requested", async () => {
    const client = makeClient({ rows: makeRows(120), serverMaxRows: 50 });
    const data = await getProfileData(client, "ana");
    expect(data?.stats.totalLogs).toBe(120);
  });

  it("returns null for an unknown username", async () => {
    expect(await getProfileData(makeClient({ profile: null }), "x")).toBeNull();
  });

  it("throws instead of reporting a missing or empty profile on failure", async () => {
    const boom = { message: "boom" };
    await expect(
      getProfileData(makeClient({ profileError: boom }), "ana"),
    ).rejects.toThrow("boom");
    await expect(
      getProfileData(makeClient({ logsError: boom }), "ana"),
    ).rejects.toThrow("boom");
  });
});
