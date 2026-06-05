# think-before

**A fast yes/no reflection before you change something.**

A small change in a big app is rarely small. `think-before` is a tiny, zero-dependency CLI that walks you through a sharp set of yes/no questions so the side-effects you'd otherwise discover *in production* surface *on the whiteboard* instead.

It's the pause between "this is a one-line fix" and `git push`.

```
$ npx @geekyants/think-before

Quick — Blast-radius check
A small change in a big app is rarely small. 60 seconds of honesty before you start.
Answer fast — y yes · n no · s skip · ? why · q quit

  Blast radius
   3/16 Is this in shared/global code used in many places? [y/n] ✓ yes  ⚠ worth a second look
         ↳ Shared code multiplies the blast radius — one edit ripples everywhere it's imported.
```

## Quick start

No install needed:

```bash
npx @geekyants/think-before            # quick blast-radius check (default)
npx @geekyants/think-before full       # the full pre-development discovery checklist
```

Or install it:

```bash
npm install -g @geekyants/think-before
think-before                           # the installed command is just `think-before`
```

## Modes

| Mode | What it's for |
| --- | --- |
| `quick` *(default)* | The "I'm about to touch the big app" moment. ~16 sharp questions about blast radius, data, contracts, your safety net, and timing. |
| `full` | A team-level pre-development discovery sweep: problem, users, scope, risks, plus role sections for designers, engineers, and developers. |

In `full` mode you can focus on one role (shared sections are always included):

```bash
think-before full --role designer
think-before full --role engineer
think-before full --role developer
```

## How to answer

Single keypress, no Enter needed:

| Key | Meaning |
| --- | --- |
| `y` | yes |
| `n` | no |
| `s` or `Enter` | skip (logs it as an open question) |
| `?` | show *why this question matters* |
| `q` or `Esc` | quit |

Answers that point at risk get **flagged** with a one-line reason. At the end you get a summary of everything worth a second look — and the option to save it.

> **A skipped question is an open question, not a free pass.** A short list of "we don't know yet" is more valuable than a confident plan built on untested assumptions.

## Options

```
--role <r>       In full mode, show shared + one role: designer | engineer | developer
--save [file]    Save a Markdown report (optionally to <file>) without asking
--no-save        Don't save and don't ask
--list           Print the checklist and exit (no prompts)
--no-color       Disable colored output
-v, --version    Print version
-h, --help       Show this help
```

The report is plain Markdown — drop it into a PR description, a ticket, or your design doc.

## Use as a library

```ts
import { quick, full, filterSections, runSession, buildMarkdown } from "@geekyants/think-before";

const sections = filterSections(full, "engineer");
const result = await runSession(full, sections);
const markdown = buildMarkdown(full, result, new Date());
```

## Develop

```bash
npm install
npm run dev        # run the CLI straight from TypeScript source
npm run build      # compile to dist/
npm start          # run the built CLI
```

Want to add or tweak questions? They live in [`src/checklists.ts`](src/checklists.ts) — each question declares which answer (`yes`/`no`) is the risky one, plus an optional `why`. PRs welcome.

## License

MIT
