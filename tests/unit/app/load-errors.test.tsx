import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import ArchivesPage from "@/app/archives/page";
import DiagnosticsPage from "@/app/diagnostics/page";
import LogbookPage from "@/app/logbook/page";
import { RecentLogs } from "@/components/log/recent-logs";
import { getSupabaseClient } from "@/lib/supabase/client";

jest.mock("@/lib/supabase/client", () => ({ getSupabaseClient: jest.fn() }));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

type Result = { data: unknown; error: { message: string } | null };
type AuthError = { name: string; message: string } | null;

const failed: Result = { data: null, error: { message: "boom" } };

function setup(
  ui: ReactElement,
  tables: Record<string, Result>,
  authError: AuthError = null,
) {
  const from = (table: string) => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      in: () => builder,
      contains: () => builder,
      order: () => builder,
      limit: () => builder,
      then: (resolve: (value: Result) => unknown) =>
        Promise.resolve(tables[table] ?? { data: [], error: null }).then(resolve),
    };
    return builder;
  };
  (getSupabaseClient as jest.Mock).mockReturnValue({
    from,
    auth: {
      getUser: async () => ({
        data: { user: authError ? null : { id: "me" } },
        error: authError,
      }),
    },
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const pages: [string, ReactElement, RegExp][] = [
  ["logbook", <LogbookPage key="l" />, /Failed to load your logbook/],
  ["diagnostics", <DiagnosticsPage key="d" />, /Failed to load diagnostics/],
  [
    "recent activity",
    <RecentLogs key="r" isAuthenticated />,
    /Failed to load recent activity/,
  ],
];

describe("load failures", () => {
  it.each(pages)("%s reports a failed query", async (_name, ui, message) => {
    setup(ui, { logs: failed });
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByText(/No logs yet/)).toBeNull();
  });

  it("reports an auth failure", async () => {
    setup(<LogbookPage />, {}, { name: "AuthRetryableFetchError", message: "x" });
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("shows the empty logbook when signed out", async () => {
    setup(<LogbookPage />, {}, { name: "AuthSessionMissingError", message: "x" });
    expect(await screen.findByText(/No logs yet/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not show a ranked list as empty when its albums fail to load", async () => {
    setup(<ArchivesPage />, {
      ranked_lists: { data: [{ id: "l1", name: "Best of" }], error: null },
      ranked_list_items: failed,
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Failed to load your lists/,
    );
    expect(screen.queryByText("Best of")).toBeNull();
  });

  it("reports a failed shelf", async () => {
    setup(<ArchivesPage />, { logs: failed });
    await userEvent.click(screen.getByRole("tab", { name: "The shelf" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Failed to load your shelf/,
    );
  });
});
