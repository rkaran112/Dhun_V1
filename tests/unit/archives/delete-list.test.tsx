import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import ArchivesPage, { getNextRank } from "@/app/archives/page";
import { getSupabaseClient } from "@/lib/supabase/client";

jest.mock("@/lib/supabase/client", () => ({ getSupabaseClient: jest.fn() }));

type DeleteCall = { table: string; filters: Record<string, unknown> };

const rows: Record<string, unknown[]> = {
  ranked_lists: [
    { id: "list-1", name: "Best of 2026", description: null, created_at: null },
    { id: "list-2", name: "Road trip", description: null, created_at: null },
  ],
  ranked_list_items: ["Discovery", "Homework", "Alive"].map((name, index) => ({
    id: `item-${index + 1}`,
    list_id: "list-1",
    album_id: `album-${index + 1}`,
    album_name: name,
    artist_name: "Daft Punk",
    cover_url: null,
    rank: index + 1,
  })),
  logs: [],
};

function setup(deleteError: { message: string } | null = null) {
  const deletes: DeleteCall[] = [];

  const from = (table: string) => {
    let deletion: DeleteCall | null = null;
    const builder = {
      select: () => builder,
      in: () => builder,
      order: () => builder,
      contains: () => builder,
      delete: () => {
        deletion = { table, filters: {} };
        deletes.push(deletion);
        return builder;
      },
      eq: (column: string, value: unknown) => {
        if (deletion) deletion.filters[column] = value;
        return builder;
      },
      then: (resolve: (value: unknown) => void) =>
        resolve(
          deletion
            ? { data: null, error: deleteError }
            : { data: rows[table], error: null },
        ),
    };
    return builder;
  };

  jest.mocked(getSupabaseClient).mockReturnValue({
    from,
    auth: {
      getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }),
    },
  } as unknown as ReturnType<typeof getSupabaseClient>);

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ArchivesPage />
    </QueryClientProvider>,
  );
  return deletes;
}

describe("getNextRank", () => {
  it("starts at 1 and stays above the highest rank when there are gaps", () => {
    expect(getNextRank([])).toBe(1);
    expect(getNextRank([{ rank: 1 }, { rank: 3 }])).toBe(4);
  });
});

describe("removing an album from a ranked list", () => {
  it("deletes only that album and closes the gap in the numbering", async () => {
    const deletes = setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Remove Homework from list" }),
    );

    await waitFor(() =>
      expect(screen.queryByText("Homework")).not.toBeInTheDocument(),
    );
    expect(deletes).toEqual([
      { table: "ranked_list_items", filters: { id: "item-2", list_id: "list-1" } },
    ]);
    expect(
      screen.getAllByRole("listitem").map((row) => row.textContent),
    ).toEqual([
      expect.stringMatching(/^1.*Discovery/),
      expect.stringMatching(/^2.*Alive/),
    ]);
  });

  it("keeps the album and shows the error when the delete fails", async () => {
    setup({ message: "permission denied" });
    await userEvent.click(
      await screen.findByRole("button", { name: "Remove Homework from list" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("permission denied");
    expect(screen.getByText("Homework")).toBeInTheDocument();
  });
});

describe("deleting a ranked list", () => {
  afterEach(() => jest.restoreAllMocks());

  it("deletes nothing when the confirmation is declined", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(false);
    const deletes = setup();
    const name = "Delete list Best of 2026";
    await userEvent.click(await screen.findByRole("button", { name }));

    expect(deletes).toEqual([]);
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });

  it("deletes the confirmed list and leaves the others", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    const deletes = setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete list Best of 2026" }),
    );

    await waitFor(() =>
      expect(screen.queryByText("Best of 2026")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Road trip")).toBeInTheDocument();
    expect(deletes).toEqual([{ table: "ranked_lists", filters: { id: "list-1" } }]);
  });

  it("keeps the list and shows the error when the delete fails", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    setup({ message: "permission denied" });
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete list Best of 2026" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("permission denied");
    expect(screen.getByText("Best of 2026")).toBeInTheDocument();
  });
});
