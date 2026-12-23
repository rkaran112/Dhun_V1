import type { QueryClient } from "@tanstack/react-query";

/** Every query whose result is derived from the `logs` table. */
export const LOG_QUERY_KEYS = [
  "recent-logs",
  "logbook-logs",
  "shelf-logs",
  "diagnostics",
  "mainframe-feed",
] as const;

/** Call after creating, editing or deleting a log so no screen shows stale data. */
export function invalidateLogQueries(queryClient: QueryClient): void {
  for (const key of LOG_QUERY_KEYS) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}
