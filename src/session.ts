import { askYesNo } from "./prompt.js";
import { bold, cyan, dim, gray, green, red, yellow } from "./colors.js";
import type { AnswerValue, Checklist, RecordedAnswer, Role, Section, SessionResult } from "./types.js";

/** Pick the sections relevant to a role. With no role, every section is shown. */
export function filterSections(checklist: Checklist, role?: Role): Section[] {
  if (!role) return checklist.sections;
  return checklist.sections.filter((s) => s.roles.includes("shared") || s.roles.includes(role));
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
