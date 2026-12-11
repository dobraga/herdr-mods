// Pinned spaces and named sections of folders. Pure (no herdr imports) so it can be tested.
// They live in a machine's folders file as optional keys: `pinnedSpaces: [spaceId]` (local ids, as `of`),
// `sections: [{ id, name, folded }]`, and `section` on a folder of `list`. A file without them shows as before.
// Every op takes the machine's folder data ({ list, of, ... }) and returns a new one; `of` is never touched.

// The extras of a folder file, cleaned: unknown shapes drop out.
export function readExtras(data) {
  const pinnedSpaces = Array.isArray(data?.pinnedSpaces) ? [...new Set(data.pinnedSpaces.filter((x) => typeof x === "string"))] : [];
  const sections = Array.isArray(data?.sections)
    ? data.sections.filter((s) => s && typeof s.id === "string").map((s) => ({ id: s.id, name: String(s.name ?? ""), folded: Boolean(s.folded) }))
    : [];
  return { pinnedSpaces, sections };
}

export const isPinned = (data, spaceId) => readExtras(data).pinnedSpaces.includes(spaceId);

export function pin(data, spaceId) {
  const { pinnedSpaces } = readExtras(data);
  return pinnedSpaces.includes(spaceId) ? { ...data, pinnedSpaces } : { ...data, pinnedSpaces: [...pinnedSpaces, spaceId] };
}

export function unpin(data, spaceId) {
  return { ...data, pinnedSpaces: readExtras(data).pinnedSpaces.filter((x) => x !== spaceId) };
}

// A new section at the end; `folderId` (optional) joins it in the same change.
export function addSection(data, id, name, folderId = null) {
  const next = { ...data, sections: [...readExtras(data).sections, { id, name, folded: false }] };
  return folderId ? setFolderSection(next, folderId, id) : next;
}

const mapSection = (data, id, fn) => ({ ...data, sections: readExtras(data).sections.map((s) => (s.id === id ? fn(s) : s)) });

export const renameSection = (data, id, name) => mapSection(data, id, (s) => ({ ...s, name }));

export const toggleSection = (data, id) => mapSection(data, id, (s) => ({ ...s, folded: !s.folded }));

// One step up (-1) or down (1); no move past either end.
export function moveSection(data, id, dir) {
  const sections = readExtras(data).sections, i = sections.findIndex((s) => s.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= sections.length) return { ...data, sections };
  const next = [...sections];
  [next[i], next[j]] = [next[j], next[i]];
  return { ...data, sections: next };
}

// The section goes; its folders lose `section` and fall back to the folders without one.
export function deleteSection(data, id) {
  return {
    ...data,
    sections: readExtras(data).sections.filter((s) => s.id !== id),
    list: (data.list ?? []).map((f) => (f.section === id ? withoutSection(f) : f)),
  };
}

// sectionId null (or unknown) takes the folder out of every section.
export function setFolderSection(data, folderId, sectionId) {
  const known = sectionId && readExtras(data).sections.some((s) => s.id === sectionId);
  return { ...data, list: (data.list ?? []).map((f) => (f.id !== folderId ? f : known ? { ...f, section: sectionId } : withoutSection(f))) };
}

const withoutSection = (f) => {
  const { section: _gone, ...rest } = f;
  return rest;
};

// The order the sidebar draws, as blocks: Pinned (only with a pinned space that exists), each section in list
// order with its folders, then the folders in no section (no header). Loose spaces follow, drawn by the caller.
// `folders`: the file's list; `extras`: readExtras(); `spaceIds`: the local ids of the spaces there now.
// A folder whose section is gone counts as in none; a pin of a space that is gone is skipped.
export function sidebarOrder(folders, extras, spaceIds) {
  const live = new Set(spaceIds);
  const pinned = extras.pinnedSpaces.filter((id) => live.has(id));
  const known = new Set(extras.sections.map((s) => s.id));
  return [
    ...(pinned.length ? [{ kind: "pinned", ids: pinned }] : []),
    ...extras.sections.map((section) => ({ kind: "section", section, folders: folders.filter((f) => f.section === section.id) })),
    { kind: "folders", folders: folders.filter((f) => !f.section || !known.has(f.section)) },
  ];
}
