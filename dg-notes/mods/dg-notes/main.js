// Per-space raw Markdown notes sidebar panel with auto-save, disk watch, and File View opening.

import { View, div } from "gpui-kit";
import { h_flex, v_flex, Editor, EditorState } from "gpui-base";
import * as fs from "fs/promises";
import {
  theme,
  settings,
  spaces,
  panes,
  run,
  shared,
  setShared,
  appHome,
  home,
  readTextFile,
  writeTextFile,
  watchFolder,
  checking,
} from "herdr";
import { panel, header, iconButton, button, emptyState, style, tint } from "./look.js";
import { cleanNotesSettings, resolveNotesDir, noteFileName, isConflictError } from "./notes.js";

const AUTOSAVE_MS = 600;

// Reuse a live dg-file-view tab showing the file, else the preview slot, else open a new tab.
function openFileTab({ spaceId, path, root, name, on = null }) {
  if (!spaceId || !root || !path) return;
  const slots = { ...(shared("file-view.slots") ?? {}) };
  const spaceTabIds = new Set((spaces().find((s) => s.id === spaceId)?.tabs ?? []).map((t) => t.id));
  const liveFileTabs = new Set(panes().filter((p) => p.mod === "dg-file-view").map((p) => p.tab));
  const now = Date.now();
  const live = (s) => s.spaceId === spaceId && s.tabId && spaceTabIds.has(s.tabId) && liveFileTabs.has(s.tabId);
  const existing = Object.values(slots).find(
    (s) => live(s) && s.root === root && s.path === path && s.kind === "file" && (s.on ?? null) === on,
  );
  if (existing) return void run("tab.select", { id: existing.tabId });
  const previewSlot = Object.values(slots).find((s) => live(s) && s.preview);
  if (previewSlot) {
    Object.assign(previewSlot, { kind: "file", path, root, on, name, preview: true, updatedAt: now });
    setShared("file-view.slots", slots);
    run("tab.rename", { id: previewSlot.tabId, name });
    return void run("tab.select", { id: previewSlot.tabId });
  }
  const slotId = `fv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = { spaceId, tabId: null, kind: "file", path, root, on, name, preview: true, updatedAt: now };
  slots[slotId] = entry;
  setShared("file-view.slots", slots);
  run("tab.new", { name, space: spaceId, mod: "dg-file-view", props: { slotId, ...entry, beforeTabs: [...spaceTabIds] } });
}

export default class Notes extends View {
  init(_props, cx) {
    this.editor = null;
    this.spaceId = null;
    this.spaceName = "";
    this.fileName = null;
    this.filePath = null;
    this.notesDir = null;
    this.diskText = null;
    this.dirty = false;
    this.saving = false;
    this.suppressChange = false;
    this.conflict = false;
    this.error = null;
    this.saveTimer = null;
    this.loadSeq = 0;
    this.watchedDir = null;
    this.pendingKey = null;
    this.activeKey = null;

    if (checking()) return;

    if (shared("notes.settings") === undefined) {
      cx.spawn(async (cx) => {
        try {
          const raw = await readTextFile(`${appHome()}/data/notes/settings.json`).catch(() => null);
          const parsed = raw ? JSON.parse(raw) : {};
          if (shared("notes.settings") === undefined) {
            setShared("notes.settings", cleanNotesSettings(parsed));
          }
        } catch {
          if (shared("notes.settings") === undefined) setShared("notes.settings", { dir: "" });
        }
        cx.notify();
      });
    }
  }

  targetInfo() {
    const sp = spaces().find((s) => s.active) ?? null;
    const dir = resolveNotesDir(shared("notes.settings"), appHome(), home());
    const fileName = noteFileName(sp);
    const filePath = sp && fileName ? `${dir}/${fileName}` : null;
    const key = `${dir}\0${sp?.id ?? ""}\0${fileName ?? ""}`;
    return { sp, dir, fileName, filePath, key };
  }

  cancelSaveTimer() {
    if (this.saveTimer) {
      this.saveTimer.cancel();
      this.saveTimer = null;
    }
  }

  scheduleSync(target, cx) {
    this.pendingKey = target.key;
    const seq = ++this.loadSeq;

    // Capture any unsaved edits from the current note before switching away.
    const prevFlush = (this.dirty || this.saveTimer) && this.filePath && this.notesDir && this.editor
      ? {
          filePath: this.filePath,
          notesDir: this.notesDir,
          text: this.editor.value(),
          expected: this.diskText,
        }
      : null;
    this.cancelSaveTimer();

    cx.spawn(async (cx) => {
      if (prevFlush) {
        await this.writeCaptured(prevFlush).catch(() => {});
      }
      if (seq !== this.loadSeq) return;

      if (!target.sp || !target.filePath) {
        this.editor?.release();
        this.editor = null;
        this.spaceId = null;
        this.spaceName = "";
        this.fileName = null;
        this.filePath = null;
        this.notesDir = target.dir;
        this.diskText = null;
        this.dirty = false;
        this.conflict = false;
        this.error = null;
        this.activeKey = target.key;
        cx.notify();
        return;
      }

      try {
        await fs.mkdir(target.dir, { recursive: true });
      } catch (e) {
        if (seq !== this.loadSeq) return;
        this.error = String(e?.message ?? e);
      }

      this.watch(target.dir, cx);

      const text = await readTextFile(target.filePath).catch(() => null);
      if (seq !== this.loadSeq) return;

      const t = theme();
      this.editor?.release();
      this.editor = EditorState.new({
        language: "md",
        value: text ?? "",
        font_family: settings().font_family,
        font_size: 13,
        line_numbers: false,
        folding: false,
        soft_wrap: true,
        syntax: {
          keyword: t.ansi5,
          string: t.ansi2,
          comment: t.dim,
          function: t.ansi4,
          type: t.ansi3,
          number: t.ansi1,
          constant: t.ansi6,
        },
      });
      this.editor.on("change", (_e, cx) => {
        if (this.suppressChange) return;
        const current = this.editor?.value() ?? "";
        this.dirty = current !== (this.diskText ?? "");
        if (this.error) this.error = null;
        this.cancelSaveTimer();
        if (this.dirty) {
          this.saveTimer = cx.timer.after(AUTOSAVE_MS, (cx) => {
            this.saveTimer = null;
            this.flushCurrent(cx);
          });
        }
        cx.notify();
      });
      this.editor.on("blur", (_e, cx) => {
        if (this.dirty || this.saveTimer) this.flushCurrent(cx);
      });

      this.spaceId = target.sp.id;
      this.spaceName = target.sp.name || "";
      this.fileName = target.fileName;
      this.filePath = target.filePath;
      this.notesDir = target.dir;
      this.diskText = text;
      this.dirty = false;
      this.conflict = false;
      this.error = null;
      this.activeKey = target.key;
      cx.notify();
    });
  }

  watch(dir, cx) {
    if (!dir || this.watchedDir === dir) return;
    this.watchedDir = dir;
    const watched = dir;
    cx.spawn(async (cx) => {
      try {
        while (this.watchedDir === watched) {
          await watchFolder(watched);
          if (this.watchedDir !== watched) break;
          if (!this.dirty && !this.saving && !this.conflict && this.filePath && this.editor && this.notesDir === watched) {
            const targetPath = this.filePath;
            const text = await readTextFile(targetPath).catch(() => null);
            if (this.filePath === targetPath && !this.dirty && !this.saving && !this.conflict && text !== this.diskText) {
              this.diskText = text;
              this.suppressChange = true;
              this.editor.set_value(text ?? "");
              this.suppressChange = false;
              cx.notify();
            }
          }
        }
      } catch {
        if (this.watchedDir === watched) this.watchedDir = null;
      }
    });
  }

  async writeCaptured({ filePath, notesDir, text, expected }) {
    await fs.mkdir(notesDir, { recursive: true });
    await writeTextFile(filePath, text, expected);
  }

  async flushNow({ overwrite = false, ensureFile = false } = {}) {
    if (!this.filePath || !this.notesDir || !this.editor) return true;
    if (this.saving) return false;
    this.cancelSaveTimer();
    const targetPath = this.filePath;
    const targetDir = this.notesDir;
    const nextText = this.editor.value();
    const expected = this.diskText;
    if (!overwrite && !ensureFile && nextText === (expected ?? "") && !this.dirty) return true;

    this.saving = true;
    this.error = null;
    try {
      await fs.mkdir(targetDir, { recursive: true });
      if (overwrite) {
        const latest = await readTextFile(targetPath).catch(() => null);
        await writeTextFile(targetPath, nextText, latest);
      } else {
        await writeTextFile(targetPath, nextText, expected);
      }
      if (this.filePath === targetPath) {
        this.diskText = nextText;
        this.dirty = (this.editor?.value() ?? nextText) !== nextText;
        this.conflict = false;
        this.error = null;
      }
      return true;
    } catch (e) {
      if (this.filePath === targetPath) {
        const onDisk = await readTextFile(targetPath).catch(() => null);
        if (isConflictError(e) || onDisk !== expected) {
          this.conflict = true;
          this.error = null;
        } else {
          this.error = String(e?.message ?? e);
        }
      }
      return false;
    } finally {
      this.saving = false;
    }
  }

  flushCurrent(cx, opts = {}) {
    if (!this.filePath || !this.editor || this.saving) return;
    cx.notify();
    cx.spawn(async (cx) => {
      await this.flushNow(opts);
      cx.notify();
    });
  }

  reloadFromDisk(cx) {
    if (!this.filePath || !this.editor) return;
    this.cancelSaveTimer();
    const targetPath = this.filePath;
    cx.spawn(async (cx) => {
      const text = await readTextFile(targetPath).catch(() => null);
      if (this.filePath !== targetPath || !this.editor) return;
      this.diskText = text;
      this.suppressChange = true;
      this.editor.set_value(text ?? "");
      this.suppressChange = false;
      this.dirty = false;
      this.conflict = false;
      this.error = null;
      cx.notify();
    });
  }

  openInFileView(cx) {
    if (!this.filePath || !this.notesDir || !this.fileName || !this.spaceId) return;
    const spaceId = this.spaceId;
    const root = this.notesDir;
    const path = this.fileName;
    const ensure = this.diskText === null || this.dirty || this.saveTimer !== null;
    if (!ensure) {
      openFileTab({ spaceId, root, path, name: path, on: null });
      return;
    }
    cx.spawn(async (cx) => {
      const ok = await this.flushNow({ ensureFile: true });
      cx.notify();
      if (ok) openFileTab({ spaceId, root, path, name: path, on: null });
    });
  }

  render(cx) {
    const t = theme();
    const s = style();
    if (!checking()) {
      const target = this.targetInfo();
      if (target.key !== this.pendingKey) {
        this.scheduleSync(target, cx);
      }
    }

    const status = this.conflict
      ? "Conflict on disk"
      : this.saving
        ? "Saving…"
        : this.dirty
          ? "Unsaved"
          : "";
    const subtitle = this.fileName
      ? (status ? `${this.fileName} · ${status}` : this.fileName)
      : "No active space";

    return panel(t, { id: "dg-notes" })
      .on_key_down((e, cx) => {
        const k = e.key?.toLowerCase();
        if (k === "s" && (e.modifiers?.control || e.modifiers?.platform) && !e.modifiers?.alt && !e.modifiers?.shift) {
          this.flushCurrent(cx);
          cx.stop_propagation();
        }
      })
      .child(
        header(t, {
          icon: "mods/dg-notes/notes.svg",
          title: "Notes",
          subtitle,
          right: [
            iconButton(
              t,
              "notes-open-file",
              "mods/dg-notes/open-file.svg",
              "Open in File View",
              (cx) => this.openInFileView(cx),
              { disabled: !this.filePath },
            ),
          ],
        }),
      )
      .when(s.header === "plain" && Boolean(this.fileName), (el) =>
        el.child(
          h_flex()
            .h(24)
            .flex_none()
            .px(14)
            .gap(8)
            .items_center()
            .border_b(1)
            .border_color(t.border)
            .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(this.fileName))
            .when(Boolean(status), (row) =>
              row.child(div().flex_none().text_size(10.5).text_color(this.conflict ? t.ansi3 : t.dim).child(status)),
            ),
        ),
      )
      .when(this.conflict, (el) =>
        el.child(
          h_flex()
            .flex_none()
            .px(12)
            .py(6)
            .gap(8)
            .items_center()
            .bg(tint(t.ansi3, "1f"))
            .border_b(1)
            .border_color(t.border)
            .child(div().flex_1().min_w(0).text_size(11.5).text_color(t.foreground).child("File changed on disk"))
            .child(button(t, "notes-reload", "Reload", (cx) => this.reloadFromDisk(cx), { h: 22 }))
            .child(button(t, "notes-overwrite", "Overwrite", (cx) => this.flushCurrent(cx, { overwrite: true }), { kind: "accent", h: 22 })),
        ),
      )
      .when(Boolean(this.error), (el) =>
        el.child(
          div()
            .flex_none()
            .px(12)
            .py(6)
            .bg(tint(t.ansi1, "1f"))
            .border_b(1)
            .border_color(t.border)
            .text_size(11.5)
            .text_color(t.ansi1)
            .child(this.error),
        ),
      )
      .child(
        !this.spaceId
          ? v_flex().flex_1().min_h(0).justify_center().child(
              emptyState(t, {
                icon: "mods/dg-notes/notes.svg",
                title: "No active space",
                hint: "Select a space to edit its note.",
              }),
            )
          : this.editor
            ? v_flex().flex_1().min_h(0).px(8).py(6).child(Editor.new(this.editor).flex_1().w_full().min_h(0))
            : v_flex().flex_1().min_h(0).p(14).child(div().text_size(12).text_color(t.dim).child("Loading note…")),
      );
  }
}
