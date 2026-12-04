import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { newEmail, requestLink } from "./mailpit";

// These tests start signed out.
test.use({ storageState: { cookies: [], origins: [] } });

test("a student signs in with a magic link and signs out", async ({ page }) => {
  const email = newEmail();
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.goto(await requestLink(page, email));
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/");
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText(`Signed in as ${email}`)).toHaveCount(0);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdashboard$/);
});

test("a signed-out visit to a protected page returns there after sign-in", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Dashboard" }).first().click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdashboard$/);

  const link = await requestLink(page, newEmail(), "/sign-in?next=%2Fdashboard");
  expect(link).toMatch(/^http:\/\/localhost:3000\/auth\/confirm\?next=%2Fdashboard&token_hash=/);
  await page.goto(link);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a link that was already used sends the student back to sign in", async ({ page }) => {
  const link = await requestLink(page, newEmail());
  await page.goto(link);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto(link);
  await expect(page).toHaveURL(/\/sign-in\?error=link$/);
  await expect(
    page.getByRole("alert").filter({ hasText: "That link has expired or was already used." }),
  ).toBeVisible();
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`the sign-in page has no serious accessibility issues (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/sign-in");
    await expect(page.getByLabel("Email")).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(serious).toEqual([]);
  });
}
