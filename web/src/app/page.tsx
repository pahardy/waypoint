import Link from "next/link";
import { Suspense } from "react";
import ApiStatus from "@/components/ApiStatus";
import Disclaimer from "@/components/Disclaimer";
import SignInStatus from "@/components/SignInStatus";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">Waypoint</h1>
      <p className="text-lg">
        Canadian pilot training and exam preparation.
      </p>
      <ApiStatus />
      <Suspense fallback={null}>
        <SignInStatus />
      </Suspense>
      <Link href="/learn" className="text-sky underline">
        Ask the instructor
      </Link>
      <Link href="/practice" className="text-sky underline">
        Practice
      </Link>
      <Link href="/exercises" className="text-sky underline">
        Exercises
      </Link>
      <Link href="/flight-test" className="text-sky underline">
        Flight test checklist
      </Link>
      <Link href="/dashboard" className="text-sky underline">
        Dashboard
      </Link>
      <Link href="/sources" className="text-sky underline">
        Sources
      </Link>
      <Link href="/about" className="text-sky underline">
        About
      </Link>
      <Disclaimer />
    </main>
  );
}
