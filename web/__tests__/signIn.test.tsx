import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SignInForm, { CHECK_EMAIL, LINK_FAILED } from "@/components/SignInForm";

const signInWithOtp = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithOtp } }),
}));

afterEach(() => {
  cleanup();
  signInWithOtp.mockReset();
});

function send(email: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send sign-in link" }));
}

test("sending a link asks the student to check their email", async () => {
  signInWithOtp.mockResolvedValue({ error: null });
  render(<SignInForm linkFailed={false} next="/practice" />);
  send("student@example.com");
  expect(await screen.findByRole("status")).toHaveProperty("textContent", CHECK_EMAIL);
  expect(signInWithOtp).toHaveBeenCalledWith({
    email: "student@example.com",
    options: { emailRedirectTo: `${location.origin}/auth/confirm?next=%2Fpractice` },
  });
});

test("an error from Supabase is shown and the form stays", async () => {
  signInWithOtp.mockResolvedValue({ error: { message: "Email rate limit exceeded" } });
  render(<SignInForm linkFailed={false} next="/dashboard" />);
  send("student@example.com");
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Email rate limit exceeded",
  );
  expect(screen.getByLabelText("Email")).toBeDefined();
});

test("a failed link says so", () => {
  render(<SignInForm linkFailed next="/dashboard" />);
  expect(screen.getByRole("alert").textContent).toBe(LINK_FAILED);
});
