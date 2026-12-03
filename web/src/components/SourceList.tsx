"use client";

import { useEffect, useState } from "react";
import Badge from "@/components/Badge";
import { NON_CA_NOTE, type Source, listSources } from "@/lib/sources";

const GROUPS = [
  { jurisdiction: "CA", heading: "Canadian sources" },
  { jurisdiction: "non-CA", heading: "Non-Canadian background" },
] as const;

/** One document as a card with its edition, dates and link. */
function SourceCard({ source: s }: { source: Source }) {
  return (
    <section
      aria-labelledby={`${s.id}-heading`}
      className="flex flex-col gap-2 rounded bg-surface p-5"
    >
      <h3 id={`${s.id}-heading`} className="font-display text-2xl font-bold">
        {s.title}
      </h3>
      {s.jurisdiction === "non-CA" && (
        <p className="flex flex-wrap items-center gap-2 text-muted">
          <Badge variant="non-CA" />
          {NON_CA_NOTE}
        </p>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">Publisher</dt>
        <dd>{s.publisher}</dd>
        {s.tp_number && (
          <>
            <dt className="text-muted">Number</dt>
            <dd>{s.tp_number}</dd>
          </>
        )}
        <dt className="text-muted">Edition</dt>
        <dd>{s.edition}</dd>
        <dt className="text-muted">Published</dt>
        <dd>{s.published}</dd>
        <dt className="text-muted">Downloaded</dt>
        <dd>{s.retrieved_on}</dd>
      </dl>
      <a href={s.url} className="self-start text-sky underline">
        Original document
        <span className="sr-only">: {s.title}</span>
      </a>
    </section>
  );
}

/** Every ingested document, Canadian sources first, then non-Canadian
 * background. */
export default function SourceList() {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listSources()
      .then(setSources)
      .catch(() => setError("The sources could not be loaded."));
  }, []);

  if (error) return <p role="alert" className="text-fail">{error}</p>;
  if (!sources) return <p role="status">Loading...</p>;

  return (
    <div className="flex flex-col gap-8">
      {GROUPS.map(({ jurisdiction, heading }) => (
        <section
          key={jurisdiction}
          aria-labelledby={`${jurisdiction}-heading`}
          className="flex flex-col gap-4"
        >
          <h2
            id={`${jurisdiction}-heading`}
            className="font-display text-3xl font-bold uppercase"
          >
            {heading}
          </h2>
          <ul className="flex flex-col gap-4">
            {sources
              .filter((s) => s.jurisdiction === jurisdiction)
              .map((s) => (
                <li key={s.id}>
                  <SourceCard source={s} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
