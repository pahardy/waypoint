import type { Metadata } from "next";
import Disclaimer from "@/components/Disclaimer";
import SourceList from "@/components/SourceList";

export const metadata: Metadata = { title: "Sources | Waypoint" };

export default function Sources() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
      <h1 className="font-display text-4xl font-bold uppercase tracking-wide">
        Sources
      </h1>
      <p className="text-muted">
        The documents Waypoint answers from, with the edition and the date each
        was downloaded. Canadian sources come first. Check the current official
        publication before relying on any of them.
      </p>
      <SourceList />
      <footer className="mt-auto border-t border-surface pt-4">
        <Disclaimer />
      </footer>
    </main>
  );
}
