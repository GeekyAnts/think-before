# CLAUDE.md

Guidance for working in this repository.

## What this is

`think-before` — a small, **zero-runtime-dependency** TypeScript CLI published to npm. It walks a developer through a fast yes/no checklist *before* they make a change, so the side-effects of "simple" changes surface on the whiteboard instead of in production.

- **`quick` mode (default)** — ~15 blast-radius questions for the "I'm about to touch the big app" moment.
- **`full` mode** — a full pre-development discovery checklist, with `--role designer|engineer|developer` to filter (shared sections always shown).

Answers are single keypresses (`y`/`n`/`s`/`?`/`q`). On a real terminal it runs **full-screen** (alternate screen buffer, classic-installer style, one boxed question at a time); piped/non-TTY input auto-falls back to scrolling **line mode**. Risky answers get flagged; the user gets a summary and an optional Markdown report.

It also **scans the cwd** to detect frontend/backend/full-stack (+ frameworks) and appends a stack-relevant question section, and **remembers the user's role** per project in `~/.config/think-before/`. See `config` mode and `--no-detect`/`--reset-role`.

## Commands

```bash
npm install        # install dev deps (typescript, @types/node)
npm run build      # tsc → dist/
npm run dev        # build + run the CLI (pass args after --, e.g. npm run dev -- full)
npm start          # run the built CLI (dist/cli.js)
npm run clean      # rm -rf dist
node dist/cli.js --help        # all CLI options
```

There is **no test suite or linter** configured yet. Verification is done by running the CLI (see below).

## Architecture

ESM, `module: NodeNext`. Source in `src/`, compiled to `dist/`. Relative imports use `.js` extensions (required by NodeNext) even though the source is `.ts`.

| File | Responsibility |
| --- | --- |
| `src/types.ts` | All shared types (`Question`, `Section`, `Checklist`, `RecordedAnswer`, `SessionResult`, `Role`, `Detection`, `ProjectKind`, `Config`, `ProjectRecord`). |
| `src/checklists.ts` | **The content.** The `quick` and `full` checklist data. This is where base questions are added/edited. |
| `src/detect.ts` | Read-only project scan. `detectProject`/`safeDetect` classify the cwd as frontend/backend/fullstack/unknown by matching framework deps + marker files; `kindLabel` formats it. |
| `src/stack.ts` | The stack-specific question bank. `stackSection(detection, role)` builds an extra `Section` of questions relevant to the detected stack, filtered by role. |
| `src/config.ts` | User-level persistence at `~/.config/think-before/config.json` (honors `$XDG_CONFIG_HOME`). Stores per-project role + detection. |
| `src/prompt.ts` | Single-keypress prompts: `askYesNo` and `askChoice` (role picker), with a shared non-TTY line-reader fallback for piped/CI input. Used by **line mode**. |
| `src/tui.ts` | The full-screen (alternate-screen-buffer) installer-style UI. `runTui` drives role → welcome → one boxed question per screen → final, and **always restores the terminal**. `tuiAvailable()` gates it on a real TTY. |
| `src/session.ts` | `runSession` (drives the **line-mode** prompts, records + flags answers) and `filterSections` (role filtering). |
| `src/report.ts` | Terminal summary (`printSummary`), Markdown report (`buildMarkdown`/`saveReport`), and `printList`. |
| `src/cli.ts` | Entry point (`bin`). Arg parsing, help/version, detection, role resolution + persistence, `config` mode, orchestration, save logic. |
| `src/index.ts` | Public library API (re-exports for programmatic use). |

Data flow: `cli` parses args → `safeDetect(cwd)` → resolve role (flag > saved config) → **branch on TUI vs line mode**:
- **TUI** (default on a real TTY): `runTui` asks for role if unknown, shows a welcome/detection screen, runs the questions full-screen, returns the `SessionResult` + chosen role. `cli` then persists, and prints the detection banner + `printSummary` into the *restored* terminal.
- **Line mode** (piped/non-TTY, or `--no-tui`): `askRole` if needed → banner → `runSession`.

Both then share `printSummary` → optional `buildMarkdown`/`saveReport`. Sections are built by a shared `buildSections(role)` closure (`filterSections` + append `stackSection`) so both modes stay in sync. `--list` always uses line mode.

## Conventions & gotchas

- **Editing questions:** each `Question` declares `risky: "yes" | "no"` (which answer raises a flag) and an optional `why` (shown on `?` and beside flags). Keep questions phrased so a yes/no answer is meaningful. Most `full` questions are "Have you / do you know…" so a `no` is the gap.
- **Stack questions** live in `src/stack.ts` as `CANDIDATES`, each with `roles` (who it applies to) and a `when(detection)` predicate. To support a new framework, add its dep/marker to the maps in `src/detect.ts`; to add a tailored question, add a `CANDIDATES` entry. Detection is **read-only and must never throw** — `safeDetect` swallows errors, and `detectProject` only reads a handful of manifest files + checks marker folders (it peeks one level into `apps/`/`packages/`/`services/` for monorepos).
- **Config persistence is best-effort:** `saveConfig` may fail on a read-only home; `cli.ts` wraps it in try/catch and continues. Don't make a run depend on config being writable. Tests should set `XDG_CONFIG_HOME` to a temp dir to avoid touching the real `~/.config`.
- **Role** is resolved as: `--role` flag > saved per-project role > `defaultRole` > interactive `askChoice` (TTY only). In non-TTY with nothing saved, role stays `undefined` (all sections shown). Role now affects `quick` mode too (it filters the stack section), so don't reintroduce the old "role only affects full mode" guard.
- **Zero runtime dependencies — keep it that way.** Colors are hand-rolled ANSI in `colors.ts`; prompts use Node's `readline` directly. Don't add runtime deps without a strong reason.
- **Non-TTY input** uses ONE shared `readline` interface (`src/prompt.ts`). Do not create a `readline` interface per question — that drops buffered piped input. Call `closeInput()` at the end so the process can exit.
- **TUI terminal restoration is sacred.** `src/tui.ts` enters the alternate screen + raw mode + hides the cursor; `restore()` must undo all of it. It's idempotent and wired to `finally`, `process.on("exit")`, and SIGINT/SIGTERM handlers — keep all those paths. In raw mode `Ctrl-C` arrives as a `ctrl+c` *keypress* (ISIG is off), normalized to `"quit"` like `q`; the signal handlers are backstops. If you add a new early-return/throw inside `runTui`, the `finally` already covers it — don't bypass it. Testing the TUI needs a PTY (`expect`); piped input can't exercise it (it falls back to line mode by design).
- **The TUI is full-screen-only on a real TTY.** `tuiAvailable()` requires both stdin and stdout to be TTYs; otherwise line mode. The CI smoke test pipes input, so it always hits line mode — keep that path working.
- **`dev` is build-then-run**, not a TS-source runner: Node's native type-stripping does not remap `.js` imports to `.ts` source, so `node src/cli.ts` fails. Don't switch `dev` back to running `.ts` directly without adding `tsx`/`ts-node`.
- **`new Date()` is fine here** (normal Node runtime). The report timestamp is passed into `buildMarkdown(checklist, result, now)` rather than created inside, to keep that function pure/testable.

## Verifying changes

Build, then exercise the real paths (the interactive prompt has a non-TTY fallback, so piping works):

```bash
npm run build
node dist/cli.js --list                                   # print without prompting
printf 'y\nn\ny\n' | node dist/cli.js quick --no-color     # piped session
yes y | node dist/cli.js full --role engineer --no-save    # full mode, one role
node dist/cli.js wat                                       # error path (exit 1)
```

## Publishing

Published as **`@geekyants/think-before`** (scoped). The installed binary is still just `think-before`.

`prepublishOnly` runs the build. `files` ships only `dist/`, `README.md`, `LICENSE`. `publishConfig.access` is `public` so the scoped package publishes publicly (scoped packages default to private/paid).

```bash
npm login                 # must be a member of the @geekyants npm org
npm publish               # access:public is already set in package.json
```
