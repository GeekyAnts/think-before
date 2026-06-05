import fs from "node:fs";
import path from "node:path";
import type { Detection, ProjectKind } from "./types.js";

// Dependency → human label maps. Matched against package.json deps. These cover
// the common frameworks on the market; add more as needed — it degrades to
// "unknown" gracefully when nothing matches.

const FRONTEND_DEPS: Record<string, string> = {
  react: "React",
  "react-dom": "React",
  vue: "Vue",
  "@angular/core": "Angular",
  svelte: "Svelte",
  "solid-js": "SolidJS",
  preact: "Preact",
  "@stencil/core": "Stencil",
  gatsby: "Gatsby",
  "react-native": "React Native",
  expo: "Expo",
  "@ionic/react": "Ionic",
  "@ionic/angular": "Ionic",
};

// Meta-frameworks that ship a server as well as a client → count as both.
const FULLSTACK_DEPS: Record<string, string> = {
  next: "Next.js",
  nuxt: "Nuxt",
  "@remix-run/react": "Remix",
  "@remix-run/node": "Remix",
  "@sveltejs/kit": "SvelteKit",
  astro: "Astro",
};

const BACKEND_DEPS: Record<string, string> = {
  express: "Express",
  koa: "Koa",
  fastify: "Fastify",
  "@nestjs/core": "NestJS",
  "@hapi/hapi": "hapi",
  hapi: "hapi",
  restify: "Restify",
  "@apollo/server": "Apollo Server",
  "apollo-server": "Apollo Server",
  "@trpc/server": "tRPC",
  "socket.io": "Socket.IO",
};

const DB_DEPS = new Set([
  "prisma", "@prisma/client", "typeorm", "sequelize", "mongoose", "knex",
  "drizzle-orm", "@mikro-orm/core", "pg", "mysql", "mysql2", "mongodb",
  "redis", "ioredis", "better-sqlite3",
]);

const TEST_DEPS = new Set([
  "jest", "vitest", "mocha", "@playwright/test", "cypress", "ava", "jasmine",
  "supertest", "@testing-library/react", "@testing-library/vue",
]);

function readJson(p: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readText(p: string): string {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return "";
  }
}

function exists(p: string): boolean {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}

/** A friendly label for a project kind. */
export function kindLabel(kind: ProjectKind): string {
  switch (kind) {
    case "fullstack":
      return "full-stack";
    case "frontend":
      return "frontend";
    case "backend":
      return "backend";
    default:
      return "unknown";
  }
}

/**
 * Scan a directory for common framework/tooling signals and classify it as
 * frontend, backend, full-stack, or unknown. Read-only and quick: it reads a
 * handful of manifest files and checks for a few marker folders. Never throws.
 */
export function detectProject(root: string = process.cwd()): Detection {
  const signals = new Set<string>();
  const frameworks = new Set<string>();
  let hasFrontend = false;
  let hasBackend = false;
  let hasDatabase = false;
  let hasTests = false;
  let hasDocker = false;
  let isMonorepo = false;

  const collectDeps = (pkg: Record<string, unknown> | null): void => {
    if (!pkg) return;
    const deps: Record<string, string> = {
      ...(pkg["dependencies"] as Record<string, string> | undefined),
      ...(pkg["devDependencies"] as Record<string, string> | undefined),
      ...(pkg["peerDependencies"] as Record<string, string> | undefined),
      ...(pkg["optionalDependencies"] as Record<string, string> | undefined),
    };
    for (const name of Object.keys(deps)) {
      const fe = FRONTEND_DEPS[name];
      if (fe) {
        hasFrontend = true;
        frameworks.add(fe);
      }
      const fs2 = FULLSTACK_DEPS[name];
      if (fs2) {
        hasFrontend = true;
        hasBackend = true;
        frameworks.add(fs2);
      }
      const be = BACKEND_DEPS[name];
      if (be) {
        hasBackend = true;
        frameworks.add(be);
      }
      if (DB_DEPS.has(name)) hasDatabase = true;
      if (TEST_DEPS.has(name)) hasTests = true;
    }
    if (pkg["workspaces"]) isMonorepo = true;
  };

  // --- Node / JS ecosystem ---
  const rootPkg = readJson(path.join(root, "package.json"));
  if (rootPkg) {
    signals.add("package.json");
    collectDeps(rootPkg);
  }

  for (const m of ["pnpm-workspace.yaml", "lerna.json", "turbo.json", "nx.json"]) {
    if (exists(path.join(root, m))) {
      isMonorepo = true;
      signals.add(m);
    }
  }

  // In a monorepo, peek one level into the usual group folders.
  if (isMonorepo || exists(path.join(root, "apps")) || exists(path.join(root, "packages"))) {
    for (const group of ["apps", "packages", "services"]) {
      const gp = path.join(root, group);
      if (!exists(gp)) continue;
      let entries: string[] = [];
      try {
        entries = fs.readdirSync(gp);
      } catch {
        entries = [];
      }
      for (const entry of entries.slice(0, 30)) {
        collectDeps(readJson(path.join(gp, entry, "package.json")));
      }
    }
  }

  // --- Python ---
  const py = [
    readText(path.join(root, "requirements.txt")),
    readText(path.join(root, "pyproject.toml")),
    readText(path.join(root, "Pipfile")),
  ].join("\n").toLowerCase();
  if (py.trim()) {
    signals.add("python deps");
    let matched = false;
    if (py.includes("django")) { hasBackend = true; frameworks.add("Django"); matched = true; }
    if (py.includes("flask")) { hasBackend = true; frameworks.add("Flask"); matched = true; }
    if (py.includes("fastapi")) { hasBackend = true; frameworks.add("FastAPI"); matched = true; }
    if (!matched) { hasBackend = true; frameworks.add("Python"); }
    if (py.includes("pytest")) hasTests = true;
  }
  if (exists(path.join(root, "manage.py"))) {
    hasBackend = true;
    frameworks.add("Django");
    signals.add("manage.py");
  }

  // --- PHP ---
  const composer = readJson(path.join(root, "composer.json"));
  if (composer) {
    signals.add("composer.json");
    hasBackend = true;
    const req = {
      ...(composer["require"] as Record<string, string> | undefined),
      ...(composer["require-dev"] as Record<string, string> | undefined),
    };
    const keys = Object.keys(req).join(" ").toLowerCase();
    if (keys.includes("laravel/framework")) frameworks.add("Laravel");
    else if (keys.includes("symfony/")) frameworks.add("Symfony");
    else frameworks.add("PHP");
    if (keys.includes("phpunit")) hasTests = true;
  }

  // --- Ruby ---
  const gemfile = readText(path.join(root, "Gemfile")).toLowerCase();
  if (gemfile.trim()) {
    signals.add("Gemfile");
    hasBackend = true;
    if (gemfile.includes("rails")) frameworks.add("Rails");
    else frameworks.add("Ruby");
    if (gemfile.includes("rspec") || gemfile.includes("minitest")) hasTests = true;
  }

  // --- Go ---
  const gomod = readText(path.join(root, "go.mod")).toLowerCase();
  if (gomod.trim()) {
    signals.add("go.mod");
    hasBackend = true;
    if (gomod.includes("gin-gonic")) frameworks.add("Gin");
    else if (gomod.includes("labstack/echo")) frameworks.add("Echo");
    else if (gomod.includes("gofiber/fiber")) frameworks.add("Fiber");
    else if (gomod.includes("go-chi/chi")) frameworks.add("chi");
    else frameworks.add("Go");
  }

  // --- Java / Kotlin ---
  const jvm = (
    readText(path.join(root, "pom.xml")) +
    readText(path.join(root, "build.gradle")) +
    readText(path.join(root, "build.gradle.kts"))
  ).toLowerCase();
  if (jvm.trim()) {
    signals.add(jvm.includes("<project") ? "pom.xml" : "build.gradle");
    hasBackend = true;
    if (jvm.includes("spring-boot") || jvm.includes("springframework")) frameworks.add("Spring Boot");
    else if (jvm.includes("ktor")) frameworks.add("Ktor");
    else frameworks.add("JVM");
  }

  // --- Rust ---
  const cargo = readText(path.join(root, "Cargo.toml")).toLowerCase();
  if (cargo.trim()) {
    signals.add("Cargo.toml");
    hasBackend = true;
    if (cargo.includes("actix-web")) frameworks.add("Actix");
    else if (cargo.includes("axum")) frameworks.add("Axum");
    else if (cargo.includes("rocket")) frameworks.add("Rocket");
    else frameworks.add("Rust");
  }

  // --- .NET ---
  try {
    if (fs.readdirSync(root).some((f) => f.endsWith(".csproj") || f.endsWith(".sln"))) {
      hasBackend = true;
      frameworks.add(".NET");
      signals.add(".csproj");
    }
  } catch {
    /* ignore unreadable dir */
  }

  // --- Frontend file/folder heuristics ---
  const feMarkers: Array<[string, string]> = [
    ["angular.json", "Angular"],
    ["next.config.js", "Next.js"],
    ["next.config.mjs", "Next.js"],
    ["next.config.ts", "Next.js"],
    ["nuxt.config.ts", "Nuxt"],
    ["svelte.config.js", "Svelte"],
    ["vite.config.ts", "Vite"],
    ["vite.config.js", "Vite"],
    ["tailwind.config.js", "Tailwind"],
    ["tailwind.config.ts", "Tailwind"],
    ["astro.config.mjs", "Astro"],
  ];
  for (const [file, label] of feMarkers) {
    if (exists(path.join(root, file))) {
      hasFrontend = true;
      frameworks.add(label);
      signals.add(file);
    }
  }
  if (exists(path.join(root, "index.html")) || exists(path.join(root, "public", "index.html"))) {
    hasFrontend = true;
    signals.add("index.html");
  }
  if (exists(path.join(root, "src", "components")) || exists(path.join(root, "src", "pages"))) {
    hasFrontend = true;
  }

  // --- Backend folder heuristics ---
  if (exists(path.join(root, "prisma")) || exists(path.join(root, "migrations"))) {
    hasBackend = true;
    hasDatabase = true;
    signals.add("migrations");
  }
  for (const d of ["controllers", "routes", path.join("src", "controllers"), path.join("src", "routes"), "api"]) {
    if (exists(path.join(root, d))) hasBackend = true;
  }
  if (exists(path.join(root, "serverless.yml"))) {
    hasBackend = true;
    signals.add("serverless.yml");
  }

  // --- Cross-cutting ---
  if (
    exists(path.join(root, "Dockerfile")) ||
    exists(path.join(root, "docker-compose.yml")) ||
    exists(path.join(root, "docker-compose.yaml"))
  ) {
    hasDocker = true;
    signals.add("Docker");
  }
  for (const t of ["test", "tests", "__tests__", "e2e"]) {
    if (exists(path.join(root, t))) hasTests = true;
  }

  let kind: ProjectKind;
  if (hasFrontend && hasBackend) kind = "fullstack";
  else if (hasFrontend) kind = "frontend";
  else if (hasBackend) kind = "backend";
  else kind = "unknown";

  return {
    kind,
    frameworks: [...frameworks],
    hasDatabase,
    hasTests,
    hasDocker,
    isMonorepo,
    signals: [...signals],
  };
}

/** detectProject wrapped so detection failures never break a run. */
export function safeDetect(root: string = process.cwd()): Detection | undefined {
  try {
    return detectProject(root);
  } catch {
    return undefined;
  }
}
