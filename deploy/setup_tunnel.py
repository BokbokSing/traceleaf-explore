#!/usr/bin/python3 -I
"""Save one ngrok credential outside the workspace. Does not open a tunnel."""

import getpass
import json
import os
import re
import subprocess
import sys
import tempfile
import warnings
from pathlib import Path


def save(folder, binary):
    if not sys.stdin.isatty() or not sys.stderr.isatty():
        raise SystemExit("Open a WSL terminal to run setup. Do not pipe secrets.")
    os.umask(0o077)
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    if (
        folder.is_symlink()
        or folder.stat().st_uid != os.getuid()
        or folder.stat().st_mode & 0o077
    ):
        raise SystemExit("Use a private owner-only configuration directory.")
    config = folder / "ngrok.yml"
    if config.exists():
        raise SystemExit("A credential is already configured. Nothing was changed.")
    warnings.simplefilter("error", getpass.GetPassWarning)
    token = getpass.getpass(
        "Paste ngrok Authtoken (hidden), then press Enter: "
    ).strip()
    if not re.fullmatch(r"[a-zA-Z0-9_.-]{20,256}", token):
        raise SystemExit("Paste only the token from the dashboard. Nothing was saved.")
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        draft = Path(tmp) / "config.yml"
        draft.write_text(
            'version: "3"\nagent:\n  web_addr: false\n  update_check: false\n  authtoken: '
            + json.dumps(token)
            + "\n"
        )
        draft.chmod(0o600)
        if subprocess.run(
            [binary, "config", "check", "--config", draft],
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            env={"PATH": "/usr/bin:/bin", "HOME": tmp},
        ).returncode:
            raise SystemExit("Invalid ngrok configuration. Nothing was saved.")
        os.link(draft, config)
    print("Saved locally. No tunnel started. Account not tested.")


if __name__ == "__main__":
    save(
        Path.home() / ".config/traceleaf",
        Path.home() / ".local/share/traceleaf/bin/ngrok",
    )
