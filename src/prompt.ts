import readline from "node:readline";
import { dim } from "./colors.js";
import type { AnswerValue } from "./types.js";

export type AnswerOrQuit = AnswerValue | "quit";

/**
 * Ask a single yes/no/skip question and resolve on the first keypress.
 *
 *   y → yes      n → no      s / Enter → skip
 *   ? → print "why this matters" and keep waiting
 *   q / Esc / Ctrl-C → quit
 *
 * Falls back to line input when stdin is not a TTY (piped/CI), so the tool
 * still works in non-interactive contexts.
 */
export function askYesNo(why?: string): Promise<AnswerOrQuit> {
  const stdin = process.stdin;
  if (!stdin.isTTY) return askLine();

  return new Promise<AnswerOrQuit>((resolve) => {
    readline.emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();

    const cleanup = () => {
      stdin.removeListener("keypress", onKey);
      stdin.setRawMode(false);
      stdin.pause();
    };

    const onKey = (str: string, key: readline.Key) => {
      if (key && key.ctrl && key.name === "c") {
        cleanup();
        resolve("quit");
        return;
      }
      const k = (str || "").toLowerCase();
      if (k === "y") {
        cleanup();
        resolve("yes");
      } else if (k === "n") {
        cleanup();
        resolve("no");
      } else if (k === "s" || (key && key.name === "return")) {
        cleanup();
        resolve("skip");
      } else if (k === "q" || (key && key.name === "escape")) {
        cleanup();
        resolve("quit");
      } else if (k === "?" && why) {
        process.stdout.write("\n     " + dim("↳ " + why) + "\n     ");
      }
    };

    stdin.on("keypress", onKey);
  });
}

// --- Non-TTY line reader -------------------------------------------------
// A single shared readline interface, reused across all questions. Creating
// one per question drops buffered lines from piped input, so we keep one and
// hand out lines to waiters in order.

let lineRl: readline.Interface | null = null;
const lineQueue: string[] = [];
const waiters: Array<(line: string | null) => void> = [];

function ensureLineReader(): void {
  if (lineRl) return;
  lineRl = readline.createInterface({ input: process.stdin });
  lineRl.on("line", (line) => {
    const waiter = waiters.shift();
    if (waiter) waiter(line);
    else lineQueue.push(line);
  });
  lineRl.on("close", () => {
    while (waiters.length) waiters.shift()?.(null);
  });
}

function readLineOnce(): Promise<string | null> {
  ensureLineReader();
  const queued = lineQueue.shift();
  if (queued !== undefined) return Promise.resolve(queued);
  return new Promise((resolve) => waiters.push(resolve));
}

/**
 * Ask the user to pick one of a set of single-character keys (e.g. ["1","2","3"]).
 * Resolves the chosen key, or "quit" on q/Esc/Ctrl-C/EOF. Non-TTY input reads a
 * line and matches its first relevant character.
 */
export function askChoice(keys: string[]): Promise<string | "quit"> {
  const allowed = keys.map((k) => k.toLowerCase());
  const stdin = process.stdin;

  if (!stdin.isTTY) {
    return readLineOnce().then((line) => {
      if (line === null) return "quit";
      const text = line.trim().toLowerCase();
      if (text.startsWith("q")) return "quit";
      const hit = [...text].find((ch) => allowed.includes(ch));
      return hit ?? "quit";
    });
  }

  return new Promise<string | "quit">((resolve) => {
    readline.emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();

    const cleanup = () => {
      stdin.removeListener("keypress", onKey);
      stdin.setRawMode(false);
      stdin.pause();
    };

    const onKey = (str: string, key: readline.Key) => {
      if (key && key.ctrl && key.name === "c") {
        cleanup();
        resolve("quit");
        return;
      }
      const k = (str || "").toLowerCase();
      if (k === "q" || (key && key.name === "escape")) {
        cleanup();
        resolve("quit");
      } else if (allowed.includes(k)) {
        cleanup();
        resolve(k);
      }
    };

    stdin.on("keypress", onKey);
  });
}

function askLine(): Promise<AnswerOrQuit> {
  return readLineOnce().then((line) => {
    if (line === null) return "quit"; // EOF
    const k = line.trim().toLowerCase();
    if (k.startsWith("y")) return "yes";
    if (k.startsWith("n")) return "no";
    if (k.startsWith("q")) return "quit";
    return "skip";
  });
}

/** Release the shared line reader so the process can exit (non-TTY only). */
export function closeInput(): void {
  if (lineRl) {
    lineRl.close();
    lineRl = null;
  }
}
