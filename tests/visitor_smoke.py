"""Local simulation of the TLS-terminated application. No paid calls."""

import os
import secrets
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with tempfile.TemporaryDirectory() as t:
    home = Path(t)
    host = "review.example.org"
    pw = secrets.token_urlsafe(32)
    state = home / ".local/state/whales-visitor"
    os.environ.update(
        TRACELEAF_VISITOR="1",
        TRACELEAF_HOST=host,
        TRACELEAF_ACCESS=pw,
        TRACELEAF_EXPIRES=str(int(time.time() + 3600)),
        CANVAS_RUNS=str(state / "runs"),
        HOME=t,
        RUN_BUDGET_USD="100",
    )
    for name in (
        "TRACELEAF_REPLAY_ONLY",
        "TRACELEAF_SYSTEMD_CREDS",
        "CANVAS_DATA",
        "OPENAI_API_KEY",
    ):
        os.environ.pop(name, None)
    import app
    from engine.harness import BUDGET, LEDGER, ProviderError, reserve
    from replay import replay

    replay()
    assert not app.load_for_process()
    assert LEDGER == state / "budget.sqlite" and BUDGET == 20
    url = "https://" + host
    with TestClient(app.app, base_url=url) as client:
        for u in (
            "/",
            "/api/session",
            "/api/runs/74da761a4571/frame",
            "/api/runs/74da761a4571/file/values.json",
        ):
            assert client.get(u).status_code == 401
            assert client.get(u, auth=("reviewer", "no")).status_code == 401
            assert client.get(u, auth=("reviewer", pw)).status_code == 200
        print(
            "PASS unauthenticated, wrong and valid credentials on home, session, saved frame and raw data"
        )
        client.auth = ("reviewer", pw)
        info = client.get("/api/session").json()
        assert len(info["history"]) == 8 and info["cap"] == 20 and info["spent"] == 0
        assert info["visitor_until"] == app.invitation.expires and not info["live"]
        for route in ("runs", "read", "guide"):
            headers = {"origin": url, "x-canvas": "1"}
            assert (
                client.post("/api/" + route, headers=headers, json={}).status_code
                == 428
            )
            headers["x-traceleaf-confirmed"] = "1"
            assert (
                client.post("/api/" + route, headers=headers, json={}).status_code
                == 503
            )
        assert app.total() == 0
        print(
            "PASS all paid routes require consent and a dedicated service key before work"
        )
        # Simulate a configured service with no remaining allowance. No model is run.
        lookup = app.load_for_process
        app.load_for_process = lambda: True
        limit = app.BUDGET
        app.BUDGET = 0
        for route in ("runs", "read", "guide"):
            assert (
                client.post("/api/" + route, headers=headers, json={}).status_code
                == 429
            )
        assert not app.pending and app.total() == 0
        app.BUDGET = limit
        app.load_for_process = lookup
        print("PASS exhausted-budget fixture blocks all paid routes without queueing")
        assert client.get("/", headers={"host": "other.example.org"}).status_code == 403
        with TestClient(app.app, base_url="http://" + host) as plain:
            assert plain.get("/", auth=("reviewer", pw)).status_code == 403
        for org, expected in [
            ("", 403),
            ("https://other.example.org", 403),
            (url, 200),
        ]:
            response = client.post(
                "/api/datasets",
                headers={"origin": org, "x-canvas": "1"},
                json={
                    "project": "default",
                    "files": [{"name": "test.csv", "text": "x\n1"}],
                },
            )
            assert response.status_code == expected, (org, response.status_code)
        app.invitation.expires = 0
        assert client.get("/").status_code == 403
        assert client.get("/api/session").headers["X-TraceLeaf-Expired"] == "1"
        assert client.post("/api/runs", headers=headers, json={}).status_code == 403
        print(
            "PASS same-origin table upload, expired invitation and clean visitor history"
        )
    try:
        reserve("not-sent", "test", "Analyst", "gpt-6.3-astra", "test", 600000)
        raise AssertionError("expected cap rejection")
    except ProviderError as e:
        assert "ceiling" in str(e)
    print(
        "PASS isolated $20 application ledger and rejection above ceiling. No API usage. No network deployment."
    )

    reserve("local-only", "fake-run", "Analyst", "gpt-5.4-mini", "demo", 100)
    amount = app.total()
    restored = subprocess.check_output(
        [sys.executable, "-c", "from engine.harness import total;print(total())"],
        cwd=Path(__file__).resolve().parents[1],
        text=True,
    )
    assert 0 < float(restored) == amount
    print("PASS synthetic reservation survives process restart in temporary ledger")
    credentials = home / "test-credentials"
    credentials.mkdir()
    (credentials / "access").write_text(pw)
    (credentials / "api_key").write_text("test-only")
    os.environ.update(
        TRACELEAF_SYSTEMD_CREDS="1", CREDENTIALS_DIRECTORY=str(credentials)
    )
    instance = app.Invitation(state / "runs")
    assert instance.expected == app.invitation.expected
    assert os.environ.pop("OPENAI_API_KEY") == "test-only"
    print("PASS file credentials with temporary fixtures, no provider request")
    os.environ["TRACELEAF_REPLAY_ONLY"] = "1"
    os.environ["OPENAI_API_KEY"] = "test-only"
    (credentials / "api_key").unlink()
    app.Invitation(state / "runs")
    assert not app.load_for_process()
    print("PASS replay-only mode ignores inherited credentials")
