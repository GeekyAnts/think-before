import readline from "node:readline";
import { bold, cyan, dim, green, red, yellow } from "./colors.js";
import { kindLabel } from "./detect.js";
import type { Checklist, Detection, RecordedAnswer, Role, Section, SessionResult } from "./types.js";

// A hand-rolled, zero-dependency full-screen TUI in the style of a classic
// text-mode installer: it takes over the alternate screen buffer, shows one
// boxed question at a time, and restores the original terminal on exit.

const ALT_ON = "\x1b[?1049h";
const ALT_OFF = "\x1b[?1049l";
const CURSOR_HIDE = "\x1b[?25l";
const CURSOR_SHOW = "\x1b[?25h";
const CLEAR = "\x1b[2J";

const pos = (row: number, col: number): string => `\x1b[${row};${col}H`;

function size(): { cols: number; rows: number } {
  return {
    cols: Math.max(40, process.stdout.columns || 80),
    rows: Math.max(15, process.stdout.rows || 24),
  };
}

// --- text helpers (operate on plain strings; styling is applied after) ---

function wrapText(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (line.length === 0) {
      line = word;
    } else if (line.length + 1 + word.length <= width) {
      line += " " + word;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/** Left-align plain text padded (or truncated) to exactly `width` columns. */
function fitL(width: number, s: string): string {
  if (s.length >= width) return s.slice(0, width);
  return s + " ".repeat(width - s.length);
}

/** Center plain text within exactly `width` columns. */
function fitC(width: number, s: string): string {
  if (s.length >= width) return s.slice(0, width);
  const lead = Math.floor((width - s.length) / 2);
  return " ".repeat(lead) + s + " ".repeat(width - s.length - lead);
}

/** Pad an already-styled string (whose visible width is `visible`) to `width`. */
function padStyled(styled: string, visible: number, width: number): string {
  return visible >= width ? styled : styled + " ".repeat(width - visible);
}

// --- low-level screen + input ---

let entered = false;
const keyQueue: string[] = [];
const keyWaiters: Array<(key: string) => void> = [];
let currentRender: (() => void) | null = null;

function onKeypress(str: string, key: readline.Key): void {
  let norm: string;
  if (key && key.ctrl && key.name === "c") norm = "quit";
  else if (key && key.name === "return") norm = "enter";
  else if (key && key.name === "escape") norm = "quit";
  else norm = (str || key?.name || "").toLowerCase();
  if (norm === "q") norm = "quit"; // q always quits, consistent with the hint
  if (!norm) return;

  const waiter = keyWaiters.shift();
  if (waiter) waiter(norm);
  else keyQueue.push(norm);
}

function nextKey(): Promise<string> {
  const queued = keyQueue.shift();
  if (queued !== undefined) return Promise.resolve(queued);
  return new Promise((resolve) => keyWaiters.push(resolve));
}

function onResize(): void {
  if (currentRender) currentRender();
}

function setup(): void {
  if (entered) return;
  entered = true;
  process.stdout.write(ALT_ON + CURSOR_HIDE + CLEAR);
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on("keypress", onKeypress);
  process.stdout.on("resize", onResize);
  process.on("exit", restore);
  process.on("SIGINT", onSigint);
  process.on("SIGTERM", onSigterm);
}

function onSigint(): void {
  restore();
  process.exit(130);
}

function onSigterm(): void {
  restore();
  process.exit(143);
}

/** Idempotent teardown — safe to call from finally, exit, and signal handlers. */
function restore(): void {
  if (!entered) return;
  entered = false;
  process.stdin.removeListener("keypress", onKeypress);
  process.stdout.removeListener("resize", onResize);
  process.removeListener("exit", restore);
  process.removeListener("SIGINT", onSigint);
  process.removeListener("SIGTERM", onSigterm);
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  process.stdin.pause();
  process.stdout.write(CURSOR_SHOW + ALT_OFF);
  currentRender = null;
}

// --- rendering ---

type BuildBody = (inner: number) => string[];
type BuildHint = (inner: number) => string;

function paint(title: string, buildBody: BuildBody, buildHint: BuildHint): void {
  currentRender = () => {
    const { cols, rows } = size();
    const inner = Math.max(24, Math.min(64, cols - 8));
    const panelWidth = inner + 4;
    const left = Math.max(1, Math.floor((cols - panelWidth) / 2));
    const bar = "═".repeat(panelWidth - 2);

    const body = buildBody(inner);
    const panel: string[] = [];
    panel.push(cyan("╔" + bar + "╗"));
    panel.push(cyan("║") + bold(fitC(panelWidth - 2, title)) + cyan("║"));
    panel.push(cyan("╠" + bar + "╣"));
    for (const line of body) panel.push(cyan("║") + " " + line + " " + cyan("║"));
    panel.push(cyan("╚" + bar + "╝"));

    const top = Math.max(0, Math.floor((rows - (panel.length + 2)) / 2));
    let out = CLEAR;
    panel.forEach((line, i) => {
      out += pos(top + i + 1, left + 1) + line;
    });
    out += pos(top + panel.length + 2, left + 1) + buildHint(inner);
    out += pos(rows, cols);
    process.stdout.write(out);
  };
  currentRender();
}

const blank = (inner: number): string => " ".repeat(inner);

function buttonsLine(inner: number): string {
  const defs: Array<[string, string]> = [["Yes", "y"], ["No", "n"], ["Skip", "s"]];
  const plain = defs.map(([label]) => `‹ ${label} ›`).join("   ");
  const lead = Math.max(0, Math.floor((inner - plain.length) / 2));
  const styled = defs
    .map(([label]) => "‹ " + bold(yellow(label[0]!)) + label.slice(1) + " ›")
    .join("   ");
  return padStyled(" ".repeat(lead) + styled, lead + plain.length, inner);
}

function progressHint(done: number, total: number): string {
  const keys =
    cyan("y") + dim(" yes  ") + cyan("n") + dim(" no  ") +
    cyan("s") + dim(" skip  ") + cyan("?") + dim(" why  ") + cyan("q") + dim(" quit");
  const width = 10;
  const filled = total > 0 ? Math.round((done / total) * width) : 0;
  const barbar = "█".repeat(filled) + "░".repeat(width - filled);
  return keys + dim("   [" + barbar + "] " + done + "/" + total);
}

// --- screens ---

function questionScreen(
  checklist: Checklist,
  section: Section,
  q: RecordedAnswer["question"],
  index: number,
  total: number,
  showWhy: boolean,
): void {
  paint(
    `think-before · ${checklist.id}`,
    (inner) => {
      const lines: string[] = [blank(inner)];
      lines.push(dim(fitL(inner, `Question ${index} / ${total}  ·  ${section.title}`)));
      lines.push(blank(inner));
      for (const w of wrapText(q.text, inner)) lines.push(fitL(inner, w));
      if (showWhy && q.why) {
        lines.push(blank(inner));
        const wrapped = wrapText(q.why, inner - 2);
        wrapped.forEach((w, i) => {
          const prefix = i === 0 ? "↳ " : "  ";
          lines.push(dim(fitL(inner, prefix + w)));
        });
      }
      lines.push(blank(inner));
      lines.push(buttonsLine(inner));
      lines.push(blank(inner));
      return lines;
    },
    () => progressHint(index, total),
  );
}

function infoScreen(title: string, bodyLines: Array<{ text: string; style?: (s: string) => string }>, hint: string): void {
  paint(
    title,
    (inner) => {
      const lines: string[] = [blank(inner)];
      for (const { text, style } of bodyLines) {
        const fitted = fitC(inner, text);
        lines.push(style ? style(fitted) : fitted);
      }
      lines.push(blank(inner));
      return lines;
    },
    (inner) => fitC(inner, hint),
  );
}

function roleScreen(): void {
  paint(
    "think-before · who are you?",
    (inner) => {
      const lines: string[] = [blank(inner)];
      lines.push(fitL(inner, "What's your role on this project?"));
      lines.push(blank(inner));
      const opts: Array<[string, string]> = [
        ["1", "Designer"],
        ["2", "Engineer / Architect"],
        ["3", "Developer"],
      ];
      for (const [key, label] of opts) {
        const plain = `    ${key}   ${label}`;
        const styled = "    " + bold(yellow(key)) + "   " + label;
        lines.push(padStyled(styled, plain.length, inner));
      }
      lines.push(blank(inner));
      lines.push(dim(fitL(inner, "Tailors the questions to you and is remembered next time.")));
      lines.push(blank(inner));
      return lines;
    },
    (inner) => fitC(inner, "1–3 to choose · q to skip"),
  );
}

// --- public entry ---

export interface TuiOptions {
  initialRole?: Role;
  needRole: boolean;
  detection?: Detection | undefined;
  buildSections: (role?: Role) => Section[];
}

export interface TuiOutcome {
  result: SessionResult;
  role?: Role;
}

const ROLE_BY_KEY: Record<string, Role> = { "1": "designer", "2": "engineer", "3": "developer" };

/**
 * Run a full-screen session. Optionally asks for the role first, shows a
 * welcome screen, then one question per screen, then a final screen. Always
 * restores the terminal, even on quit or error.
 */
export async function runTui(checklist: Checklist, opts: TuiOptions): Promise<TuiOutcome> {
  const answers: RecordedAnswer[] = [];
  let aborted = false;
  let role = opts.initialRole;

  setup();
  try {
    // 1. Role (only if we don't already know it).
    if (opts.needRole) {
      roleScreen();
      let picked = false;
      while (!picked) {
        const key = await nextKey();
        if (key === "quit") return finish();
        if (ROLE_BY_KEY[key]) {
          role = ROLE_BY_KEY[key];
          picked = true;
        }
      }
    }

    // 2. Welcome.
    const detectLine = opts.detection
      ? `Detected: ${kindLabel(opts.detection.kind)}` +
        (opts.detection.frameworks.length ? ` (${opts.detection.frameworks.join(", ")})` : "")
      : "No stack scan";
    infoScreen(
      `think-before · ${checklist.id}`,
      [
        { text: checklist.intro ?? "A focused pre-flight check.", style: dim },
        { text: "", style: dim },
        { text: detectLine, style: cyan },
        { text: role ? `Role: ${role}` : "Role: not set", style: dim },
      ],
      "Press any key to begin · q to quit",
    );
    if ((await nextKey()) === "quit") return finish();

    // 3. Questions.
    const sections = opts.buildSections(role);
    const total = sections.reduce((n, s) => n + s.questions.length, 0);
    let index = 0;

    for (const section of sections) {
      for (const q of section.questions) {
        index++;
        let showWhy = true;
        questionScreen(checklist, section, q, index, total, showWhy);
        let answered = false;
        while (!answered) {
          const key = await nextKey();
          if (key === "quit") {
            aborted = true;
            answered = true;
          } else if (key === "y" || key === "n" || key === "s" || key === "enter") {
            const value = key === "y" ? "yes" : key === "n" ? "no" : "skip";
            answers.push({ question: q, section, value, flagged: value === q.risky });
            answered = true;
          } else if (key === "?") {
            showWhy = !showWhy;
            questionScreen(checklist, section, q, index, total, showWhy);
          }
        }
        if (aborted) break;
      }
      if (aborted) break;
    }

    // 4. Final screen (only if they finished).
    if (!aborted) {
      const flagged = answers.filter((a) => a.flagged).length;
      const skipped = answers.filter((a) => a.value === "skip").length;
      infoScreen(
        "think-before · done",
        [
          {
            text: flagged > 0 ? `${flagged} answer${flagged === 1 ? "" : "s"} worth a second look` : "No flags raised — go build.",
            style: flagged > 0 ? yellow : green,
          },
          { text: "", style: dim },
          { text: `${answers.length} answered · ${skipped} skipped`, style: dim },
        ],
        "Press any key for your report · q to quit",
      );
      await nextKey();
    }

    return finish();
  } finally {
    restore();
  }

  function finish(): TuiOutcome {
    return { result: { answers, aborted }, role };
  }
}

/** Whether a full-screen TUI is viable (both ends are real terminals). */
export function tuiAvailable(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}
