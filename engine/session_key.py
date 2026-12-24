"""Optional WSL hand-off between two shells. No key goes in the workspace."""

import getpass
import os
import stat
import sys
import tempfile
from pathlib import Path


def _private_dir(create=False):
    folder = Path("/dev/shm") / f"fsu-whales-{os.getuid()}"
    if create:
        folder.mkdir(mode=0o700, exist_ok=True)
    meta = folder.lstat()
    if not stat.S_ISDIR(meta.st_mode) or meta.st_uid != os.getuid() or meta.st_mode & 0o077:
        raise PermissionError("Unsafe session directory")
    return folder


def load_for_process():
    if os.getenv("TRACELEAF_REPLAY_ONLY") == "1":
        return False
    if os.getenv("OPENAI_API_KEY", "").strip():
        return True
    # A reviewer instance must never pick up the operator's WSL development key.
    if os.getenv("TRACELEAF_VISITOR") == "1":
        return False
    try:
        path = _private_dir() / "session"
        with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "r") as stream:
            meta = os.fstat(stream.fileno())
            if not stat.S_ISREG(meta.st_mode) or meta.st_uid != os.getuid() or meta.st_mode & 0o077:
                raise PermissionError("Unsafe session file")
            value = stream.read(4097).strip()
    except FileNotFoundError:
        return False
    if (
        not value
        or len(value) > 4096
        or not value.isascii()
        or not value.isprintable()
        or " " in value
    ):
        return False
    os.environ["OPENAI_API_KEY"] = value
    return True


def main():
    if sys.argv[1:] == ["--clear"]:
        try:
            (_private_dir() / "session").unlink(missing_ok=True)
        except FileNotFoundError:
            pass
        print("Temporary project credential cleared.")
        return
    if sys.argv[1:] == ["--check"]:
        print("OPENAI_API_KEY present:", load_for_process())
        return
    if sys.argv[1:]:
        raise SystemExit("Use no arguments, --check, or --clear. Never pass a key as an argument.")
    value = os.getenv("OPENAI_API_KEY", "").strip()
    if not value:
        if not sys.stdin.isatty():
            raise SystemExit("Open a WSL terminal where OPENAI_API_KEY is exported.")
        import warnings

        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            value = getpass.getpass(
                "OPENAI_API_KEY is unset here. Enter it privately or Ctrl+C to cancel: "
            ).strip()
    if (
        not value
        or len(value) > 4096
        or not value.isascii()
        or not value.isprintable()
        or " " in value
    ):
        raise SystemExit("No usable credential. Nothing saved.")
    folder = _private_dir(create=True)
    fd, temp = tempfile.mkstemp(dir=folder)
    try:
        with os.fdopen(fd, "w") as f:
            f.write(value)
        os.replace(temp, folder / "session")
    finally:
        Path(temp).unlink(missing_ok=True)
    print("Project credential available in WSL temporary memory. Use --clear to remove.")


if __name__ == "__main__":
    main()
