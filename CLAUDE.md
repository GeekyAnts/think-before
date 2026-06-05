# CLAUDE.md

Guidance for working in this repository.

## What this is

`think-before` — a small, **zero-runtime-dependency** TypeScript CLI published to npm. It walks a developer through a fast yes/no checklist *before* they make a change, so the side-effects of "simple" changes surface on the whiteboard instead of in production.

- **`quick` mode (default)** — ~15 blast-radius questions for the "I'm about to touch the big app" moment.
- **`full` mode** — a full pre-development discovery checklist, with `--role designer|engineer|developer` to filter (shared sections always shown).

Answers are single keypresses (`y`/`n`/`s`/`?`/`q`). Risky answers get flagged; the user gets a summary and an optional Markdown report.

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
| `src/types.ts` | All shared types (`Question`, `Section`, `Checklist`, `RecordedAnswer`, `SessionResult`, `Role`). |
| `src/checklists.ts` | **The content.** The `quick` and `full` checklist data. This is where questions are added/edited. |
| `src/prompt.ts` | Single-keypress prompt (`askYesNo`) with a non-TTY line-reader fallback for piped/CI input. |
| `src/session.ts` | `runSession` (drives the prompts, records + flags answers) and `filterSections` (role filtering). |
| `src/report.ts` | Terminal summary (`printSummary`), Markdown report (`buildMarkdown`/`saveReport`), and `printList`. |
| `src/cli.ts` | Entry point (`bin`). Arg parsing, help/version, orchestration, save logic. |
| `src/index.ts` | Public library API (re-exports for programmatic use). |

Data flow: `cli` parses args → picks a `Checklist` from `checklists` → `filterSections` → `runSession` → `printSummary` → optional `buildMarkdown`/`saveReport`.

## Conventions & gotchas

- **Editing questions:** each `Question` declares `risky: "yes" | "no"` (which answer raises a flag) and an optional `why` (shown on `?` and beside flags). Keep questions phrased so a yes/no answer is meaningful. Most `full` questions are "Have you / do you know…" so a `no` is the gap.
- **Zero runtime dependencies — keep it that way.** Colors are hand-rolled ANSI in `colors.ts`; prompts use Node's `readline` directly. Don't add runtime deps without a strong reason.
- **Non-TTY input** uses ONE shared `readline` interface (`src/prompt.ts`). Do not create a `readline` interface per question — that drops buffered piped input. Call `closeInput()` at the end so the process can exit.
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
