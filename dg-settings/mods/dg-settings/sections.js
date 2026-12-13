// Settings nav layout and section routing. Pure: no imports.

// The nav groups in display order; the flat ids order is the SECTIONS order in main.js.
export const NAV_GROUPS = [
  { label: "ACCOUNT", ids: ["git"] },
  { label: "APPEARANCE & ORGANIZATION", ids: ["style", "spaces", "chat"] },
  { label: "DAILY WORK", ids: ["files", "tasks", "inbox", "notes", "sessions"] },
  { label: "STATUS BAR", ids: ["usage"] },
];

// Old section ids that now open another page.
const ALIASES = { ports: "usage" };

// The section a caller asked for, or "files" when unknown.
export function sectionOf(asked) {
  const id = Object.hasOwn(ALIASES, asked) ? ALIASES[asked] : asked;
  return NAV_GROUPS.flatMap((g) => g.ids).includes(id) ? id : "files";
}

// The Profiles & Accounts tab to open: callers that pass section "git" want the Accounts tab.
export function profilesTabFor(asked) { return asked === "git" ? "accounts" : "profiles"; }
