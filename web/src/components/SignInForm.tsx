"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export const LINK_FAILED = "That link has expired or was already used. Send a new one.";
export const CHECK_EMAIL = "Check your email for a sign-in link.";

/** An email field that sends a magic link, which returns to `next`. */
export default function SignInForm({ linkFailed, next }: { linkFailed: boolean; next: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(linkFailed ? LINK_FAILED : null);
  const [sending, setSending] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    const emailRedirectTo = `${location.origin}/auth/confirm?next=${encodeURIComponent(next)}`;
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo },
    });
    setSending(false);
    if (error) {
      setError(error.message);
    } else {
      setError(null);
      setSent(true);
    }
  }

  if (sent) return <p role="status">{CHECK_EMAIL}</p>;

  return (
    <form onSubmit={send} className="flex flex-col gap-3">
      {error && (
        <p role="alert" className="text-fail">
          {error}
        </p>
      )}
      <label htmlFor="email" className="font-semibold">
        Email
      </label>
      <input
        id="email"
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="rounded border border-muted bg-surface px-3 py-2"
      />
      <button
        type="submit"
        disabled={sending}
        className="self-start rounded bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-50"
      >
        Send sign-in link
      </button>
    </form>
  );
}
