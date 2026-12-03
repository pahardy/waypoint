"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LEVELS } from "@/lib/chat";
import { type ExerciseSummary, listExercises, startSession } from "@/lib/exercises";

const KIND_LABELS = { oral: "Oral question", scenario: "Scenario" } as const;
const KIND_ORDER = { oral: 0, scenario: 1 } as const;
const PATHWAY = ["PSTAR", "PPAER", "FLIGHT_TEST"] as const;

type Exam = (typeof PATHWAY)[number];

/** Exercises grouped by exam in pathway order; within each exam, oral
 * questions come first, then scenarios, each alphabetical by id. */
export function groupByExam(exercises: ExerciseSummary[]) {
  return PATHWAY.map((exam: Exam) => ({
    exam,
    exercises: exercises
      .filter((e) => e.exam === exam)
      .toSorted(
        (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.id.localeCompare(b.id),
      ),
  }));
}

/** An exercise's name from its id: "deteriorating-weather" is
 * "Deteriorating weather". */
export function exerciseName(id: string): string {
  const words = id.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Every oral exercise and scenario, grouped by exam, each with a button
 * that starts a session. */
export default function ExerciseMenu() {
  const router = useRouter();
  const [exercises, setExercises] = useState<ExerciseSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    listExercises()
      .then(setExercises)
      .catch(() => setError("The exercises could not be loaded."));
  }, []);

  async function start(id: string) {
    setStarting(true);
    try {
      const session = await startSession(id);
      router.push(`/exercises/${session.id}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  if (error) return <p role="alert" className="text-fail">{error}</p>;
  if (!exercises) return <p role="status">Loading...</p>;

  const groups = groupByExam(exercises);
  return (
    <div className="flex flex-col gap-8">
      <nav aria-label="Exams">
        <ul className="flex flex-wrap gap-4">
          {groups.map(({ exam }) => (
            <li key={exam}>
              <a href={`#exam-${exam}`} className="text-accent underline">
                {LEVELS[exam]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {groups.map(({ exam, exercises }) => (
        <section
          key={exam}
          id={`exam-${exam}`}
          aria-labelledby={`exam-${exam}-heading`}
          className="flex flex-col gap-4"
        >
          <h2 id={`exam-${exam}-heading`} className="font-display text-3xl font-bold uppercase">
            {LEVELS[exam]}
          </h2>
          <p className="text-muted">
            {exercises.length} {exercises.length === 1 ? "exercise" : "exercises"}
          </p>
          <ul className="flex flex-col gap-4">
            {exercises.map((e) => (
              <li key={e.id}>
                <section
                  aria-labelledby={`${e.id}-heading`}
                  className="flex flex-col gap-3 rounded bg-surface p-5"
                >
                  <h3 id={`${e.id}-heading`} className="font-display text-2xl font-bold uppercase">
                    {exerciseName(e.id)}
                  </h3>
                  <p className="text-muted">{KIND_LABELS[e.kind]}</p>
                  <p>{e.prompt}</p>
                  <button
                    type="button"
                    onClick={() => start(e.id)}
                    disabled={starting}
                    className="self-start rounded bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-50"
                  >
                    Start
                  </button>
                </section>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
