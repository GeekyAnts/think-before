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
  /**
   * Roles this question is relevant to. Omit (or leave empty) for questions
   * that apply to everyone. Used to tailor the question set to the user's role.
   */
  roles?: Role[];
  /**
   * Relative importance, higher = asked first. When more questions are eligible
   * than the per-session cap, the highest-priority ones win. Defaults to 50.
   */
  priority?: number;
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

/** What kind of project the working directory looks like. */
export type ProjectKind = "frontend" | "backend" | "fullstack" | "unknown";

/** The result of scanning the working directory for stack signals. */
export interface Detection {
  kind: ProjectKind;
  /** Human-readable frameworks/tools found, e.g. ["React", "Express"]. */
  frameworks: string[];
  hasDatabase: boolean;
  hasTests: boolean;
  hasDocker: boolean;
  isMonorepo: boolean;
  /** The marker files/folders that drove the detection (for transparency). */
  signals: string[];
}

/** What we remember about one project between runs. */
export interface ProjectRecord {
  role?: Role;
  kind?: ProjectKind;
  frameworks?: string[];
  updatedAt?: string;
}

/** The user-level config persisted under ~/.config/think-before. */
export interface Config {
  version: number;
  defaultRole?: Role;
  /** Keyed by absolute project path. */
  projects: Record<string, ProjectRecord>;
}
