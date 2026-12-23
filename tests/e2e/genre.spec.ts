import { test, expect } from "@playwright/test";

test("a genre entered when logging shows in diagnostics and filters the logbook", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("MUSICD_E2E_TEST_USER", "true");
  });

  await page.goto("/");
  await page
    .getByPlaceholder("Search for an album (e.g., Daft Punk - Discovery)")
    .fill("Discovery");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await page.getByLabel("Genre (optional)").fill("electronic");
  await page.getByRole("button", { name: "Save log" }).click();
  await page.waitForURL(/\/logbook/);

  await page.goto("/diagnostics");
  await page.getByTitle("1 logs for Electronic").click();

  await page.waitForURL(/\/logbook\?genre=Electronic/);
  await expect(page.getByText("Discovery").first()).toBeVisible();

  await page.goto("/logbook?genre=Jazz");
  await expect(page.getByText("Discovery")).toHaveCount(0);
});
