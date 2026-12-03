import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import SourceList from "@/components/SourceList";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SOURCES = [
  {
    id: "tc-aim",
    title: "TC AIM",
    publisher: "Transport Canada",
    tp_number: "TP 14371E",
    edition: "2026-2",
    published: "2026-10",
    retrieved_on: "2026-11-18",
    jurisdiction: "CA",
    url: "https://tc.canada.ca/aim",
  },
  {
    id: "faa-phak",
    title: "Pilot's Handbook of Aeronautical Knowledge",
    publisher: "Federal Aviation Administration",
    tp_number: null,
    edition: "FAA-H-8083-25C",
    published: "2023",
    retrieved_on: "2026-11-17",
    jurisdiction: "non-CA",
    url: "https://faa.gov/phak",
  },
];

function respond(body: object) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve(body) }),
  );
}

test("a card shows the edition, both dates and a link to the original", async () => {
  respond(SOURCES);
  render(<SourceList />);
  const aim = await screen.findByRole("region", { name: "TC AIM" });
  for (const text of ["TP 14371E", "2026-2", "2026-10", "2026-11-18"]) {
    expect(aim.textContent).toContain(text);
  }
  expect(aim.querySelector("a")?.getAttribute("href")).toBe("https://tc.canada.ca/aim");
  expect(aim.textContent).not.toContain("NON-CANADIAN");
});

test("non-Canadian documents are grouped last with the badge and note", async () => {
  respond(SOURCES);
  render(<SourceList />);
  await screen.findByRole("region", { name: "TC AIM" });
  const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
  expect(headings).toEqual(["Canadian sources", "Non-Canadian background"]);

  const group = screen.getByRole("region", { name: "Non-Canadian background" });
  const phak = screen.getByRole("region", { name: "Pilot's Handbook of Aeronautical Knowledge" });
  expect(group.contains(phak)).toBe(true);
  expect(phak.textContent).toContain("NON-CANADIAN");
  expect(phak.textContent).toContain("Not a Canadian requirement");
  expect(phak.textContent).not.toContain("Number");
});
