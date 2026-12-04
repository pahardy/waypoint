import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

const MAILPIT = "http://127.0.0.1:54324/api/v1";

type Message = { ID: string; To: { Address: string }[] };

/** A new address per test, so parallel runs never read each other's mail. */
function newEmail() {
  return `student-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** The sign-in link from the newest email Mailpit holds for this address. */
async function signInLink(page: Page, email: string): Promise<string> {
  let id = "";
  await expect
    .poll(async () => {
      const { messages } = await (await page.request.get(`${MAILPIT}/messages`)).json();
      id = messages.find((m: Message) => m.To.some((t) => t.Address === email))?.ID ?? "";
      return id;
    })
    .not.toBe("");
  const { HTML } = await (await page.request.get(`${MAILPIT}/message/${id}`)).json();
  return HTML.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&");
}

async function requestLink(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await expect(page.getByText("Check your email for a sign-in link.")).toBeVisible();
  return signInLink(page, email);
}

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
