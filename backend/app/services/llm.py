import logging
import time
from functools import lru_cache
from typing import TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel

from app.core.config import settings

logger = logging.getLogger("mach.llm")

T = TypeVar("T", bound=BaseModel)


class UpstreamModelBusyError(RuntimeError):
    """Raised when Gemini models are temporarily unavailable due to high demand."""


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.removeprefix("```json").removeprefix("```")
        cleaned = cleaned.removesuffix("```")
    return cleaned.strip()


def _is_transient_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        token in msg
        for token in (
            "503",
            "429",
            "500",
            "504",
            "unavailable",
            "high demand",
            "overloaded",
            "resource_exhausted",
            "deadline",
            "timeout",
            "empty response",
        )
    )


@lru_cache(maxsize=1)
def get_gemini_client() -> genai.Client:
    if not settings.gemini_api_key:
        raise ValueError("GEMINI_API_KEY is not set in .env")
    return genai.Client(api_key=settings.gemini_api_key)


def generate_json(prompt: str, schema: type[T], model: str | None = None) -> T:
    client = get_gemini_client()
    primary_model = model or settings.gemini_planner_model
    fallback_model = settings.gemini_planner_fallback_model

    # Try primary model 5 times with progressive backoff on transient 503/429 errors,
    # then fall back to gemini-3.5-flash-lite (2 attempts) if primary stays unavailable.
    attempt_plan: list[tuple[str, float]] = [
        (primary_model, 0.0),
        (primary_model, 1.0),
        (primary_model, 2.0),
        (primary_model, 3.0),
        (primary_model, 4.0),
    ]
    if fallback_model and fallback_model != primary_model:
        attempt_plan.extend(
            [
                (fallback_model, 0.5),
                (fallback_model, 1.5),
            ]
        )

    last_exc: Exception | None = None
    skip_model: str | None = None

    for idx, (target_model, delay_sec) in enumerate(attempt_plan):
        if skip_model == target_model:
            continue
        if delay_sec > 0:
            time.sleep(delay_sec)
        try:
            response = client.models.generate_content(
                model=target_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_json_schema=schema.model_json_schema(),
                ),
            )
            raw = response.text
            if not raw:
                raise RuntimeError("Gemini returned an empty response")
            return schema.model_validate_json(_strip_json_fences(raw))
        except Exception as exc:
            last_exc = exc
            transient = _is_transient_error(exc)
            logger.warning(
                "generate_json attempt %d/%d failed on %s (transient=%s): %s",
                idx + 1,
                len(attempt_plan),
                target_model,
                transient,
                exc,
            )
            if not transient:
                # Non-transient error (e.g. 404/schema/auth) — stop retrying this model and move to fallback
                skip_model = target_model

    if last_exc and _is_transient_error(last_exc):
        raise UpstreamModelBusyError(
            "AI planner is temporarily experiencing high demand. Please retry in a few seconds."
        ) from last_exc

    assert last_exc is not None
    raise last_exc
