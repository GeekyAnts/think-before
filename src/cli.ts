#!/usr/bin/env node
import fs from "node:fs";
import { checklists } from "./checklists.js";
import { filterByRole, filterSections, runSession, selectSections } from "./session.js";
import { buildMarkdown, defaultReportName, printList, printSummary, saveReport } from "./report.js";
import { askChoice, askYesNo, closeInput } from "./prompt.js";
import { kindLabel, safeDetect } from "./detect.js";
import { configPath, loadConfig, saveConfig, setProjectRecord } from "./config.js";
import { stackSection } from "./stack.js";
import { runTui, tuiAvailable } from "./tui.js";
import { bold, cyan, dim, green, setColor, yellow } from "./colors.js";
import type { Checklist, Config, Detection, Role, Section, SessionResult } from "./types.js";

const VALID_ROLES: Role[] = ["designer", "engineer", "developer", "shared"];

interface Options {
  mode: string;
  role?: Role;
  saveMode: "prompt" | "auto" | "off";
  savePath?: string;
  list: boolean;
  color: boolean;
  detect: boolean;
  resetRole: boolean;
  /** true = force full-screen, false = force line mode, undefined = auto. */
  tui?: boolean;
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
  config           Show stored config + what was detected here

${b("Options")}
  --role <r>       Set your role: designer | engineer | developer (remembered per project)
  --reset-role     Forget the saved role and ask again
  --no-detect      Skip the project scan and stack-specific questions
  --no-tui         Use the classic scrolling line mode instead of full-screen
  --tui            Force full-screen mode
  --save [file]    Save a Markdown report (optionally to <file>) without asking
  --no-save        Don't save and don't ask
  --list           Print the checklist and exit (no prompts)
  --no-color       Disable colored output
  -v, --version    Print version
  -h, --help       Show this help

${b("Smart questions")}
  think-before scans the working directory, detects whether it's frontend,
  backend, or full-stack (React, Next, Express, Django, Rails, …), and adds
  stack-relevant questions. Your role + the detection are saved to
  ${dim(configPath())}
  so you're not asked again next time.

${b("Keys during a session")}
  ${cyan("y")} yes · ${cyan("n")} no · ${cyan("s")} skip · ${cyan("?")} why this matters · ${cyan("q")} quit

${b("Examples")}
  npx @geekyants/think-before
  npx @geekyants/think-before full
  npx @geekyants/think-before full --role engineer
  npx @geekyants/think-before quick --save
  npx @geekyants/think-before config
`);
}

function parseArgs(argv: string[]): Options {
  const opts: Options = {
    mode: "quick",
    saveMode: "prompt",
    list: false,
    color: true,
    detect: true,
    resetRole: false,
  };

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
      case "--no-detect":
        opts.detect = false;
        break;
      case "--reset-role":
        opts.resetRole = true;
        break;
      case "--tui":
        opts.tui = true;
        break;
      case "--no-tui":
        opts.tui = false;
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

const ROLE_CHOICES: Array<{ key: string; label: string; value: Role }> = [
  { key: "1", label: "Designer", value: "designer" },
  { key: "2", label: "Engineer / Architect", value: "engineer" },
  { key: "3", label: "Developer", value: "developer" },
];

async function askRole(): Promise<Role | undefined> {
  console.log();
  console.log(bold("What's your role on this project?"));
  console.log(
    "  " +
      ROLE_CHOICES.map((c) => cyan(c.key) + dim(" " + c.label)).join("   "),
  );
  process.stdout.write(dim("Pick 1–3 (or q to skip) "));
  const key = await askChoice(ROLE_CHOICES.map((c) => c.key));
  process.stdout.write("\n");
  return ROLE_CHOICES.find((c) => c.key === key)?.value;
}

function printDetection(detection: Detection, role?: Role): void {
  const parts = [cyan(kindLabel(detection.kind))];
  if (detection.frameworks.length) parts.push(dim(detection.frameworks.join(", ")));
  let line = dim("Detected ") + parts.join(dim(" · "));
  if (role) line += dim("  ·  role: ") + cyan(role);
  console.log();
  console.log(line);
}

function printConfig(cwd: string): void {
  const cfg = loadConfig();
  const rec = cfg.projects[cwd];
  const detection = safeDetect(cwd);

  console.log();
  console.log(bold("think-before config"));
  console.log(dim("  file:          ") + configPath());
  console.log(dim("  default role:  ") + (cfg.defaultRole ?? dim("—")));
  console.log(dim("  projects saved: ") + Object.keys(cfg.projects).length);

  console.log();
  console.log(bold("This project") + dim("  " + cwd));
  if (detection) {
    const fw = detection.frameworks.length ? ` (${detection.frameworks.join(", ")})` : "";
    console.log(dim("  detected:   ") + kindLabel(detection.kind) + fw);
    console.log(dim("  signals:    ") + (detection.signals.join(", ") || dim("none")));
    console.log(
      dim("  flags:      ") +
        `database: ${detection.hasDatabase}, tests: ${detection.hasTests}, docker: ${detection.hasDocker}, monorepo: ${detection.isMonorepo}`,
    );
  }
  console.log(dim("  saved role: ") + (rec?.role ?? dim("—")));
  console.log();
}

function persist(cfg: Config, cwd: string, role: Role | undefined, detection: Detection | undefined): void {
  setProjectRecord(cfg, cwd, {
    role,
    kind: detection?.kind,
    frameworks: detection?.frameworks,
    updatedAt: new Date().toISOString(),
  });
  try {
    saveConfig(cfg);
  } catch {
    /* read-only home; carry on without persistence */
  }
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.color) setColor(false);

  const cwd = process.cwd();

  if (opts.mode === "config") {
    printConfig(cwd);
    return;
  }

  const checklist = checklists[opts.mode];
  if (!checklist) {
    fail(`Unknown mode: ${opts.mode}. Try "quick", "full", or "config".`);
  }

  const detection = opts.detect ? safeDetect(cwd) : undefined;

  // Resolve role: explicit flag > saved (unless resetting). May still be unset.
  const cfg = loadConfig();
  const saved = cfg.projects[cwd];
  let role = opts.role;
  if (!role && !opts.resetRole) role = saved?.role ?? cfg.defaultRole;

  // The role-relevant questions for this checklist + detected stack, before any
  // cap is applied. Used as-is by --list (the full reference for a role).
  const roleSections = (r?: Role): Section[] => {
    let sections = filterSections(checklist, r);
    if (detection) {
      const extra = stackSection(detection, r);
      if (extra) sections = [...sections, extra];
    }
    return filterByRole(sections, r);
  };

  // What a session actually asks: the role-relevant questions, capped at the
  // highest-priority MAX_QUESTIONS.
  const buildSections = (r?: Role): Section[] => selectSections(roleSections(r), r);

  // --list never prompts and never goes full-screen; show the full role set.
  if (opts.list) {
    persist(cfg, cwd, role, detection);
    if (detection) printDetection(detection, role);
    printList(checklist, roleSections(role));
    return;
  }

  const useTui = opts.tui === true || (opts.tui === undefined && tuiAvailable());

  let result: SessionResult;

  if (useTui) {
    const outcome = await runTui(checklist, {
      initialRole: opts.resetRole ? undefined : role,
      needRole: !role || opts.resetRole,
      detection,
      buildSections,
    });
    role = outcome.role;
    result = outcome.result;
    persist(cfg, cwd, role, detection);
    // Print a persistent record into the restored terminal.
    if (detection) printDetection(detection, role);
    printSummary(result);
  } else {
    const interactive = Boolean(process.stdin.isTTY);
    let askedRole = false;
    if ((!role && interactive) || (opts.resetRole && interactive)) {
      role = await askRole();
      askedRole = true;
    }
    persist(cfg, cwd, role, detection);
    if (askedRole && role) {
      console.log(dim("Saved to " + configPath() + " — change later with --reset-role."));
    }
    if (detection) printDetection(detection, role);
    result = await runSession(checklist, buildSections(role));
    printSummary(result);
  }

  // Nothing to save if the user quit before answering anything.
  if (result.answers.length === 0) return;

  await maybeSave(opts, checklist, result);

  console.log();
}

async function maybeSave(opts: Options, checklist: Checklist, result: SessionResult): Promise<void> {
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
