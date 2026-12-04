import { expect, test as setup } from "@playwright/test";
import { newEmail, requestLink } from "./mailpit";
import { STUDENT, STUDENT_B } from "./session";

/** Sign in once per run for each student; the specs reuse the saved sessions. */
for (const path of [STUDENT, STUDENT_B]) {
  setup(`sign in (${path})`, async ({ page }) => {
    await page.goto(await requestLink(page, newEmail()));
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.context().storageState({ path });
  });
}
