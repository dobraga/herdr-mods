// Overlay running background shells published by dg-tabs as shared("tabs.busyShells"):
// an agent reported idle/done with a shell still running counts as working; blocked stays blocked.

export function busyStatus(status, shells) {
  return shells > 0 && (status === "idle" || status === "done") ? "working" : status;
}

export function withShells(list, busy) {
  if (!Array.isArray(list) || !busy || typeof busy !== "object") return list ?? [];
  return list.map((a) => {
    const status = busyStatus(a.status, busy[a.address] ?? 0);
    return status === a.status ? a : { ...a, status };
  });
}
