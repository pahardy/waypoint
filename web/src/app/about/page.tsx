import type { Metadata } from "next";
import Link from "next/link";
import Disclaimer from "@/components/Disclaimer";

export const metadata: Metadata = { title: "About | Waypoint" };

const SECTION = "flex flex-col gap-3";
const HEADING = "font-display text-3xl font-bold uppercase";

export default function About() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-8">
      <h1 className="font-display text-4xl font-bold uppercase tracking-wide">
        About Waypoint
      </h1>

      <section aria-labelledby="what-heading" className={SECTION}>
        <h2 id="what-heading" className={HEADING}>
          What Waypoint is
        </h2>
        <p>
          A study companion for the Canadian Private Pilot Licence, Aeroplane
          (PPL-A). It helps you prepare for the Student Pilot Permit exam
          (PSTAR), the PPL written exam (PPAER) and the knowledge side of the
          flight test, with an instructor you can ask questions, quizzes and
          mock exams, oral and scenario exercises, and a record of your
          progress.
        </p>
        <p>Waypoint is a non-commercial test project.</p>
      </section>

      <section aria-labelledby="limits-heading" className={SECTION}>
        <h2 id="limits-heading" className={HEADING}>
          Limitations
        </h2>
        <ul className="flex list-disc flex-col gap-2 pl-6">
          <li>
            Waypoint is an educational aid. It does not replace flight
            instruction, an authorized examiner or current Transport Canada
            publications.
          </li>
          <li>
            It gives no go/no-go or other operational decisions. Scenarios are
            educational simulations, not operational guidance.
          </li>
          <li>
            PSTAR questions come from the Transport Canada study guide (TP
            11919) and are marked OFFICIAL. PPAER questions are written by
            Waypoint and marked PRACTICE, and so are the oral and scenario
            exercises. None of these are official Transport Canada questions.
          </li>
          <li>
            The practice questions and exercises have not yet been reviewed by
            a flight instructor.
          </li>
          <li>
            Completing quizzes, exercises or the flight-test checklist does not
            mean you are ready for, or will pass, an exam or the flight test.
          </li>
        </ul>
      </section>

      <section aria-labelledby="claude-heading" className={SECTION}>
        <h2 id="claude-heading" className={HEADING}>
          Built with Claude
        </h2>
        <p>
          The instructor&apos;s answers, the PPAER practice questions and the
          grading of oral and scenario exercises are produced with
          Anthropic&apos;s Claude. Quiz and exam scoring, timing and pass marks
          are worked out by ordinary code, not by the model.
        </p>
        <p>
          Answers can be wrong. Check the cited source, and ask your instructor
          when something matters.
        </p>
      </section>

      <section aria-labelledby="sources-heading" className={SECTION}>
        <h2 id="sources-heading" className={HEADING}>
          Sources policy
        </h2>
        <ul className="flex list-disc flex-col gap-2 pl-6">
          <li>
            Current Transport Canada and other Canadian federal publications
            come first, used under their non-commercial terms.
          </li>
          <li>Each answer cites the source it rests on.</li>
          <li>
            FAA handbooks are background only, for facts that are the same in
            every country. They are marked NON-CANADIAN and are not Canadian
            requirements.
          </li>
          <li>NAV CANADA material and commercial textbooks are not used.</li>
        </ul>
        <p>
          <Link href="/sources" className="text-sky underline">
            See every source with its edition and dates
          </Link>
        </p>
      </section>

      <footer className="mt-auto border-t border-surface pt-4">
        <Disclaimer />
      </footer>
    </main>
  );
}
