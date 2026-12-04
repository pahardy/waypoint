import { type Page, expect } from "@playwright/test";

const MAILPIT = "http://127.0.0.1:54324/api/v1";

type Message = { ID: string; To: { Address: string }[] };

/** A new address per call, so parallel runs never read each other's mail. */
export function newEmail() {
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

/** Send a sign-in link from the sign-in page at `path` and return it. */
export async function requestLink(page: Page, email: string, path = "/sign-in") {
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await expect(page.getByText("Check your email for a sign-in link.")).toBeVisible();
  return signInLink(page, email);
}
