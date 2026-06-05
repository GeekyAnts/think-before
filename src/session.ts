import { askYesNo } from "./prompt.js";
import { bold, cyan, dim, gray, green, red, yellow } from "./colors.js";
import type { AnswerValue, Checklist, Question, RecordedAnswer, Role, Section, SessionResult } from "./types.js";

/** The most questions a single session will ask, however many are eligible. */
export const MAX_QUESTIONS = 10;

/** Default priority for a question that doesn't declare one. */
const DEFAULT_PRIORITY = 50;

/** Pick the sections relevant to a role. With no role, every section is shown. */
export function filterSections(checklist: Checklist, role?: Role): Section[] {
  if (!role) return checklist.sections;
  return checklist.sections.filter((s) => s.roles.includes("shared") || s.roles.includes(role));
}

/** Whether a question applies to a given role. No roles (or no role) = applies. */
function questionMatchesRole(q: Question, role?: Role): boolean {
  if (!q.roles || q.roles.length === 0) return true;
  if (!role) return true;
  return q.roles.includes(role);
}

/** Keep only the questions in each section that match the role; drop empty sections. */
export function filterByRole(sections: Section[], role?: Role): Section[] {
  const out: Section[] = [];
  for (const section of sections) {
    const questions = section.questions.filter((q) => questionMatchesRole(q, role));
    if (questions.length) out.push({ ...section, questions });
  }
  return out;
}

/**
 * Tailor sections to a role and cap the total at `limit` questions, keeping the
 * highest-priority ones across all sections (ties break toward original order).
 * Section grouping and order are preserved; empty sections are dropped.
 */
export function selectSections(sections: Section[], role?: Role, limit = MAX_QUESTIONS): Section[] {
  const scoped = filterByRole(sections, role);

  const all: Question[] = [];
  for (const section of scoped) all.push(...section.questions);
  if (all.length <= limit) return scoped;

  const keep = new Set(
    all
      .map((q, order) => ({ q, order }))
      .sort((a, b) => (b.q.priority ?? DEFAULT_PRIORITY) - (a.q.priority ?? DEFAULT_PRIORITY) || a.order - b.order)
      .slice(0, limit)
      .map((e) => e.q),
  );

  const out: Section[] = [];
  for (const section of scoped) {
    const questions = section.questions.filter((q) => keep.has(q));
    if (questions.length) out.push({ ...section, questions });
  }
  return out;
}

function keyHint(): string {
  return (
    dim("Answer fast — ") +
    cyan("y") + dim(" yes · ") +
    cyan("n") + dim(" no · ") +
    cyan("s") + dim(" skip · ") +
    cyan("?") + dim(" why · ") +
    cyan("q") + dim(" quit")
  );
}

/** Run a checklist interactively over the given sections, collecting answers. */
export async function runSession(checklist: Checklist, sections: Section[]): Promise<SessionResult> {
  const answers: RecordedAnswer[] = [];
  const total = sections.reduce((n, s) => n + s.questions.length, 0);
  let i = 0;
  let aborted = false;

  console.log();
  console.log(bold(checklist.title));
  if (checklist.intro) console.log(dim(checklist.intro));
  console.log(keyHint());

  outer: for (const section of sections) {
    console.log();
    console.log("  " + bold(section.title));
    for (const q of section.questions) {
      i++;
      const counter = gray(`  ${String(i).padStart(2, " ")}/${total}`);
      process.stdout.write(`${counter} ${q.text} ${dim("[y/n/s] ")}`);

      const ans = await askYesNo(q.why);
      if (ans === "quit") {
        aborted = true;
        process.stdout.write("\n");
        break outer;
      }

      const flagged = ans === q.risky;
      answers.push({ question: q, section, value: ans, flagged });
      printResult(ans, flagged, q.why);
    }
  }

  return { answers, aborted };
}

function printResult(ans: AnswerValue, flagged: boolean, why?: string): void {
  let label: string;
  if (ans === "yes") label = green("✓ yes");
  else if (ans === "no") label = red("✗ no");
  else label = gray("– skip");

  let line = label;
  if (flagged) line += "  " + yellow("⚠ worth a second look");
  console.log(" " + line);

  if (flagged && why) console.log("     " + dim("↳ " + why));
}
