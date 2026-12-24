"""Local consent and spending controls for a single canvas task."""

import json
from contextlib import closing

from engine.harness import PRICES, ProviderError, Run, charge, ledger


PRO = "gpt-6.3-astra"
MINI = "gpt-5.4-mini"
TERRA = "gpt-6.1-terra"


def select_model(mode, role, size, failed, image, fallback):
    if mode == "adaptive":
        if failed or size > 18000:
            return PRO, "repair or long context"
        if image or size > 6500:
            return TERRA, "visual input or medium context"
        return MINI, "short text context"
    return {"pro": PRO, "economy": MINI, "terra": TERRA}.get(
        mode, fallback
    ), "fixed profile"


class CanvasRun(Run):
    def __init__(self, folder, *, model=None):
        super().__init__(folder, model=model)
        request = self.folder / "request.json"
        self.mode = (
            json.loads(request.read_text()).get("mode", "") if request.is_file() else ""
        )
        self.used_models = []
        self.escalate = set()

    def emit(self, role, message, **fields):
        if message.startswith(("Execution check failed", "Object failed validation")):
            self.escalate.add(role)
        if role == "Reviewer" and fields.get("action"):
            self.escalate.add("Analyst")
        super().emit(role, message, **fields)

    def structured(self, role, task, required, limit=1400, *, image=None):
        from engine.harness import save

        result = super().structured(role, task, required, limit, image=image)
        name = f"{self.index:02d}-{role.lower().replace(' ', '-')}.json"
        save(self.folder / name, result)
        self.emit(role, "Structured output validated", artifact=name)
        return result

    def call(self, role, task, *, limit=2400, model=None, effort="low", image=None):
        if (self.folder / "stop").exists():
            raise ProviderError(
                "Stopped by the researcher before the next model request."
            )
        request = self.folder / "request.json"
        if model is None:
            model, reason = select_model(
                self.mode,
                role,
                len(task.encode()),
                role in self.escalate,
                image is not None,
                self.model,
            )
            if self.mode:
                self.emit(
                    "Router",
                    reason,
                    role_name=role,
                    model=model,
                    profile=self.mode,
                    input_bytes=len(task.encode()),
                )
        if request.is_file():
            maximum = json.loads(request.read_text()).get("limit_usd")
            if maximum is not None:
                name = model or self.model
                if name not in PRICES:
                    raise ProviderError("This model has no configured cost estimate.")
                # One worker per run. The global transaction in reserve() remains authoritative.
                with closing(ledger()) as db:
                    used = db.execute(
                        "select coalesce(sum(usd),0) from calls where run=?",
                        (self.folder.name,),
                    ).fetchone()[0]
                size = (
                    len(task.encode())
                    + len(role.encode())
                    + 2560
                    + (4000 if image else 0)
                )
                if used + charge(name, size, limit) > maximum:
                    raise ProviderError("This task reached its chosen spending limit.")
        self.used_models.append(model)
        return super().call(
            role, task, limit=limit, model=model, effort=effort, image=image
        )
