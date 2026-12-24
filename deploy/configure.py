"""Create a new private trial directory. Never rotate an existing trial implicitly."""

import argparse
import os
import re
import secrets
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def create(directory: Path, host: str, expires: datetime):
    host = host.strip().lower()
    if (
        not re.fullmatch(
            r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", host
        )
        or len(host) > 253
    ):
        raise ValueError("Provide just the fully qualified DNS host.")
    if not expires.tzinfo or expires <= datetime.now(UTC):
        raise ValueError("Provide a future timestamp with a UTC offset.")
    if directory.resolve().is_relative_to(ROOT):
        raise ValueError("The credential directory must be outside this project.")
    directory.mkdir(mode=0o700, exist_ok=False)
    token = secrets.token_urlsafe(32)
    text = f"TRACELEAF_HOST={host}\nTRACELEAF_EXPIRES={int(expires.timestamp())}\n"
    for name, value in (("trial.env", text), ("access", token + "\n")):
        with os.fdopen(
            os.open(directory / name, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w"
        ) as f:
            f.write(value)
    print("Created a new trial with an absolute expiry. No live key was installed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", required=True)
    parser.add_argument("--until", required=True, type=datetime.fromisoformat)
    parser.add_argument("--directory", type=Path, default=Path("/etc/traceleaf"))
    args = parser.parse_args()
    try:
        create(args.directory, args.host, args.until)
    except FileExistsError:
        raise SystemExit(
            "A trial directory already exists. No credentials were replaced."
        ) from None
    except ValueError as err:
        raise SystemExit(str(err)) from None
