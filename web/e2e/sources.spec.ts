import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the home page links to the sources page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sources" }).click();
  await expect(page).toHaveURL(/\/sources$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sources" })).toBeVisible();
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`sources are listed Canadian first, with no serious accessibility issues (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/sources");
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "Canadian sources",
      "Non-Canadian background",
    ]);

    const cars = page
      .getByRole("region", { name: "Canadian sources" })
      .getByRole("region", { name: "Canadian Aviation Regulations" });
    await expect(cars.getByText("Consolidated to 2026-06-17")).toBeVisible();
    await expect(cars.getByText("2026-11-18")).toBeVisible();
    await expect(cars.getByText("NON-CANADIAN")).toHaveCount(0);

    const phak = page
      .getByRole("region", { name: "Non-Canadian background" })
      .getByRole("region", { name: "Pilot's Handbook of Aeronautical Knowledge" });
    await expect(phak.getByText("NON-CANADIAN")).toBeVisible();
    await expect(phak.getByText(/Not a Canadian requirement/)).toBeVisible();
    await expect(page.getByText(/educational aid/i).first()).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(serious).toEqual([]);
  });
}
