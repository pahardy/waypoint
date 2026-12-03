import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("completing the scenario shows rubric feedback and survives a reload", async ({
  page,
}) => {
  await page.goto("/exercises");
  await expect(page.getByText("Educational simulation. Not operational guidance.")).toBeVisible();
  await page
    .getByRole("region", { name: "Deteriorating weather" })
    .getByRole("button", { name: "Start" })
    .click();
  await expect(page).toHaveURL(/\/exercises\/[0-9a-f-]{36}$/);

  await expect(page.getByText(/synthetic, for training only/).first()).toBeVisible();
  await expect(page.getByText(/Synthetic METAR, not real weather/)).toBeVisible();
  await expect(page.getByText("Stage 1 of 2")).toBeVisible();
  await page.getByRole("textbox").fill("The ceiling is 3,000 ft.");
  await page.getByRole("button", { name: "Submit answer" }).click();

  const first = page.getByRole("region", { name: "Stage 1 feedback" });
  await expect(first.getByText("Score: 100%")).toBeVisible();
  await expect(first.locator("blockquote").first()).toHaveText("The ceiling is 3,000 ft.");

  await page.reload();
  await expect(page.getByRole("region", { name: "Stage 1 feedback" })).toBeVisible();
  await expect(page.getByText("Stage 2 of 2")).toBeVisible();
  await expect(page.getByText(/flight visibility is dropping/)).toBeVisible();

  await page.getByRole("textbox").fill("The visibility ahead is below the minimum.");
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByRole("region", { name: "Stage 2 feedback" })).toBeVisible();
  await expect(page.getByText("Overall score: 100%")).toBeVisible();
  await expect(page.getByText("Educational simulation. Not operational guidance.").first()).toBeVisible();

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
  expect(serious).toEqual([]);
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`exercises are grouped into three exam sections (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/exercises");
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "PSTAR (Student Pilot Permit)",
      "PPAER (PPL written exam)",
      "PPL flight test",
    ]);
    for (const exam of ["PSTAR (Student Pilot Permit)", "PPAER (PPL written exam)", "PPL flight test"]) {
      const section = page.getByRole("region", { name: exam, exact: true });
      await expect(section.getByText("8 exercises")).toBeVisible();
      await expect(section.getByRole("heading", { level: 3 })).toHaveCount(8);
    }

    await page.getByRole("navigation", { name: "Exams" }).getByRole("link", { name: "PPL flight test" }).click();
    await expect(page).toHaveURL(/#exam-FLIGHT_TEST$/);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(serious).toEqual([]);
  });
}
