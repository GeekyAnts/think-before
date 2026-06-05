#!/usr/bin/env node
import fs from "node:fs";
import { checklists } from "./checklists.js";
import { filterSections, runSession } from "./session.js";
import { buildMarkdown, defaultReportName, printList, printSummary, saveReport } from "./report.js";
import { askYesNo, closeInput } from "./prompt.js";
import { bold, cyan, dim, green, setColor, yellow } from "./colors.js";
import type { Role } from "./types.js";

const VALID_ROLES: Role[] = ["designer", "engineer", "developer", "shared"];

interface Options {
  mode: string;
  role?: Role;
  saveMode: "prompt" | "auto" | "off";
  savePath?: string;
  list: boolean;
  color: boolean;
}

function readVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    return typeof pkg.version === "string" ? pkg.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function printHelp(): void {
  const b = bold;
  console.log(`
${b("think-before")} — a fast yes/no reflection before you change something.

${b("Usage")}
  think-before [mode] [options]

${b("Modes")}
  quick            Blast-radius check for a small change ${dim("(default)")}
  full             Full pre-development discovery checklist

${b("Options")}
  --role <r>       In full mode, show shared + one role: designer | engineer | developer
  --save [file]    Save a Markdown report (optionally to <file>) without asking
  --no-save        Don't save and don't ask
  --list           Print the checklist and exit (no prompts)
  --no-color       Disable colored output
  -v, --version    Print version
  -h, --help       Show this help

${b("Keys during a session")}
  ${cyan("y")} yes · ${cyan("n")} no · ${cyan("s")} skip · ${cyan("?")} why this matters · ${cyan("q")} quit

${b("Examples")}
  npx @geekyants/think-before
  npx @geekyants/think-before full
  npx @geekyants/think-before full --role engineer
  npx @geekyants/think-before quick --save
`);
}

function parseArgs(argv: string[]): Options {
  const opts: Options = { mode: "quick", saveMode: "prompt", list: false, color: true };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "-h":
      case "--help":
        printHelp();
        process.exit(0);
        break;
      case "-v":
      case "--version":
        console.log(readVersion());
        process.exit(0);
        break;
      case "--list":
        opts.list = true;
        break;
      case "--no-color":
        opts.color = false;
        break;
      case "--no-save":
        opts.saveMode = "off";
        break;
      case "--save": {
        opts.saveMode = "auto";
        const next = argv[i + 1];
        if (next && !next.startsWith("-")) {
          opts.savePath = next;
          i++;
        }
        break;
      }
      case "--role": {
        const next = argv[i + 1];
        if (!next || !VALID_ROLES.includes(next as Role)) {
          fail(`--role must be one of: ${VALID_ROLES.filter((r) => r !== "shared").join(", ")}`);
        }
        opts.role = next as Role;
        i++;
        break;
      }
      default:
        if (arg && arg.startsWith("-")) {
          fail(`Unknown option: ${arg}`);
        } else if (arg) {
          opts.mode = arg;
        }
    }
  }

  return opts;
}

function fail(message: string): never {
  console.error(yellow("think-before: ") + message);
  console.error(dim("Run `think-before --help` for usage."));
  process.exit(1);
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.color) setColor(false);

  const checklist = checklists[opts.mode];
  if (!checklist) {
    fail(`Unknown mode: ${opts.mode}. Try "quick" or "full".`);
  }

  if (opts.role && opts.mode !== "full") {
    console.error(dim("note: --role only affects full mode; ignoring it for quick mode.\n"));
    opts.role = undefined;
  }

  const sections = filterSections(checklist, opts.role);

  if (opts.list) {
    printList(checklist, sections);
    return;
  }

  const result = await runSession(checklist, sections);
  printSummary(result);

  // Nothing to save if the user quit before answering anything.
  if (result.answers.length === 0) return;

  await maybeSave(opts, checklist, result);

  console.log();
}

async function maybeSave(
  opts: Options,
  checklist: (typeof checklists)[string],
  result: Awaited<ReturnType<typeof runSession>>,
): Promise<void> {
  if (opts.saveMode === "off") return;

  let shouldSave = opts.saveMode === "auto";
  if (opts.saveMode === "prompt") {
    console.log();
    process.stdout.write(dim("Save a Markdown report? ") + dim("[y/N] "));
    const ans = await askYesNo();
    process.stdout.write("\n");
    shouldSave = ans === "yes";
  }
  if (!shouldSave) return;

  const now = new Date();
  const fileName = opts.savePath ?? defaultReportName(checklist, now);
  const md = buildMarkdown(checklist, result, now);
  try {
    const saved = saveReport(fileName, md);
    console.log(green("✓ saved ") + saved);
  } catch (err) {
    console.error(yellow("Could not save report: ") + (err as Error).message);
  }
}

main()
  .then(() => closeInput())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
