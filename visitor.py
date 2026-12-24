"""One private reviewer per installation. Terminate TLS in a trusted loopback proxy."""

import base64
import hmac
import os
import re
import time
from pathlib import Path

from fastapi.responses import PlainTextResponse


class Invitation:
    def __init__(self, runs):
        self.host = os.environ.get("TRACELEAF_HOST", "").strip().lower()
        self.expires = int(os.environ.get("TRACELEAF_EXPIRES", "0"))
        password = os.environ.get("TRACELEAF_ACCESS", "")
        if os.environ.get("TRACELEAF_SYSTEMD_CREDS") == "1":
            directory = Path(os.environ["CREDENTIALS_DIRECTORY"])
            password = (directory / "access").read_text().strip()
            if os.environ.get("TRACELEAF_REPLAY_ONLY") != "1":
                dedicated = (directory / "api_key").read_text().strip()
                if (
                    not dedicated
                    or not dedicated.isascii()
                    or any(character.isspace() for character in dedicated)
                ):
                    raise RuntimeError("Provide a dedicated trial API key.")
                os.environ["OPENAI_API_KEY"] = dedicated
        state = Path.home() / ".local/state/whales-visitor"
        if not re.fullmatch(r"[a-z0-9][a-z0-9.-]+\.[a-z]{2,}", self.host):
            raise RuntimeError("Set TRACELEAF_HOST to a dedicated DNS name.")
        if not re.fullmatch(r"[A-Za-z0-9_-]{32,128}", password):
            raise RuntimeError(
                "Generate a unique invitation with secrets.token_urlsafe(32)."
            )
        if not time.time() < self.expires:
            raise RuntimeError("Set TRACELEAF_EXPIRES to a future UTC Unix timestamp.")
        if runs.resolve() != (state / "runs").resolve() or runs.is_symlink():
            raise RuntimeError(
                "The review server requires its own CANVAS_RUNS directory."
            )
        self.expected = b"Basic " + base64.b64encode(("reviewer:" + password).encode())

    def reject(self, req):
        if req.url.scheme != "https" or req.headers.get("host") != self.host:
            return PlainTextResponse("Private HTTPS endpoint required", 403)
        if time.time() >= self.expires:
            return PlainTextResponse(
                "Invitation expired",
                403,
                headers={"X-TraceLeaf-Expired": "1", "Cache-Control": "no-store"},
            )
        value = req.headers.get("authorization", "").encode("latin-1")
        if not hmac.compare_digest(value, self.expected):
            return PlainTextResponse(
                "Invitation required",
                401,
                headers={
                    "WWW-Authenticate": 'Basic realm="TraceLeaf private review"',
                    "Cache-Control": "no-store",
                },
            )
        if req.method != "GET" and req.headers.get("origin") != "https://" + self.host:
            return PlainTextResponse("Same-origin requests only", 403)
        return None
