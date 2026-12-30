#!/usr/bin/env python3
"""MIME type, desktop application discovery, launching, and reveal helper for Herdr file-view."""

import json
import mimetypes
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

try:
    import gi

    gi.require_version("Gio", "2.0")
    gi.require_version("GLib", "2.0")
    from gi.repository import Gio, GLib

    HAS_GI = True
except Exception:
    Gio = None
    GLib = None
    HAS_GI = False

IMAGE_EXTS = {
    "png",
    "jpg",
    "jpeg",
    "webp",
    "gif",
    "bmp",
    "ico",
    "tiff",
    "tif",
    "avif",
    "heic",
    "heif",
    "svg",
}
AUDIO_EXTS = {
    "mp3",
    "wav",
    "flac",
    "ogg",
    "oga",
    "opus",
    "m4a",
    "aac",
    "wma",
    "aiff",
    "aif",
}
VIDEO_EXTS = {
    "mp4",
    "mkv",
    "webm",
    "mov",
    "avi",
    "m4v",
    "wmv",
    "flv",
    "mpeg",
    "mpg",
    "ogv",
}
GENERIC_MIMES = {"", "application/octet-stream", "inode/x-empty"}


def emit(payload, exit_code=0):
    print(json.dumps(payload, ensure_ascii=False))
    sys.exit(exit_code)


def classify_media_kind(mime, path):
    m = (mime or "").lower()
    ext = os.path.splitext(path)[1].lstrip(".").lower()
    if m in ("application/pdf", "application/x-pdf") or ext == "pdf":
        return "pdf"
    if m.startswith("image/"):
        return "image"
    if m.startswith("audio/"):
        return "audio"
    if m.startswith("video/"):
        return "video"
    if ext == "ts":
        # Never classify TypeScript files as MPEG-TS video unless MIME explicitly says video/*.
        return None
    if ext in IMAGE_EXTS:
        return "image"
    if ext in AUDIO_EXTS:
        return "audio"
    if ext in VIDEO_EXTS:
        return "video"
    return None


def desktop_source(desktop_file):
    if not desktop_file:
        return "system"
    if "/flatpak/" in desktop_file:
        return "flatpak"
    if "/snapd/" in desktop_file:
        return "snap"
    user_dir = os.path.expanduser("~/.local/share/applications/")
    if desktop_file.startswith(user_dir):
        return "user"
    return "system"


def serialize_app(app, is_default=False):
    desktop_file = app.get_filename() if hasattr(app, "get_filename") else None
    terminal = bool(app.get_boolean("Terminal")) if hasattr(app, "get_boolean") else False
    return {
        "id": app.get_id() or "",
        "name": app.get_name() or "",
        "description": app.get_description() or "",
        "executable": app.get_executable() or "",
        "desktopFile": desktop_file,
        "source": desktop_source(desktop_file),
        "terminal": terminal,
        "isDefault": bool(is_default),
    }


def app_dedup_key(app):
    name = (app.get_name() or "").strip().lower()
    exe = os.path.basename(app.get_executable() or "").strip().lower()
    if exe:
        return (name, exe)
    return (name, (app.get_id() or "").strip().lower())


def inspect_with_gi(path):
    gfile = Gio.File.new_for_path(path)
    info = gfile.query_info(
        "standard::content-type,standard::size",
        Gio.FileQueryInfoFlags.NONE,
        None,
    )
    size = int(info.get_size())
    mime = info.get_content_type() or "application/octet-stream"
    mime_desc = Gio.content_type_get_description(mime) or mime
    can_set_default = mime not in GENERIC_MIMES

    default_app = Gio.AppInfo.get_default_for_type(mime, False)
    default_id = default_app.get_id() if default_app else None

    recommended = []
    seen_ids = set()
    seen_keys = set()

    def try_add_rec(app, is_default=False):
        if not app or not app.should_show():
            return
        aid = app.get_id() or ""
        key = app_dedup_key(app)
        if (aid and aid in seen_ids) or key in seen_keys:
            return
        if aid:
            seen_ids.add(aid)
        seen_keys.add(key)
        recommended.append(serialize_app(app, is_default=is_default or (aid == default_id)))

    if default_app:
        try_add_rec(default_app, is_default=True)
    for app in Gio.AppInfo.get_recommended_for_type(mime):
        try_add_rec(app)
    for app in Gio.AppInfo.get_all_for_type(mime):
        try_add_rec(app)

    others = []
    for app in Gio.AppInfo.get_all():
        if not app.should_show():
            continue
        if not (app.supports_files() or app.supports_uris()):
            continue
        aid = app.get_id() or ""
        key = app_dedup_key(app)
        if (aid and aid in seen_ids) or key in seen_keys:
            continue
        if aid:
            seen_ids.add(aid)
        seen_keys.add(key)
        others.append(serialize_app(app, is_default=False))

    others.sort(key=lambda a: (a["name"].lower(), a["id"].lower()))

    return {
        "exists": True,
        "isDir": False,
        "size": size,
        "mime": mime,
        "mimeDescription": mime_desc,
        "canSetDefault": can_set_default,
        "mediaKind": classify_media_kind(mime, path),
        "recommended": recommended,
        "others": others,
    }


def inspect_fallback(path):
    st = os.stat(path)
    mime = mimetypes.guess_type(path)[0] or "application/octet-stream"
    if shutil.which("gio"):
        res = subprocess.run(
            ["gio", "info", "-a", "standard::content-type", path],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        if res.returncode == 0:
            for line in res.stdout.splitlines():
                if "standard::content-type:" in line:
                    mime = line.split(":", 2)[-1].strip() or mime
                    break
    return {
        "exists": True,
        "isDir": False,
        "size": int(st.st_size),
        "mime": mime,
        "mimeDescription": mime,
        "canSetDefault": mime not in GENERIC_MIMES,
        "mediaKind": classify_media_kind(mime, path),
        "recommended": [],
        "others": [],
    }


def cmd_inspect(path):
    if not os.path.exists(path):
        return {
            "exists": False,
            "brokenSymlink": os.path.islink(path),
        }
    if os.path.isdir(path):
        return {
            "exists": True,
            "isDir": True,
        }
    if HAS_GI:
        return inspect_with_gi(path)
    return inspect_fallback(path)


def spawn_detached(cmd):
    subprocess.Popen(
        cmd,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
        close_fds=True,
    )


def _default_opener():
    if sys.platform == "darwin":
        return ["open"]
    if shutil.which("gio"):
        return ["gio", "open"]
    if shutil.which("xdg-open"):
        return ["xdg-open"]
    raise RuntimeError("No opener available (open, gio or xdg-open)")


def find_desktop_app(target):
    if "/" in target:
        return Gio.DesktopAppInfo.new_from_filename(target)
    return Gio.DesktopAppInfo.new(target)


def cmd_launch(target, path):
    if not os.path.exists(path):
        raise FileNotFoundError(f"File not found: {path}")

    if target == "--default":
        if sys.platform == "win32":
            spawn_detached(["explorer.exe", os.path.normpath(path)])
            return {"ok": True, "app": "System Default"}
        spawn_detached(_default_opener() + [path])
        return {"ok": True, "app": "System Default"}

    if HAS_GI:
        app = find_desktop_app(target)
        if not app:
            raise LookupError(f"Application not found: {target}")
        desktop_file = app.get_filename()
        app_id = app.get_id() or target
        app_name = app.get_name() or app_id
        if desktop_file and shutil.which("gio"):
            spawn_detached(["gio", "launch", desktop_file, path])
        elif shutil.which("gtk-launch"):
            spawn_detached(["gtk-launch", app_id, path])
        else:
            app.launch([Gio.File.new_for_path(path)], None)
        return {"ok": True, "app": app_name}

    if shutil.which("gtk-launch"):
        spawn_detached(["gtk-launch", target, path])
        return {"ok": True, "app": target}
    raise RuntimeError("Cannot launch application without gi or gtk-launch")


def cmd_launch_copy(path):
    """Copy a file into the system temp folder and open the copy with the default app."""
    if not os.path.exists(path):
        raise FileNotFoundError(f"File not found: {path}")
    dest_dir = Path(tempfile.gettempdir()) / "herdr-file-view"
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / Path(path).name
    shutil.copyfile(path, dest)
    return cmd_launch("--default", str(dest))


CHUNK_MIB = 6  # hc exec returns at most 8 MiB of output per call


def _hc():
    found = shutil.which("hc") or shutil.which("hc.exe")
    if found:
        return found
    for cand in (Path.home() / ".local" / "bin" / "hc", Path.home() / ".local" / "bin" / "hc.exe"):
        if cand.exists():
            return str(cand)
    raise RuntimeError("hc not found on this computer")


def _hc_exec(machine, argv, timeout=120):
    cmd = [_hc(), "exec", "--on", machine, "--timeout", str(timeout), *argv]
    return subprocess.run(cmd, capture_output=True, timeout=timeout + 30, check=False)  # noqa: S603


def _err_text(res, fallback):
    return (res.stderr or res.stdout or b"").decode("utf-8", "replace").strip() or fallback


def _remote_stat(machine, remote_path):
    """(size, mtime) of a remote file; mtime is "" where GNU stat is missing."""
    res = _hc_exec(machine, ["stat", "-c", "%s %Y", remote_path])
    if res.returncode == 0:
        size, mtime = res.stdout.decode().split()[:2]
        return int(size), mtime
    res = _hc_exec(machine, ["wc", "-c", remote_path])
    if res.returncode != 0:
        raise RuntimeError(_err_text(res, "Cannot read the remote file"))
    return int(res.stdout.decode().split()[0]), ""


def _copy_chunks(machine, remote_path, part, size):
    """Append 6 MiB pieces to `part`, resuming from the last whole piece."""
    chunk = CHUNK_MIB * 1024 * 1024
    have = (part.stat().st_size // chunk) * chunk if part.exists() else 0
    with open(part, "ab" if have else "wb") as out:
        out.truncate(have)
        out.seek(have)
        block = have // chunk
        while out.tell() < size:
            argv = ["dd", f"if={remote_path}", "bs=1048576", f"skip={block * CHUNK_MIB}", f"count={CHUNK_MIB}", "status=none"]
            res = _hc_exec(machine, argv)
            if res.returncode != 0 or not res.stdout:
                raise RuntimeError(_err_text(res, "Copy from the server stopped"))
            out.write(res.stdout)
            block += 1


def cmd_fetch(machine, remote_path):
    """Copy a file from another machine in chunks (over hc exec) to the temp folder; return the copy's path."""
    size, mtime = _remote_stat(machine, remote_path)
    key = hashlib.sha256(f"{machine}:{remote_path}:{size}:{mtime}".encode()).hexdigest()[:10]
    dest_dir = Path(tempfile.gettempdir()) / "herdr-file-view" / key
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / Path(remote_path.replace("\\", "/")).name
    part = dest.with_name(dest.name + ".part")
    if not (dest.exists() and dest.stat().st_size == size):
        _copy_chunks(machine, remote_path, part, size)
        if part.stat().st_size != size:
            raise RuntimeError(f"Copy incomplete ({part.stat().st_size} of {size} bytes)")
        os.replace(part, dest)
    return {"ok": True, "path": str(dest)}


def cmd_fetch_open(machine, remote_path):
    """Copy a file from another machine, then open the copy with the default app."""
    return cmd_launch("--default", cmd_fetch(machine, remote_path)["path"])


def cmd_set_default(mime, desktop_id):
    mime = (mime or "").strip()
    if mime in GENERIC_MIMES:
        raise ValueError(f"Refusing to set default for generic MIME type: {mime or 'empty'}")

    if HAS_GI:
        app = find_desktop_app(desktop_id)
        if not app:
            raise LookupError(f"Application not found: {desktop_id}")
        if not app.set_as_default_for_type(mime):
            raise RuntimeError(f"Failed to set {desktop_id} as default for {mime}")
        return {"ok": True, "mime": mime, "id": app.get_id() or desktop_id}

    if shutil.which("gio"):
        res = subprocess.run(
            ["gio", "mime", mime, desktop_id],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        if res.returncode != 0:
            raise RuntimeError(res.stderr.strip() or "gio mime failed")
        return {"ok": True, "mime": mime, "id": desktop_id}

    raise RuntimeError("Cannot update default MIME handler without gi or gio")


def cmd_reveal(path):
    if not os.path.lexists(path):
        raise FileNotFoundError(f"File not found: {path}")

    resolved = Path(path).resolve(strict=False)
    uri = resolved.as_uri()
    if HAS_GI:
        try:
            bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
            bus.call_sync(
                "org.freedesktop.FileManager1",
                "/org/freedesktop/FileManager1",
                "org.freedesktop.FileManager1",
                "ShowItems",
                GLib.Variant("(ass)", ([uri], "")),
                None,
                Gio.DBusCallFlags.NONE,
                2000,
                None,
            )
            return {"ok": True}
        except Exception:
            pass

    if sys.platform == "darwin":
        spawn_detached(["open", "-R", str(resolved)])
        return {"ok": True}
    spawn_detached(_default_opener() + [str(resolved.parent)])
    return {"ok": True}


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if not args:
        emit({"error": "Usage: open-with.py <inspect|launch|set-default|reveal> ..."}, 1)

    cmd = args[0]
    handlers = {
        "inspect": (1, cmd_inspect),
        "launch": (2, cmd_launch),
        "launch-copy": (1, cmd_launch_copy),
        "fetch": (2, cmd_fetch),
        "fetch-open": (2, cmd_fetch_open),
        "set-default": (2, cmd_set_default),
        "reveal": (1, cmd_reveal),
    }
    try:
        want, fn = handlers.get(cmd, (None, None))
        if fn is None or len(args) != want + 1:
            emit({"error": f"Invalid arguments for command: {cmd}"}, 1)
        else:
            emit(fn(*args[1:]))
    except Exception as exc:
        emit({"error": str(exc)}, 1)


if __name__ == "__main__":
    main()
