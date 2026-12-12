// The Inbox's run list from Tasks' published copy (`tasks.runs`, see dg-tasks main.js). Pure: no herdr import.
// Returns null when the copy is missing, stale (older than maxAge), broken, or from another machine: the caller then polls itself.

export function runsFromShared(value, on, now, maxAge = 45000) {
  if (!value || typeof value !== "object" || !Array.isArray(value.runs) || typeof value.at !== "number") return null;
  if (!(now - value.at <= maxAge)) return null;
  if ((value.on ?? null) !== (on ?? null)) return null;
  const tasks = Array.isArray(value.tasks) ? value.tasks : null;
  // taskIds as in the polling path: the known task ids (a waiting run of a deleted task is an orphan), null when unknown.
  return { runs: value.runs.slice(0, 100), taskFolder: new Map((tasks ?? []).map((t) => [t.id, t.folder])), taskIds: tasks ? new Set(tasks.map((t) => t.id)) : null };
}
