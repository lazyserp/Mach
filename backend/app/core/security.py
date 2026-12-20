import hashlib
import secrets
import jwt
from datetime import datetime, timedelta, timezone
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from app.core.config import settings

ph = PasswordHasher()
ALGORITHM = "HS256"
_DEV_PLACEHOLDER_SECRET = "dev-insecure-secret-change-me"


def validate_jwt_secret() -> str:
    secret = (settings.jwt_secret or "").strip()
    is_prod = settings.cookie_secure or bool(settings.cloudflare_d1_database_id)
    if not secret:
        raise RuntimeError("JWT_SECRET must be set and non-empty.")
    if is_prod and (secret == _DEV_PLACEHOLDER_SECRET or len(secret) < 32):
        raise RuntimeError(
            "JWT_SECRET must be at least 32 characters and not the dev placeholder in production."
        )
    return secret


def hash_password(password: str) -> str:
    return ph.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        ph.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False

    return True


def create_access_token(user_id: str, role: str, expires_hours: int = 24 * 7) -> str:
    secret = validate_jwt_secret()
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=expires_hours),
    }
    return jwt.encode(payload, secret, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict | None:
    try:
        secret = validate_jwt_secret()
        return jwt.decode(token, secret, algorithms=[ALGORITHM])
    except (jwt.InvalidTokenError, RuntimeError):
        return None


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256((raw_token or "").strip().encode("utf-8")).hexdigest()


def generate_reset_token() -> tuple[str, str]:
    raw_token = secrets.token_urlsafe(32)
    return raw_token, hash_reset_token(raw_token)