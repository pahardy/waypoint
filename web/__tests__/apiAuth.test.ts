import { afterEach, expect, test, vi } from "vitest";
import { postChat } from "@/lib/chat";
import { request } from "@/lib/practice";

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "tok" } } }) },
  }),
}));

afterEach(() => vi.unstubAllGlobals());

function stubFetch() {
  const fetch = vi.fn().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("request sends the access token", async () => {
  const fetch = stubFetch();
  await request("/exercises");
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
});

test("the chat stream sends the access token", async () => {
  const fetch = stubFetch();
  await postChat("PSTAR", [{ role: "user", content: "Hi" }], null);
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
});
