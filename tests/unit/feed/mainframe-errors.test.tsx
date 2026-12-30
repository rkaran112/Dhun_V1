import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import MainframePage from "@/app/mainframe/page";
import { getSupabaseClient } from "@/lib/supabase/client";

jest.mock("@/lib/supabase/client", () => ({ getSupabaseClient: jest.fn() }));

type Result = { data: unknown; error: { message: string } | null };
type AuthResult = {
  data: { user: { id: string } | null };
  error: { name: string; message: string } | null;
};

const ok: Result = { data: [], error: null };
const failed: Result = { data: null, error: { message: "boom" } };
const signedIn: AuthResult = { data: { user: { id: "me" } }, error: null };

function setup(tables: Record<string, Result>, auth: AuthResult = signedIn) {
  const from = (table: string) => {
    const builder = {
      select: () => builder,
      order: () => builder,
      range: () => builder,
      eq: () => builder,
      in: () => builder,
      then: (resolve: (value: Result) => unknown) =>
        Promise.resolve(tables[table] ?? ok).then(resolve),
    };
    return builder;
  };
  (getSupabaseClient as jest.Mock).mockReturnValue({
    from,
    auth: { getUser: async () => auth },
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <MainframePage />
    </QueryClientProvider>,
  );
}

const openFollowing = () =>
  userEvent.click(screen.getByRole("button", { name: "Following Network" }));

describe("Mainframe feed states", () => {
  it("shows an error, not the empty state, when logs fail to load", async () => {
    setup({ logs: failed });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to load feed",
    );
    expect(screen.queryByText(/No activity yet/)).toBeNull();
  });

  it("shows the empty state when there are no logs", async () => {
    setup({});
    expect(await screen.findByText(/No activity yet/)).toBeInTheDocument();
  });

  it("shows an error when the follow list fails to load", async () => {
    setup({ follows: failed });
    await openFollowing();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("treats a missing session as signed out, not as an error", async () => {
    setup(
      {},
      {
        data: { user: null },
        error: { name: "AuthSessionMissingError", message: "Auth session missing!" },
      },
    );
    await openFollowing();
    expect(
      await screen.findByText(/Sign in and follow people/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
