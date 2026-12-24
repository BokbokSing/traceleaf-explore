"""Project-only OpenAI Responses client. Never use ChatGPT CLI credentials."""

import os
from dataclasses import dataclass

from openai import APIError, APIStatusError, DefaultHttpxClient, OpenAI

from .session_key import load_for_process


class ProviderError(RuntimeError):
    """Only static, non-sensitive diagnostics may cross the API boundary."""


@dataclass(frozen=True)
class Reply:
    text: str
    input_tokens: int
    output_tokens: int
    cached_tokens: int = 0


def default_model():
    return os.environ.get("OPENAI_MODEL") or "gpt-5.4-mini"


def ask(prompt, *, model=None, max_tokens=1200, timeout=60, **options):
    """One attempt only, with storage off and no automatic redirects."""
    if not load_for_process():
        raise ProviderError("OPENAI_API_KEY unavailable to this project process")
    failure = "Provider unavailable"
    try:
        with OpenAI(
            api_key=os.environ["OPENAI_API_KEY"],
            base_url="https://api.openai.com/v1",
            max_retries=0,
            timeout=timeout,
            http_client=DefaultHttpxClient(follow_redirects=False, timeout=timeout),
        ) as client:
            result = client.responses.create(
                input=prompt,
                model=model or default_model(),
                store=False,
                max_output_tokens=max_tokens,
                **options,
            )
        if result.status != "completed" or not result.output_text:
            raise ProviderError("Model response incomplete or empty")
        usage = result.usage
        if usage is None:
            raise ProviderError("Model response missing usage data")
        return Reply(
            result.output_text,
            usage.input_tokens,
            usage.output_tokens,
            getattr(usage.input_tokens_details, "cached_tokens", 0) or 0,
        )
    except APIStatusError as exc:
        # Some API errors echo the submitted key. Never forward their message/body.
        safe_codes = {
            "invalid_api_key",
            "insufficient_quota",
            "model_not_found",
            "rate_limit_exceeded",
            "credit_balance_exhausted",
            "unsupported_country_region_territory",
            "permission_denied",
            "unsupported_parameter",
            "unsupported_value",
        }
        reason = (
            exc.code if isinstance(exc.code, str) and exc.code in safe_codes else "request_rejected"
        )
        failure = f"OpenAI HTTP {exc.status_code} ({reason})"
    except APIError:
        failure = "OpenAI API connection, timeout or protocol error"
    except ProviderError:
        raise
    except Exception:
        failure = "OpenAI client setup or response error"
    raise ProviderError(failure)
