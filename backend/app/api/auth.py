
import asyncio
from collections import defaultdict
from datetime import datetime, timedelta, timezone
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.security import (
    create_access_token,
    decode_access_token,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.db import database as db
from app.services.email import send_password_reset_email

auth_router = APIRouter(prefix="/api/auth", tags=["auth"])

_auth_rate_buckets: dict[str, list[float]] = defaultdict(list)


def _client_ip(request: Request) -> str:
    return (
        request.headers.get("cf-connecting-ip")
        or (request.client.host if request.client else "")
        or "unknown"
    )


def _enforce_auth_rate_limit(key: str, limit: int = 5, window_sec: int = 60) -> None:
    now = time.monotonic()
    cutoff = now - window_sec
    bucket = [t for t in _auth_rate_buckets[key] if t > cutoff]
    if len(bucket) >= limit:
        _auth_rate_buckets[key] = bucket
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a minute and try again.",
        )
    bucket.append(now)
    _auth_rate_buckets[key] = bucket


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8)
    full_name: str = Field(min_length=1)

class LoginRequest(BaseModel):
    email: str
    password: str

class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)

class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)

COOKIE_NAME = "mach_access_token"
def _set_auth_cookie(response: Response, user_id: str , role: str) -> None:
    token  = create_access_token(user_id, role)
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=60 * 60 * 24 * 7,
        path="/",
    )


def get_current_user(request: Request) -> dict:
    token  = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    decodedToken = decode_access_token(token)

    if not decodedToken:
        raise HTTPException(status_code=401, detail="Not Authenticated")
    
    user = db.get_user_by_id(decodedToken["sub"])
    if not user:
        raise HTTPException(status_code=401)
    
    return user


@auth_router.post("/register", status_code=201)
def register(payload: RegisterRequest, response: Response):
    if db.get_user_by_email(payload.email):
        raise HTTPException(status_code=409, detail="Email already registered")
    
    password_hash = hash_password(payload.password)
    user = db.create_user(payload.email,password_hash,payload.full_name,"candidate","")

    _set_auth_cookie(response, user["id"], user["role"])

    return {"user": user}
    

@auth_router.post("/login", status_code=200)
def login(payload: LoginRequest, response: Response):
    user = db.get_user_by_email(payload.email)
    if not user or not verify_password(payload.password, user["password_hash"]):
         raise HTTPException(status_code=401, detail="Invalid email or password")

    _set_auth_cookie(response, user["id"], user["role"])

    user.pop("password_hash", None)
    return {"user": user}

@auth_router.post("/logout",status_code=200)
def logout(response: Response):
    response.delete_cookie(
        key=COOKIE_NAME,
        path="/",
        samesite="lax",
        secure=settings.cookie_secure,
    )
    return {"status": "logged_out"}


@auth_router.get("/me",status_code=200)
def me(user: dict = Depends(get_current_user)):
    return {"user": user}


@auth_router.post("/forgot-password", status_code=200)
async def forgot_password(payload: ForgotPasswordRequest, request: Request):
    ip = _client_ip(request)
    _enforce_auth_rate_limit(f"forgot:{ip}", limit=5, window_sec=60)

    generic_msg = "If an account exists for that email, a password reset link has been sent."
    user = db.get_user_by_email(payload.email)
    if not user:
        return {"message": generic_msg}

    raw_token, token_hash = generate_reset_token()
    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()
    db.invalidate_reset_tokens_for_user(user["id"])
    db.create_password_reset_token(user["id"], token_hash, expires_at)

    reset_url = f"{settings.app_base_url}/reset-password?token={raw_token}"
    await asyncio.to_thread(
        send_password_reset_email,
        user["email"],
        reset_url,
        user.get("full_name", ""),
    )
    return {"message": generic_msg}


@auth_router.post("/reset-password", status_code=200)
def reset_password(payload: ResetPasswordRequest, request: Request):
    ip = _client_ip(request)
    _enforce_auth_rate_limit(f"reset:{ip}", limit=10, window_sec=60)

    token_hash = hash_reset_token(payload.token)
    token_row = db.get_valid_reset_token(token_hash)
    if not token_row:
        raise HTTPException(
            status_code=400,
            detail="This password reset link is invalid or has expired.",
        )

    new_hash = hash_password(payload.new_password)
    updated = db.update_user_password(token_row["user_id"], new_hash)
    if not updated:
        raise HTTPException(status_code=400, detail="Account could not be updated.")

    db.invalidate_reset_tokens_for_user(token_row["user_id"])
    return {"status": "password_updated"}