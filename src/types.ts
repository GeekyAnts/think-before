/** Which answer to a question should raise a flag / warrant a second thought. */
export type RiskyAnswer = "yes" | "no";

/** A single yes/no reflection prompt. */
export interface Question {
  /** Stable, kebab-case identifier (used in reports). */
  id: string;
  /** The question, phrased so that "yes" / "no" is a meaningful answer. */
  text: string;
  /** The answer that should be flagged as "worth a second look". */
  risky: RiskyAnswer;
  /** Why this matters — shown on `?` during a session and next to flags in the report. */
  why?: string;
}

/** Roles a section applies to. `shared` sections are always shown. */
export type Role = "shared" | "designer" | "engineer" | "developer";

/** A titled group of related questions. */
export interface Section {
  id: string;
  title: string;
  /** Roles this section is relevant to. Include `"shared"` to always show it. */
  roles: Role[];
  questions: Question[];
}

/** A named, runnable set of sections. */
export interface Checklist {
  id: string;
  title: string;
  intro?: string;
  sections: Section[];
}

/** A user's answer to one question. */
export type AnswerValue = "yes" | "no" | "skip";

/** A recorded answer plus the context needed to report on it. */
export interface RecordedAnswer {
  question: Question;
  section: Section;
  value: AnswerValue;
  /** True when `value` matches the question's `risky` answer. */
  flagged: boolean;
}

/** The outcome of running a session. */
export interface SessionResult {
  answers: RecordedAnswer[];
  /** True if the user quit before answering every question. */
  aborted: boolean;
}
