import fs from "node:fs";
import path from "node:path";
import { bold, dim, gray, green, red, yellow } from "./colors.js";
import type { Checklist, RecordedAnswer, Section, SessionResult } from "./types.js";

export interface SummaryParts {
  flagged: RecordedAnswer[];
  skipped: RecordedAnswer[];
  yes: number;
  no: number;
}

/** Print the end-of-session summary to the terminal. Returns the tallied parts. */
export function printSummary(result: SessionResult): SummaryParts {
  const { answers, aborted } = result;
  const flagged = answers.filter((a) => a.flagged);
  const skipped = answers.filter((a) => a.value === "skip");
  const yes = answers.filter((a) => a.value === "yes").length;
  const no = answers.filter((a) => a.value === "no").length;

  console.log();
  console.log(bold("Summary"));
  if (aborted) console.log(dim("(session ended early — these are the answers you gave)"));
  console.log(
    "  " +
      green(`${yes} yes`) + dim(" · ") +
      red(`${no} no`) + dim(" · ") +
      gray(`${skipped.length} skipped`) + dim(" · ") +
      yellow(`${flagged.length} flagged`),
  );

  if (flagged.length) {
    console.log();
    console.log(yellow(bold("⚠ Worth a second look before you start:")));
    for (const a of flagged) {
      console.log("  " + yellow("•") + " " + a.question.text);
      if (a.question.why) console.log("    " + dim(a.question.why));
    }
  } else if (!aborted) {
    console.log();
    console.log(green("No flags raised — you've thought it through. Go build. ✨"));
  }

  if (skipped.length) {
    console.log();
    console.log(dim(`${skipped.length} skipped — treat those as open questions, not free passes.`));
  }

  return { flagged, skipped, yes, no };
}

/** A default, sortable report filename for the current moment. */
export function defaultReportName(checklist: Checklist, now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
  return `think-before-${checklist.id}-${stamp}.md`;
}

const MARK: Record<RecordedAnswer["value"], string> = {
  yes: "[x]",
  no: "[ ]",
  skip: "[ ]",
};

/** Render a Markdown report of the answers, grouped by section. */
export function buildMarkdown(checklist: Checklist, result: SessionResult, now: Date): string {
  const { answers, aborted } = result;
  const flagged = answers.filter((a) => a.flagged);
  const skipped = answers.filter((a) => a.value === "skip");
  const yes = answers.filter((a) => a.value === "yes").length;
  const no = answers.filter((a) => a.value === "no").length;

  const lines: string[] = [];
  lines.push(`# think-before — ${checklist.title}`);
  lines.push("");
  lines.push(`> Generated ${now.toISOString()}${aborted ? " (session ended early)" : ""}`);
  lines.push("");
  lines.push(
    `**${yes} yes · ${no} no · ${skipped.length} skipped · ${flagged.length} flagged**`,
  );
  lines.push("");

  if (flagged.length) {
    lines.push("## ⚠ Worth a second look");
    lines.push("");
    for (const a of flagged) {
      lines.push(`- **${a.question.text}** — answered _${a.value}_`);
      if (a.question.why) lines.push(`  - ${a.question.why}`);
    }
    lines.push("");
  }

  if (skipped.length) {
    lines.push("## ❓ Open questions (skipped)");
    lines.push("");
    for (const a of skipped) lines.push(`- ${a.question.text}`);
    lines.push("");
  }

  lines.push("## All answers");
  lines.push("");

  // Group answers back under their section, preserving order.
  const bySection = new Map<string, { section: Section; items: RecordedAnswer[] }>();
  for (const a of answers) {
    const entry = bySection.get(a.section.id) ?? { section: a.section, items: [] };
    entry.items.push(a);
    bySection.set(a.section.id, entry);
  }
  for (const { section, items } of bySection.values()) {
    lines.push(`### ${section.title}`);
    lines.push("");
    for (const a of items) {
      const flag = a.flagged ? " ⚠" : "";
      const note = a.value === "skip" ? " _(skipped)_" : ` _(${a.value})_`;
      lines.push(`- ${MARK[a.value]} ${a.question.text}${note}${flag}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

/** Write the report to disk, returning the resolved path. */
export function saveReport(filePath: string, content: string): string {
  const resolved = path.resolve(process.cwd(), filePath);
  fs.writeFileSync(resolved, content, "utf8");
  return resolved;
}

/** Print a checklist as plain text (for `--list`) without running a session. */
export function printList(checklist: Checklist, sections: Section[]): void {
  console.log();
  console.log(bold(checklist.title));
  if (checklist.intro) console.log(dim(checklist.intro));
  for (const section of sections) {
    console.log();
    console.log("  " + bold(section.title));
    for (const q of section.questions) {
      console.log("    - [ ] " + q.text);
      if (q.why) console.log("          " + dim(q.why));
    }
  }
  console.log();
}
