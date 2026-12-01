// Pure slot matching and retargeting for openFileTab (main.js).
// No shared state, panes or tabs here: liveness checks stay in main.js.

const norm = (v) => v ?? null;

// True when a live slot already shows the same file target.
export function sameTarget(slot, target) {
  return (
    slot.root === target.root &&
    slot.path === target.path &&
    slot.kind === target.kind &&
    norm(slot.on) === norm(target.on) &&
    norm(slot.stage) === norm(target.stage) &&
    norm(slot.commit?.sha) === norm(target.commit?.sha)
  );
}

// Fields a reused preview slot receives (mirrors the Object.assign in openFileTab).
// The caller adds `preview` and `updatedAt`.
export function retarget(target) {
  return {
    kind: target.kind,
    path: target.path,
    root: target.root,
    on: norm(target.on),
    stage: norm(target.stage),
    name: target.name,
    commit: target.commit ?? null,
  };
}
