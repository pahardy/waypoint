import type { Metadata } from "next";
import { Suspense } from "react";
import Disclaimer from "@/components/Disclaimer";
import SignInForm from "@/components/SignInForm";

export const metadata: Metadata = { title: "Sign in | Waypoint" };

/** The form, told whether a magic link just failed (`?error=link`) and
 * which page to return to (`?next=`). */
async function Form({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const { error, next } = await searchParams;
  return (
    <SignInForm
      linkFailed={error === "link"}
      next={typeof next === "string" ? next : "/dashboard"}
    />
  );
}

export default function SignIn({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
      <h1 className="font-display text-4xl font-bold uppercase tracking-wide">
        Sign in
      </h1>
      <p className="text-muted">
        Enter your email and we&apos;ll send you a link that signs you in. No
        password needed. The first time you sign in creates your account.
      </p>
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
      <footer className="mt-auto border-t border-surface pt-4">
        <Disclaimer />
      </footer>
    </main>
  );
}
