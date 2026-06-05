import { kindLabel } from "./detect.js";
import type { Detection, Question, Role, RiskyAnswer, Section } from "./types.js";

// Stack-aware questions. Each candidate declares which roles it's relevant to
// and a condition over the detection result. The session appends only the ones
// that match the detected stack (and the user's role, if known).

type Condition = (d: Detection) => boolean;

interface Candidate {
  q: Question;
  roles: Role[];
  when: Condition;
}

const ALL_ROLES: Role[] = ["designer", "engineer", "developer"];
const TECH_ROLES: Role[] = ["engineer", "developer"];

const isFrontend: Condition = (d) => d.kind === "frontend" || d.kind === "fullstack";
const isBackend: Condition = (d) => d.kind === "backend" || d.kind === "fullstack";
const hasDb: Condition = (d) => isBackend(d) && d.hasDatabase;
const isFullstack: Condition = (d) => d.kind === "fullstack";

function q(id: string, text: string, risky: RiskyAnswer, why: string, priority: number): Question {
  return { id, text, risky, why, priority };
}

const CANDIDATES: Candidate[] = [
  // --- Frontend ---
  {
    when: isFrontend,
    roles: ALL_ROLES,
    q: q("fe-breakpoints", "Have you checked this across the breakpoints, devices, and viewports the app supports?", "no",
      "Layout side-effects love to hide on the screen sizes you didn't open.", 76),
  },
  {
    when: isFrontend,
    roles: ALL_ROLES,
    q: q("fe-a11y", "Will keyboard navigation, focus order, and screen-reader output still work after this?", "no",
      "Accessibility regressions are invisible until someone who relies on them hits them.", 78),
  },
  {
    when: isFrontend,
    roles: ALL_ROLES,
    q: q("fe-shared-ui", "Is this a shared component, style, or design token reused across many screens?", "yes",
      "One tweak to a shared UI primitive re-renders everywhere it's used.", 84),
  },
  {
    when: isFrontend,
    roles: TECH_ROLES,
    q: q("fe-state", "Could this change shared client state, context, or a global store other views read?", "yes",
      "Global state is a hidden contract between unrelated screens.", 80),
  },
  {
    when: isFrontend,
    roles: TECH_ROLES,
    q: q("fe-bundle", "Could this noticeably grow the bundle or block the main thread (heavy dep, sync work)?", "yes",
      "A small import can drag a large dependency — and the user's first paint — with it.", 72),
  },
  {
    when: isFrontend,
    roles: TECH_ROLES,
    q: q("fe-cache", "Could cached assets, a service worker, or localStorage from the old version conflict with this?", "yes",
      "Returning users run a mix of old and new code until caches clear.", 70),
  },

  // --- Backend ---
  {
    when: isBackend,
    roles: TECH_ROLES,
    q: q("be-api-contract", "Does this change a request/response shape, field, or status code a client depends on?", "yes",
      "Clients you can't see — web, mobile, integrations — break the moment the contract shifts.", 86),
  },
  {
    when: isBackend,
    roles: TECH_ROLES,
    q: q("be-authz", "Does this touch authentication, authorization, or tenant/data isolation?", "yes",
      "Authz mistakes are high-severity and rarely caught by happy-path testing.", 85),
  },
  {
    when: isBackend,
    roles: TECH_ROLES,
    q: q("be-idempotent", "Are retries and duplicate requests safe (idempotent), with failures handled cleanly?", "no",
      "Networks retry. Non-idempotent handlers double-charge, double-send, double-write.", 79),
  },
  {
    when: isBackend,
    roles: TECH_ROLES,
    q: q("be-external", "Does this add a call to an external service with rate limits, latency, or per-call cost?", "yes",
      "Their outage, throttle, or bill becomes your outage, throttle, or bill.", 74),
  },

  // --- Database (backend + a data layer detected) ---
  {
    when: hasDb,
    roles: TECH_ROLES,
    q: q("db-migration", "Is the schema/migration reversible and backward-compatible with the running code?", "no",
      "Deploys aren't atomic — old code runs against the new schema for a window.", 84),
  },
  {
    when: hasDb,
    roles: TECH_ROLES,
    q: q("db-transaction", "Do multi-step writes run in a transaction so a partial failure can't corrupt data?", "no",
      "A crash between two writes is the bug you only find in production.", 81),
  },
  {
    when: hasDb,
    roles: TECH_ROLES,
    q: q("db-nplus1", "Could this introduce an N+1 query or an unindexed scan on a hot path?", "yes",
      "Fine on your seed data; a table scan at production scale.", 77),
  },

  // --- Full-stack boundary ---
  {
    when: isFullstack,
    roles: TECH_ROLES,
    q: q("fs-deploy-order", "If both API and client change, can they deploy independently without breaking each other?", "no",
      "Front end and back end rarely deploy in the same instant — plan for the gap.", 80),
  },

  // --- Detection-driven ---
  {
    when: (d) => !d.hasTests,
    roles: TECH_ROLES,
    q: q("no-tests", "No test setup was detected here — will you add a test or a written manual check for this change?", "no",
      "Untested changes to an unfamiliar codebase are how 'small' becomes 'incident'.", 82),
  },
  {
    when: (d) => d.hasDocker,
    roles: TECH_ROLES,
    q: q("docker-parity", "Will this still work in the container / deploy environment, not just your local machine?", "no",
      "Env vars, file paths, and timezones differ between your laptop and the container.", 71),
  },
];

/**
 * Build a stack-tailored Section from a detection result, filtered to the
 * user's role when known. Returns null when there's nothing relevant to add
 * (e.g. an unknown stack).
 */
export function stackSection(detection: Detection, role?: Role): Section | null {
  if (detection.kind === "unknown") return null;

  const questions = CANDIDATES.filter((c) => c.when(detection))
    .filter((c) => !role || c.roles.includes(role))
    .map((c) => c.q);

  if (questions.length === 0) return null;

  const fw = detection.frameworks.length ? ` (${detection.frameworks.join(", ")})` : "";
  return {
    id: "stack",
    title: `Stack-specific — ${kindLabel(detection.kind)}${fw}`,
    roles: ["shared"],
    questions,
  };
}
