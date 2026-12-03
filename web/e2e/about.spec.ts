import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the home page links to the about page, which links to the sources", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await page.getByRole("link", { name: /every source with its edition/ }).click();
  await expect(page).toHaveURL(/\/sources$/);
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`the about page has its four sections and no serious accessibility issues (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "What Waypoint is",
      "Limitations",
      "Built with Claude",
      "Sources policy",
    ]);
    await expect(page.getByText(/is an educational aid/).first()).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(serious).toEqual([]);
  });
}
