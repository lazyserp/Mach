import json
import os
from typing import TypeVar

from dotenv import load_dotenv
from openai import OpenAI
from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.removeprefix("```json").removeprefix("```")
        cleaned = cleaned.removesuffix("```")
    return cleaned.strip()


def generate_json(prompt: str, schema: type[T]) -> T:
    load_dotenv()
    base_url = os.getenv("LLM_BASE_URL")
    api_key = os.getenv("LLM_API_KEY")
    model_name = os.getenv("MODEL_NAME")

    if not base_url or not api_key or not model_name:
        raise ValueError("Set LLM_BASE_URL, LLM_API_KEY, and MODEL_NAME in .env")

    client = OpenAI(base_url=base_url, api_key=api_key)

    response = client.chat.completions.create(
        model=model_name,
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
    