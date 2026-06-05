import type { Checklist } from "./types.js";

/**
 * QUICK — the blast-radius check.
 *
 * For the "I'm about to make a small change to a big app" moment. Fast,
 * sharp, and focused on the side-effects people overlook. Most questions
 * are phrased so that the *risky* answer surfaces something to double-check
 * before you touch the code.
 */
export const quick: Checklist = {
  id: "quick",
  title: "Quick — Blast-radius check",
  intro: "A small change in a big app is rarely small. 60 seconds of honesty before you start.",
  sections: [
    {
      id: "understand",
      title: "Understand the change",
      roles: ["shared"],
      questions: [
        {
          id: "understand-current",
          text: "Do you understand what this code does today — not just the line you're editing?",
          risky: "no",
          why: "Editing code you don't fully understand is the #1 source of surprise side-effects.",
        },
        {
          id: "one-sentence",
          text: "Can you describe the change and its intended effect in one sentence?",
          risky: "no",
          why: "If you can't state it simply, the scope isn't clear yet — and unclear scope hides risk.",
        },
      ],
    },
    {
      id: "blast-radius",
      title: "Blast radius",
      roles: ["shared"],
      questions: [
        {
          id: "shared-code",
          text: "Is this in shared/global code (a util, base component, hook, config, middleware) used in many places?",
          risky: "yes",
          why: "Shared code multiplies the blast radius — one edit ripples everywhere it's imported.",
        },
        {
          id: "found-callers",
          text: "Have you searched for every caller / usage of what you're changing?",
          risky: "no",
          why: "Unknown callers are unknown breakage. Grep for usages before you edit, not after.",
        },
        {
          id: "untested-flows",
          text: "Could this change behavior in flows you are NOT going to manually test?",
          risky: "yes",
          why: "The side-effects you don't test for are exactly the ones that reach production.",
        },
      ],
    },
    {
      id: "data-contracts",
      title: "Data & contracts",
      roles: ["shared"],
      questions: [
        {
          id: "data-touch",
          text: "Does it touch persisted data — schema, migrations, stored formats, or cached values?",
          risky: "yes",
          why: "Data changes are the hardest to roll back; old data outlives your deploy.",
        },
        {
          id: "public-contract",
          text: "Does it change a public API, response shape, event, or contract others depend on?",
          risky: "yes",
          why: "Consumers you can't see — other teams, mobile apps, integrations — may break silently.",
        },
        {
          id: "backward-compat",
          text: "Have you accounted for backward compatibility and in-flight / old-shaped data?",
          risky: "no",
          why: "Queues, caches, and old clients may still hold the previous shape after you deploy.",
        },
      ],
    },
    {
      id: "safety-net",
      title: "Safety net",
      roles: ["shared"],
      questions: [
        {
          id: "tests-cover",
          text: "Do existing automated tests cover this path, and do they still pass?",
          risky: "no",
          why: "No test means no safety net. Add or run one before the change, not after the incident.",
        },
        {
          id: "rollback",
          text: "Is there a fast way to undo this (revert, feature flag, kill switch)?",
          risky: "no",
          why: "If you can't roll back quickly, the cost of being wrong is much higher.",
        },
        {
          id: "observability",
          text: "If this breaks in production, will you find out (logs, metrics, alerts)?",
          risky: "no",
          why: "Silent failures are the worst kind — you learn about them from angry users.",
        },
      ],
    },
    {
      id: "risk-surfaces",
      title: "High-risk surfaces",
      roles: ["shared"],
      questions: [
        {
          id: "security",
          text: "Does it touch auth, permissions, security, or anything handling PII / secrets?",
          risky: "yes",
          why: "These failures are high-severity and often invisible until they're exploited.",
        },
        {
          id: "performance",
          text: "Could it affect performance at scale (N+1, large lists, hot path, extra network calls)?",
          risky: "yes",
          why: "What's fine with 10 rows can melt down at 10 million. Side-effects scale too.",
        },
      ],
    },
    {
      id: "timing-gut",
      title: "Timing & gut check",
      roles: ["shared"],
      questions: [
        {
          id: "timing",
          text: "Are you shipping at a risky time (Friday, right before a release, peak traffic, on-call gap)?",
          risky: "yes",
          why: "Bad timing turns a small bug into a long incident with nobody around to fix it.",
        },
        {
          id: "gut",
          text: "Be honest — do you actually understand the side-effects of this change?",
          risky: "no",
          why: "Your gut is data. If it says 'not sure', pause and dig before you commit.",
        },
      ],
    },
  ],
};

/**
 * FULL — the pre-development discovery checklist.
 *
 * The team-level questions to ask *before* starting any workflow, reframed
 * as yes/no so you can sweep them quickly. A "no" here usually means a gap
 * worth closing, not a blocker — log it as an open question.
 */
export const full: Checklist = {
  id: "full",
  title: "Full — Pre-development discovery",
  intro: "Surface assumptions, scope, and risk while changes are still cheap — on a whiteboard, not in prod.",
  sections: [
    {
      id: "problem-goals",
      title: "1. Problem & Goals",
      roles: ["shared"],
      questions: [
        { id: "problem-statement", text: "Can you state the problem you're solving in one sentence?", risky: "no" },
        { id: "why-now", text: "Do you know why now — and what happens if you don't build it?", risky: "no" },
        { id: "success-metric", text: "Is success defined with a metric, a target, and a timeframe?", risky: "no" },
        { id: "change-type", text: "Are you clear whether this is a new capability, an improvement, or a fix?", risky: "no", why: "It changes the risk profile and how much process it needs." },
        { id: "decision-maker", text: "Is the final decision-maker on scope identified?", risky: "no" },
        { id: "attempted-before", text: "Do you know whether this was attempted before, and what happened?", risky: "no" },
      ],
    },
    {
      id: "users-stakeholders",
      title: "2. Users & Stakeholders",
      roles: ["shared"],
      questions: [
        { id: "primary-users", text: "Do you know who the primary (and secondary) users are?", risky: "no" },
        { id: "job-to-be-done", text: "Is the user's job-to-be-done clearly understood?", risky: "no" },
        { id: "current-workflow", text: "Do you understand the current workflow without this feature?", risky: "no" },
        { id: "signoff-stages", text: "Are the stakeholders who must review or sign off identified, with stages?", risky: "no" },
        { id: "internal-users", text: "Have you considered internal users (support, ops, admins) and their needs?", risky: "no" },
        { id: "discovery", text: "Is there a plan for how users will find out this exists?", risky: "no" },
      ],
    },
    {
      id: "scope-requirements",
      title: "3. Scope & Requirements",
      roles: ["shared"],
      questions: [
        { id: "in-scope", text: "Is what's IN scope for this iteration written down?", risky: "no" },
        { id: "out-of-scope", text: "Is what's OUT of scope written down?", risky: "no", why: "Explicit non-goals are what actually prevent scope creep." },
        { id: "mvp-cut", text: "Is the MVP cut — the minimum that delivers value — defined?", risky: "no" },
        { id: "acceptance-criteria", text: "Are the acceptance criteria for 'done' defined?", risky: "no" },
        { id: "requirements-stability", text: "Do you know whether requirements are fixed or expected to evolve?", risky: "no" },
        { id: "unvalidated-assumptions", text: "Have you listed the assumptions you're making but haven't validated?", risky: "no" },
      ],
    },
    {
      id: "constraints-logistics",
      title: "4. Constraints & Logistics",
      roles: ["shared"],
      questions: [
        { id: "deadline", text: "Is the deadline known, and whether it's hard or soft (and why)?", risky: "no" },
        { id: "capacity", text: "Is the available budget / capacity (people, hours) known?", risky: "no" },
        { id: "ownership", text: "Is long-term ownership after launch assigned?", risky: "no" },
        { id: "dependencies", text: "Are dependencies on other teams, vendors, or releases mapped?", risky: "no" },
        { id: "legal-deadlines", text: "Are any legal / contractual / regulatory deadlines identified?", risky: "no" },
        { id: "fallback-plan", text: "Is there a rollback / fallback plan if it goes wrong?", risky: "no" },
      ],
    },
    {
      id: "risks-unknowns",
      title: "5. Risks & Unknowns",
      roles: ["shared"],
      questions: [
        { id: "biggest-risk", text: "Do you know the single biggest risk to this project?", risky: "no" },
        { id: "riskiest-assumption", text: "Have you identified the riskiest assumption — and can you test it cheaply first?", risky: "no" },
        { id: "known-unknowns", text: "Are the known unknowns to research before committing listed?", risky: "no" },
        { id: "three-x", text: "Do you know what could make this take 3x longer than estimated?", risky: "no" },
        { id: "spof", text: "Have you checked for single points of failure (one person, one system, one vendor)?", risky: "no" },
      ],
    },
    {
      id: "designers",
      title: "6. For Designers",
      roles: ["designer"],
      questions: [
        { id: "real-research", text: "Do you have real user research (not guesses) for who you're designing for?", risky: "no" },
        { id: "existing-patterns", text: "Have you identified the existing patterns, components, or design-system rules that apply?", risky: "no" },
        { id: "key-flows", text: "Are the key user flows mapped, including error and empty states?", risky: "no" },
        { id: "a11y", text: "Do you know the accessibility standards to meet (e.g. WCAG AA: contrast, keyboard, screen readers, touch targets)?", risky: "no" },
        { id: "viewports", text: "Are the supported devices, breakpoints, and viewports defined?", risky: "no" },
        { id: "copy", text: "Is it clear what copy is needed, who writes it, and any localization?", risky: "no" },
        { id: "design-edge-cases", text: "Have you considered edge cases: long text, missing data, slow connections, large lists?", risky: "no" },
        { id: "validation", text: "Is there a plan to validate the design (usability test, prototype, A/B)?", risky: "no" },
        { id: "handoff", text: "Is the engineering handoff defined (tokens, specs, states, motion)?", risky: "no" },
        { id: "brand-legal", text: "Have you checked brand, legal, or compliance constraints on the UI?", risky: "no" },
      ],
    },
    {
      id: "engineers",
      title: "7. For Engineers / Architects",
      roles: ["engineer"],
      questions: [
        { id: "nfrs", text: "Are the non-functional requirements (performance, scale, latency, uptime) defined?", risky: "no" },
        { id: "load", text: "Do you know the expected load at launch and at projected growth?", risky: "no" },
        { id: "data-ownership", text: "Is it clear what data you read/write, where it lives, and who owns it?", risky: "no" },
        { id: "external-apis", text: "Are external APIs/services, their rate limits, and SLAs identified?", risky: "no" },
        { id: "fits-architecture", text: "Do you know whether this fits the current architecture or needs a new pattern?", risky: "no" },
        { id: "security-reqs", text: "Are the security requirements (authn/authz, encryption, secrets, PII) defined?", risky: "no" },
        { id: "compliance", text: "Are the applicable privacy/compliance rules known (GDPR, CCPA, HIPAA, SOC 2, residency)?", risky: "no" },
        { id: "failure-handling", text: "Is there a plan for failures, retries, idempotency, and degraded states?", risky: "no" },
        { id: "observability-plan", text: "Is the observability plan (logging, metrics, tracing, alerts) defined?", risky: "no" },
        { id: "deploy-plan", text: "Is the deployment approach clear (CI/CD, feature flags, migrations, zero-downtime)?", risky: "no" },
      ],
    },
    {
      id: "developers",
      title: "8. For Developers (Implementation)",
      roles: ["developer"],
      questions: [
        { id: "first-test", text: "Do you understand the acceptance criteria well enough to write the first test?", risky: "no" },
        { id: "small-pieces", text: "Can you break this into small, independently shippable pieces?", risky: "no" },
        { id: "code-location", text: "Do you know where the code lives and what conventions/standards apply?", risky: "no" },
        { id: "reuse", text: "Have you checked what already exists that you can reuse instead of rewriting?", risky: "no" },
        { id: "testing-strategy", text: "Is the testing strategy (unit, integration, e2e) and coverage target clear?", risky: "no" },
        { id: "run-locally", text: "Can you run this locally — is the dev environment / test data ready?", risky: "no" },
        { id: "edge-inputs", text: "Do you know the edge cases and invalid inputs you must handle?", risky: "no" },
        { id: "migration", text: "Have you considered backward-compatibility and migration concerns?", risky: "no" },
        { id: "review-bar", text: "Is it clear how this will be reviewed and what 'ready to merge' means?", risky: "no" },
        { id: "docs", text: "Do you know what documentation you need to write (README, API docs, runbook)?", risky: "no" },
      ],
    },
    {
      id: "launch-readiness",
      title: "9. Quality & Launch Readiness",
      roles: ["shared"],
      questions: [
        { id: "release-checklist", text: "Is the release checklist — what must be true before shipping — defined?", risky: "no" },
        { id: "prod-like-test", text: "Is there a plan to test in a production-like environment?", risky: "no" },
        { id: "monitoring-oncall", text: "Is the monitoring plan and the on-call owner after launch defined?", risky: "no" },
        { id: "fast-rollback", text: "Is there a fast rollback if something breaks?", risky: "no" },
        { id: "comms-plan", text: "Is the launch communication plan (internal + users) ready?", risky: "no" },
        { id: "goal-review", text: "Is there a plan and date to review whether this actually hit its goals?", risky: "no" },
      ],
    },
    {
      id: "gut-check",
      title: "10. Final Gut Check",
      roles: ["shared"],
      questions: [
        { id: "half-value", text: "If you shipped only half of this, do you know which half delivers the most value?", risky: "no" },
        { id: "alignment", text: "Is everyone aligned on scope, owner, and definition of done?", risky: "no" },
        { id: "regret", text: "Do you know the one thing you're most likely to regret skipping?", risky: "no" },
        { id: "real-problem", text: "Are you solving the real problem, not just the requested solution?", risky: "no" },
      ],
    },
  ],
};

/** All built-in checklists, keyed by id. */
export const checklists: Record<string, Checklist> = {
  quick,
  full,
};
