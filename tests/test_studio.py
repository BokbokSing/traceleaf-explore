import base64, secrets, sys
from pathlib import Path
import time
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from controls import select_model
from datasets import dataset, parse, register
from visitor import Invitation
from starlette.requests import Request


@pytest.mark.parametrize(
    "name,text,expected",
    [
        ("a.tsv", "a\tb\n2\t3", "a,b\r\n2,3"),
        ("b.csv", '\ufeffa,b\n"1,2",3', 'a,b\r\n"1,2",3'),
        ("c.json", '[{"a":1},{"b":3}]', "a,b\r\n1,\r\n,3"),
        ("d.jsonl", '{"a":2}\n{"a":4}', "a\r\n2\r\n4"),
    ],
)
def test_import(name, text, expected):
    assert parse(name, text).decode() == expected + "\r\n"


@pytest.mark.parametrize(
    "name,text",
    [
        ("x.csv", "A,a\n1,2"),
        ("x.tsv", "a\tb\n2"),
        ("x.json", '[{"nested":[]}]'),
        ("bad.csv", "a,b"),
        ("x.pdf", "test"),
    ],
)
def test_reject(name, text):
    with pytest.raises(ValueError):
        parse(name, text)


def test_dataset_scope(tmp_path):
    u = register(tmp_path, "a", [dict(name="../../input.csv", text="k,v\n1,2")])["id"]
    folder, m = dataset(tmp_path, u, "a")
    assert list(m["tables"]) == ["t1_input.csv"]
    with pytest.raises(ValueError, match="another canvas"):
        dataset(tmp_path, u, "b")
    (folder / "t1_input.csv").write_text("k,v\n1,3")
    with pytest.raises(ValueError, match="changed"):
        dataset(tmp_path, u, "a")


def test_profiles():
    for args, word in [
        (("pro", 120, False, False), "astra"),
        (("adaptive", 130, True, False), "astra"),
        (("adaptive", 140, False, True), "terra"),
        (("adaptive", 180, False, False), "mini"),
        (("economy", 24000, True, True), "mini"),
    ]:
        mode, size, fail, image = args
        assert select_model(mode, "Analyst", size, fail, image, "unconfigured")[
            0
        ].endswith(word)


def test_invitation(monkeypatch, tmp_path):
    monkeypatch.setenv("HOME", str(tmp_path))
    host = "test.example.org"
    secret = secrets.token_urlsafe(32)
    monkeypatch.setenv("TRACELEAF_HOST", host)
    monkeypatch.setenv("TRACELEAF_ACCESS", secret)
    monkeypatch.setenv("TRACELEAF_EXPIRES", str(int(time.time()) + 500))
    with pytest.raises(RuntimeError):
        Invitation(tmp_path / "runs")
    inv = Invitation(tmp_path / ".local/state/whales-visitor/runs")

    def check(password=secret, tls=True, origin=""):
        auth = b"Basic " + base64.b64encode(("reviewer:" + password).encode())
        return inv.reject(
            Request(
                dict(
                    type="http",
                    method="POST" if origin else "GET",
                    scheme="https" if tls else "http",
                    path="/",
                    headers=[
                        (b"host", host.encode()),
                        (b"authorization", auth),
                        (b"origin", origin.encode()),
                    ],
                )
            )
        )

    assert check(tls=False).status_code == 403
    assert check(password="invalid").status_code == 401
    assert check(origin="https://elsewhere.example.org").status_code == 403
    assert check(origin="https://" + host) is None
    inv.expires = 0
    assert check().status_code == 403


def test_topic_guide_reports_selected_model(monkeypatch, tmp_path):
    import app
    import engine.harness as harness
    from engine.model_api import Reply

    monkeypatch.setattr(app, "RUNS", tmp_path / "runs")
    monkeypatch.setattr(harness, "LEDGER", tmp_path / "test-ledger.sqlite")
    monkeypatch.setenv("OPENAI_MODEL", "gpt-5.4-mini")
    calls = []

    def fake_ask(prompt, **kw):
        calls.append(kw["model"])
        return Reply(
            '{"prerequisites":"test","bridge":"test","exercise":"test"}', 20, 30
        )

    monkeypatch.setattr(harness, "ask", fake_ask)
    answer = app.guide(app.GuideRequest(topic="Test", question="How?"))
    assert calls == ["gpt-6.3-astra"] == [answer["model"]]
