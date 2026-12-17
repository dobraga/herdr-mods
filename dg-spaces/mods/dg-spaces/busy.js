// Running background shells from dg-tabs (shared("tabs.busyShells")): a tab or space reported
// idle/done (or with no status) while a shell runs still counts as working; blocked stays blocked.

export function busyStatus(status, shells) {
  return shells > 0 && status !== "blocked" ? "working" : status;
}
