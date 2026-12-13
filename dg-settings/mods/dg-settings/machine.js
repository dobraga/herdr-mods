// Pure helpers for the machine the Settings dialog edits.

// The profile list of machine `m`; falls back to this computer's list, then to `defaults`.
export function profilesOn(sf, m, defaults) {
  const pick = (k) => { const p = sf?.[k]?.profiles; return Array.isArray(p) && p.length ? p : null; };
  const list = pick(m ?? "") ?? pick("") ?? defaults;
  return list.map((x) => ({ ...x }));
}

export const machineLabel = (m) => (m ? m : "This computer");

// The folders of profile `profileId`; a folder with no profile counts for the first profile (`firstId`).
export function foldersOf(entry, profileId, firstId) {
  const list = Array.isArray(entry?.list) ? entry.list : [];
  return list
    .filter((f) => f && typeof f === "object" && f.path && (f.profile ?? firstId) === profileId)
    .map((f) => ({ id: f.id, name: f.name || String(f.path).replace(/[\\/]+$/, "").split(/[\\/]/).pop(), path: f.path }));
}

// The next `herdr-space-folders.json` after Settings saves profiles. It edits only list/spaceProfiles/profiles/at and keeps
// every other key (pinnedSpaces, sections, a folder's `section`, keys not known yet) from the file and the shared copy.
export function mergeSpaceFolders(onDisk, current, nextProfiles, cleanDeletedId = null, at = Date.now()) {
  const keep = { ...(onDisk ?? {}), ...(current ?? {}) };
  const list = keep.list ?? [];
  const spaceProfiles = keep.spaceProfiles ?? {};
  return {
    ...keep,
    list: cleanDeletedId ? list.map((f) => (f.profile === cleanDeletedId ? { ...f, profile: null } : f)) : list,
    of: keep.of ?? {},
    spaceProfiles: cleanDeletedId
      ? Object.fromEntries(Object.entries(spaceProfiles).filter(([, v]) => v !== cleanDeletedId))
      : spaceProfiles,
    profiles: nextProfiles,
    at,
  };
}
