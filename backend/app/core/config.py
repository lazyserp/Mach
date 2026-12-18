import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import find_dotenv, load_dotenv

load_dotenv(find_dotenv())

# app/core/config.py -> parent(core) -> parent(app) -> parent(backend)
BACKEND_DIR = Path(__file__).resolve().parent.parent.parent


@dataclass(frozen=True)
class Settings:
    # OpenAI-compatible LLM (used for planning  e.g. NVIDIA NIM / Groq / OpenRouter)
    llm_base_url: str = field(
        default_factory=lambda: os.getenv("LLM_BASE_URL", "https://integrate.api.nvidia.com/v1")
    )
    llm_api_key: str = field(default_factory=lambda: os.getenv("LLM_API_KEY", ""))
    llm_model: str = field(
        default_factory=lambda: os.getenv("MODEL_NAME", "moonshotai/kimi-k3.1-pro")
    )

    # Google Gemini API (used for Gemini 4 Live voice/video + Gemini Decision 2 scoring)
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", ""))
    gemini_live_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_LIVE_MODEL", "gemini-4-live").removeprefix(
            "models/"
        )
    )
    gemini_decision_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_DECISION_MODEL", "gemini-decision-2").removeprefix(
            "models/"
        )
    )
    gemini_evidence_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_EVIDENCE_MODEL", "gemini-4-hydrogen").removeprefix(
            "models/"
        )
    )
    use_mock_ai: bool = field(
        default_factory=lambda: os.getenv("USE_MOCK_AI", "false").lower() == "true"
    )

    # Default recruiter voice & accent
    default_voice_name: str = field(default_factory=lambda: os.getenv("MACH_VOICE_NAME", "Kore"))
    default_language_code: str = field(
        default_factory=lambda: os.getenv("MACH_LANGUAGE_CODE", "en-IN")
    )

    # Database, Auth, Storage & CORS
    database_path: Path = field(
        default_factory=lambda: Path(os.getenv("DATABASE_PATH", str(BACKEND_DIR / "mach.db")))
    )
    jwt_secret: str = field(
        default_factory=lambda: os.getenv("JWT_SECRET", "dev-insecure-secret-change-me")
    )
    storage_dir: Path = field(
        default_factory=lambda: Path(os.getenv("STORAGE_DIR", str(BACKEND_DIR / "storage")))
    )
    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: tuple(
            origin.strip()
            for origin in os.getenv(
                "CORS_ORIGINS", "http://localhost:4200,http://localhost:5173,http://127.0.0.1:5173"
            ).split(",")
            if origin.strip()
        )
    )


settings = Settings()
