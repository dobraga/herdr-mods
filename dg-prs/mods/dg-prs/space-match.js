// Pure helpers: which space holds a PR's branch, and which profile list applies to a machine.
export function spaceForPr(pr, branches, sel, activeId) {
  const want = `${pr.provider}:${String(pr.repo ?? "").toLowerCase()}::${pr.sourceBranch}`;
  const ids = Object.keys(branches ?? {}).filter((id) => {
    const e = branches[id];
    return e?.keys?.includes(want) && (typeof sel !== "string" || e.machine === sel);
  });
  if (activeId != null && ids.includes(activeId)) return activeId;
  return ids[0] ?? null;
}

export const profilesOf = (sf, sel, defaults) =>
  sf?.[sel ?? ""]?.profiles?.length ? sf[sel ?? ""].profiles : sf?.[""]?.profiles?.length ? sf[""].profiles : defaults;

export const forgeFor = (state, sel) => (!state ? null : typeof sel !== "string" || (state.machine ?? "") === sel ? state : null);
