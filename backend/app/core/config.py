import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import find_dotenv, load_dotenv

load_dotenv(find_dotenv())

# app/core/config.py -> parent(core) -> parent(app) -> parent(backend)
BACKEND_DIR = Path(__file__).resolve().parent.parent.parent


@dataclass(frozen=True)
class Settings:
    # Google Gemini API (All-Gemini stack: Helium planner, Gemini 4 Live voice, Decision 2 scoring)
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", ""))
    gemini_planner_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_PLANNER_MODEL", "gemini-4-helium").removeprefix(
            "models/"
        )
    )
    gemini_planner_fallback_model: str = field(
        default_factory=lambda: os.getenv(
            "GEMINI_PLANNER_FALLBACK_MODEL", "gemini-3.5-flash-lite"
        ).removeprefix("models/")
    )
    gemini_planner_secondary_fallback_model: str = field(
        default_factory=lambda: os.getenv(
            "GEMINI_PLANNER_SECONDARY_FALLBACK_MODEL", "gemini-4-hydrogen"
        ).removeprefix("models/")
    )
    gemini_live_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_LIVE_MODEL", "gemini-4-live").removeprefix(
            "models/"
        )
    )
    gemini_live_fallback_model: str = field(
        default_factory=lambda: os.getenv(
            "GEMINI_LIVE_FALLBACK_MODEL", "gemini-3.8-live"
        ).removeprefix("models/")
    )
    gemini_request_timeout_ms: int = field(
        default_factory=lambda: int(os.getenv("GEMINI_REQUEST_TIMEOUT_MS", "12000"))
    )
    gemini_decision_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_DECISION_MODEL", "gemini-decision-2").removeprefix(
            "models/"
        )
    )
    gemini_evidence_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_EVIDENCE_MODEL", "gemini-4-helium").removeprefix(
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
    cloudflare_account_id: str = field(default_factory=lambda: os.getenv("CLOUDFLARE_ACCOUNT_ID", ""))
    cloudflare_d1_database_id: str = field(
        default_factory=lambda: os.getenv("CLOUDFLARE_D1_DATABASE_ID", "")
    )
    cloudflare_api_token: str = field(default_factory=lambda: os.getenv("CLOUDFLARE_API_TOKEN", ""))
    cloudflare_r2_bucket: str = field(default_factory=lambda: os.getenv("CLOUDFLARE_R2_BUCKET", ""))
    cloudflare_r2_access_key_id: str = field(
        default_factory=lambda: os.getenv("CLOUDFLARE_R2_ACCESS_KEY_ID", "")
    )
    cloudflare_r2_secret_access_key: str = field(
        default_factory=lambda: os.getenv("CLOUDFLARE_R2_SECRET_ACCESS_KEY", "")
    )
    jwt_secret: str = field(
        default_factory=lambda: os.getenv("JWT_SECRET", "dev-insecure-secret-change-me")
    )
    cookie_secure: bool = field(
        default_factory=lambda: os.getenv("COOKIE_SECURE", "false").lower() == "true"
    )
    resend_api_key: str = field(default_factory=lambda: os.getenv("RESEND_API_KEY", ""))
    email_from: str = field(
        default_factory=lambda: os.getenv("EMAIL_FROM", "Mach <noreply@trymach.dev>")
    )
    demo_notify_email: str = field(
        default_factory=lambda: os.getenv("DEMO_NOTIFY_EMAIL", "aman@trymach.dev")
    )
    app_base_url: str = field(
        default_factory=lambda: os.getenv("APP_BASE_URL", "http://localhost:5173").rstrip("/")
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
