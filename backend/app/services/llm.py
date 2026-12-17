import json
from functools import lru_cache
from typing import TypeVar

from openai import OpenAI
from pydantic import BaseModel

from app.core.config import settings

T = TypeVar("T", bound=BaseModel)


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.removeprefix("```json").removeprefix("```")
        cleaned = cleaned.removesuffix("```")
    return cleaned.strip()


@lru_cache(maxsize=1)
def get_llm_client() -> OpenAI:
    if not settings.llm_api_key:
        raise ValueError("LLM_API_KEY is not set in .env")
    return OpenAI(base_url=settings.llm_base_url, api_key=settings.llm_api_key)


def generate_json(prompt: str, schema: type[T]) -> T:
    client = get_llm_client()

    response = client.chat.completions.create(
        model=settings.llm_model,
        messages=[
            {
                "role": "system",
                "content": (
                    "Return ONLY valid JSON matching this JSON schema:\n"
                    f"{json.dumps(schema.model_json_schema(), indent=2)}"
                ),
            },
            {"role": "user", "content": prompt},
        ],
        response_format={"type": "json_object"},
        extra_body={"reasoning_effort": "low"},
    )

    raw = response.choices[0].message.content
    if not raw:
        raise RuntimeError("Model returned an empty response")

    clean = _strip_json_fences(raw)
    return schema.model_validate_json(clean)
