import { test, expect } from "@playwright/test";

test("a feed card opens the log, and its username opens the profile", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("MUSICD_E2E_TEST_USER", "true");
    window.localStorage.setItem(
      "MUSICD_E2E_LOGS",
      JSON.stringify([
        {
          id: "log-1",
          album_name: "Discovery",
          artist_name: "Daft Punk",
          cover_url: null,
          rating: 4.5,
          shelves: ["listened"],
          user_id: "user-1",
          username: "u_abc",
        },
      ]),
    );
  });

  await page.goto("/mainframe");
  // Clicking away from the title checks that the whole card is the target. The
  // stretched link covers the artwork by design, hence `force`.
  await page.getByText("No cover").click({ force: true });
  await page.waitForURL("**/log/log-1");

  await page.goto("/mainframe");
  const profileLink = page.getByRole("link", { name: "@u_abc" });
  await expect(profileLink).toHaveAttribute("href", "/u_abc");
  await profileLink.click();
  await page.waitForURL("**/u_abc");
});
