from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import settings
from app.core.security import validate_jwt_secret
from app.db import database as db
from app.api.auth import auth_router

@asynccontextmanager
async def lifespan(_app: FastAPI):
    validate_jwt_secret()
    db.init_db()
    yield


app = FastAPI(title="Mach AI", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
app.include_router(auth_router)