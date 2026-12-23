import { test, expect } from "@playwright/test";

test("a new log appears in the logbook and diagnostics even if they were already visited", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("MUSICD_E2E_TEST_USER", "true");
  });

  // Navigate with in-app links only: a full page load would reset the cache.
  const nav = page.getByRole("navigation");
  await page.goto("/logbook");
  await expect(page.getByText("Loading")).toHaveCount(0);
  await nav.getByRole("link", { name: "Diagnostics" }).click();
  await expect(page.getByText("No genre data yet.")).toBeVisible();
  await nav.getByRole("link", { name: "Home" }).click();

  await page
    .getByPlaceholder("Search for an album (e.g., Daft Punk - Discovery)")
    .fill("Discovery");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await page.getByRole("button", { name: "Save log" }).click();

  await page.waitForURL(/\/logbook\?albumId=/);
  await expect(page.getByText("Discovery").first()).toBeVisible();

  await nav.getByRole("link", { name: "Diagnostics" }).click();
  await expect(page.getByTitle("1 logs for Listened")).toBeVisible();
});
