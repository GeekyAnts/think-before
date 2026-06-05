// Public API — import `@geekyants/think-before` programmatically as a library.
//
//   import { quick, full, runSession, detectProject, stackSection } from "@geekyants/think-before";

export * from "./types.js";
export { quick, full, checklists } from "./checklists.js";
export { filterSections, filterByRole, selectSections, runSession, MAX_QUESTIONS } from "./session.js";
export { askYesNo, askChoice, closeInput } from "./prompt.js";
export { buildMarkdown, defaultReportName, printSummary, printList, saveReport } from "./report.js";
export { detectProject, safeDetect, kindLabel } from "./detect.js";
export { stackSection } from "./stack.js";
export { runTui, tuiAvailable } from "./tui.js";
export {
  loadConfig,
  saveConfig,
  configDir,
  configPath,
  getProjectRecord,
  setProjectRecord,
} from "./config.js";
