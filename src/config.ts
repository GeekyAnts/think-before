import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Config, ProjectRecord } from "./types.js";

const CONFIG_VERSION = 1;

/** The directory we store user-level config in. Honors $XDG_CONFIG_HOME. */
export function configDir(): string {
  const xdg = process.env["XDG_CONFIG_HOME"];
  const base = xdg && xdg.trim() ? xdg : path.join(os.homedir(), ".config");
  return path.join(base, "think-before");
}

/** The path to the config file itself. */
export function configPath(): string {
  return path.join(configDir(), "config.json");
}

function emptyConfig(): Config {
  return { version: CONFIG_VERSION, projects: {} };
}

/** Load the user config, returning a fresh empty one if missing/corrupt. */
export function loadConfig(): Config {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), "utf8")) as Partial<Config>;
    return {
      version: typeof raw.version === "number" ? raw.version : CONFIG_VERSION,
      defaultRole: raw.defaultRole,
      projects: raw.projects ?? {},
    };
  } catch {
    return emptyConfig();
  }
}

/** Persist the config. Throws only if the directory can't be created/written. */
export function saveConfig(config: Config): void {
  fs.mkdirSync(configDir(), { recursive: true });
  fs.writeFileSync(configPath(), JSON.stringify(config, null, 2) + "\n", "utf8");
}

/** Look up what we remember about a project by absolute path. */
export function getProjectRecord(config: Config, projectPath: string): ProjectRecord | undefined {
  return config.projects[projectPath];
}

/** Merge new facts about a project into the config (does not save). */
export function setProjectRecord(config: Config, projectPath: string, record: ProjectRecord): void {
  config.projects[projectPath] = { ...config.projects[projectPath], ...record };
  if (record.role) config.defaultRole = record.role;
}
