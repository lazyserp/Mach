import jwt
from datetime import datetime , timedelta, timezone
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError 
from app.core.config import settings

ph = PasswordHasher()
ALGORITHM  = "HS256"

def hash_password(password: str) -> str:
    return ph.hash(password)

def verify_password(password: str , password_hash: str ) -> bool:
    try:
        ph.verify(password_hash,password)
    except VerifyMismatchError:
        return False

    return True

def create_access_token(user_id: str , role: str ,expires_hours: int = 24*7) -> str:
    payload = {"sub": user_id, "role": role, "exp": datetime.now(timezone.utc) + timedelta(hours=expires_hours)}
    return jwt.encode(payload,settings.jwt_secret,algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict | None:
    try:
        return jwt.decode(token , settings.jwt_secret, algorithms=[ALGORITHM])
    except jwt.InvalidTokenError:
        return None

    return None