import { expect, test as setup } from "@playwright/test";
import { newEmail, requestLink } from "./mailpit";
import { STUDENT } from "./session";

/** Sign in once per run; the other specs reuse the saved session. */
setup("sign in", async ({ page }) => {
  await page.goto(await requestLink(page, newEmail()));
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.context().storageState({ path: STUDENT });
});
