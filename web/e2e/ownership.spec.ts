import { expect, test } from "@playwright/test";
import { STUDENT_B } from "./session";

test("another student cannot open a student's quiz results", async ({ page, browser }) => {
  await page.goto("/practice");
  await page.getByRole("region", { name: "PSTAR topic quiz" }).getByRole("button", { name: "Start quiz" }).click();
  await expect(page).toHaveURL(/\/practice\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);

  const other = await browser.newContext({ storageState: STUDENT_B });
  const otherPage = await other.newPage();
  await otherPage.goto(page.url());
  await expect(otherPage.getByRole("alert").filter({ hasText: "No attempt with this id." })).toBeVisible();
  await other.close();
});
