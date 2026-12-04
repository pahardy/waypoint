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

test("another student's dashboard doesn't show a student's answers", async ({ page, browser }) => {
  await page.goto("/practice");
  await page.getByRole("region", { name: "PSTAR topic quiz" }).getByRole("button", { name: "Start quiz" }).click();
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page).toHaveURL(/\/results\/[0-9a-f-]{36}$/);
  await page.goto("/dashboard");
  await expect(page.getByRole("table", { name: "By subject" })).toBeVisible();

  const other = await browser.newContext({ storageState: STUDENT_B });
  const otherPage = await other.newPage();
  await otherPage.goto("/dashboard");
  await expect(otherPage.getByText("No PSTAR questions answered yet.", { exact: false })).toBeVisible();
  await expect(otherPage.getByRole("table", { name: "By subject" })).toHaveCount(0);
  await other.close();
});
