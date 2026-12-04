import Link from "next/link";
import SignOutButton from "@/components/SignOutButton";
import { createClient } from "@/lib/supabase/server";

/** Who is signed in, with a way to sign out; or a link to sign in. */
export default async function SignInStatus() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims.email;

  if (!email) {
    return (
      <Link href="/sign-in" className="text-sky underline">
        Sign in
      </Link>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-3">
      <span>Signed in as {email}</span>
      <SignOutButton />
    </p>
  );
}
