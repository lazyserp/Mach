
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.security import (create_access_token,decode_access_token,hash_password,verify_password)
from app.db import database as db

auth_router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8)
    full_name: str = Field(min_length=1)

class LoginRequest(BaseModel):
    email: str
    password: str

COOKIE_NAME = "mach_access_token"
def _set_auth_cookie(response: Response, user_id: str , role: str) -> None:
    token  = create_access_token(user_id, role)
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="none" if settings.cookie_secure else "lax",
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
        samesite="none" if settings.cookie_secure else "lax",
        secure=settings.cookie_secure,
    )
    return {"status": "logged_out"}


@auth_router.get("/me",status_code=200)
def me(user: dict = Depends(get_current_user)):
    return {"user": user}