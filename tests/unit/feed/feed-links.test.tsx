import { render, screen } from "@testing-library/react";

import { LogCard, type FeedLog } from "@/components/feed/log-card";
import { LogsGrid } from "@/components/profile/logs-grid";

const log: FeedLog = {
  id: "log-1",
  album_name: "Discovery",
  artist_name: "Daft Punk",
  cover_url: null,
  rating: 4.5,
  shelves: ["listened"],
  user_id: "user-1",
  username: "u_abc",
};

describe("LogCard links", () => {
  it("links the album to the log and the username to the profile, without nesting", () => {
    const { container } = render(<LogCard log={log} />);

    expect(screen.getByRole("link", { name: "Discovery" })).toHaveAttribute(
      "href",
      "/log/log-1",
    );
    expect(screen.getByRole("link", { name: "@u_abc" })).toHaveAttribute(
      "href",
      "/u_abc",
    );
    expect(container.querySelector("a a")).toBeNull();
  });

  it("renders only the log link when the username is unknown", () => {
    render(<LogCard log={{ ...log, username: null }} />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});

it("LogsGrid links each profile log to its detail page", () => {
  render(<LogsGrid logs={[log]} />);
  expect(screen.getByRole("link", { name: "Discovery" })).toHaveAttribute(
    "href",
    "/log/log-1",
  );
});
