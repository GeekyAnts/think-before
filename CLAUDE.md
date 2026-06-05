# CLAUDE.md

Guidance for working in this repository.

## What this is

`think-before` — a small, **zero-runtime-dependency** TypeScript CLI published to npm. It walks a developer through a fast yes/no checklist *before* they make a change, so the side-effects of "simple" changes surface on the whiteboard instead of in production.

- **`quick` mode (default)** — blast-radius questions for the "I'm about to touch the big app" moment.
- **`full` mode** — pre-development discovery questions.

Both modes are **role-tailored and capped at 10 questions** (`MAX_QUESTIONS` in `src/session.ts`). Every `Question` declares the `roles` it applies to (omit = everyone) and a `priority`; `--role designer|engineer|developer` filters to the matching questions, and when more than 10 are eligible the highest-priority ones win. The aim is ~5 shared fundamentals + ~5 role-specialty per role.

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
| `src/checklists.ts` | **The content.** The `quick` and `full` checklist data. This is where base questions are added/edited. Each question carries `roles` (omit = everyone) + `priority` (higher = asked first). Sections are now purely thematic grouping (`roles: ["shared"]`); role logic lives on the questions. |
| `src/detect.ts` | Read-only project scan. `detectProject`/`safeDetect` classify the cwd as frontend/backend/fullstack/unknown by matching framework deps + marker files; `kindLabel` formats it. |
| `src/stack.ts` | The stack-specific question bank. `stackSection(detection, role)` builds an extra `Section` of questions relevant to the detected stack, filtered by role. |
| `src/config.ts` | User-level persistence at `~/.config/think-before/config.json` (honors `$XDG_CONFIG_HOME`). Stores per-project role + detection. |
| `src/prompt.ts` | Single-keypress prompts: `askYesNo` and `askChoice` (role picker), with a shared non-TTY line-reader fallback for piped/CI input. Used by **line mode**. |
| `src/tui.ts` | The full-screen (alternate-screen-buffer) installer-style UI. `runTui` drives role → welcome → one boxed question per screen → final, and **always restores the terminal**. `tuiAvailable()` gates it on a real TTY. |
| `src/session.ts` | `runSession` (drives the **line-mode** prompts, records + flags answers); `filterSections` (section-level role filter); `filterByRole` (per-question role filter) + `selectSections` (role filter then cap to the top `MAX_QUESTIONS` by priority). |
| `src/report.ts` | Terminal summary (`printSummary`), Markdown report (`buildMarkdown`/`saveReport`), and `printList`. |
| `src/cli.ts` | Entry point (`bin`). Arg parsing, help/version, detection, role resolution + persistence, `config` mode, orchestration, save logic. |
| `src/index.ts` | Public library API (re-exports for programmatic use). |

Data flow: `cli` parses args → `safeDetect(cwd)` → resolve role (flag > saved config) → **branch on TUI vs line mode**:
- **TUI** (default on a real TTY): `runTui` asks for role if unknown, shows a welcome/detection screen, runs the questions full-screen, returns the `SessionResult` + chosen role. `cli` then persists, and prints the detection banner + `printSummary` into the *restored* terminal.
- **Line mode** (piped/non-TTY, or `--no-tui`): `askRole` if needed → banner → `runSession`.

Both then share `printSummary` → optional `buildMarkdown`/`saveReport`. Sections are built by two shared closures in `cli.ts`: `roleSections(role)` (`filterSections` + append `stackSection` + `filterByRole`) is the full role-relevant set, and `buildSections(role)` wraps it in `selectSections` to cap at 10. Sessions (TUI + line) use `buildSections`; `--list` uses `roleSections` (uncapped, the full reference for a role) and always uses line mode.

## Conventions & gotchas

- **Editing questions:** each `Question` declares `risky: "yes" | "no"` (which answer raises a flag), an optional `why` (shown on `?` and beside flags), the `roles` it applies to (omit = everyone), and a `priority`. Keep questions phrased so a yes/no answer is meaningful. Most `full` questions are "Have you / do you know…" so a `no` is the gap. **Mind the cap:** only the top `MAX_QUESTIONS` (10) by priority per role are asked — when adding a question, set a priority that reflects whether it should displace an existing one for that role. Aim to keep each role at roughly 5 shared + 5 specialty in the top 10 (eyeball it with `--role X --list` for the full set and a piped session for the capped set).
- **Stack questions** live in `src/stack.ts` as `CANDIDATES`, each with `roles` (who it applies to), a `when(detection)` predicate, and a `priority` (last arg to the `q()` helper) so they compete with base questions for the 10 slots. To support a new framework, add its dep/marker to the maps in `src/detect.ts`; to add a tailored question, add a `CANDIDATES` entry. Detection is **read-only and must never throw** — `safeDetect` swallows errors, and `detectProject` only reads a handful of manifest files + checks marker folders (it peeks one level into `apps/`/`packages/`/`services/` for monorepos).
- **Config persistence is best-effort:** `saveConfig` may fail on a read-only home; `cli.ts` wraps it in try/catch and continues. Don't make a run depend on config being writable. Tests should set `XDG_CONFIG_HOME` to a temp dir to avoid touching the real `~/.config`.
- **Role** is resolved as: `--role` flag > saved per-project role > `defaultRole` > interactive `askChoice` (TTY only). In non-TTY with nothing saved, role stays `undefined` — then **all** questions are eligible and the cap returns a cross-role top 10 (a sensible "pick a role for a tailored set" fallback). Role now drives **both** modes via per-question `roles` (not just the stack section), so don't reintroduce the old "role only affects full mode" guard.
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

**Publish via GitHub Actions, not from your laptop.** `.github/workflows/release.yml` publishes to npm when a `vX.Y.Z` tag is pushed. It uses an org **Automation** npm token (repo secret `NPM_TOKEN`) which bypasses 2FA/OTP — a local `npm publish` will fail on an OTP prompt. The workflow verifies the tag matches `package.json` version, builds, publishes with `--provenance`, and creates a GitHub Release.

To cut a release:

```bash
npm version patch         # (or minor/major) bumps package.json + makes a vX.Y.Z commit & tag
git push --follow-tags    # pushing the tag triggers the Release workflow
```

If the version was already bumped by hand (package.json edited, committed), just tag and push the tag to match:

```bash
git tag v$(node -p "require('./package.json').version")
git push --follow-tags
```
