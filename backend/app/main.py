import asyncio

from typing import Literal
from pydantic import BaseModel, Field
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import db
from app.config import settings
from app.planner import generate_interview_plan
from app.schemas import CreateInterviewRequest

@asynccontextmanager 
async def lifespan(_app: FastAPI):
    db.init_db()
    yield

app = FastAPI(title="Mach AI",version="0.1.0",lifespan=lifespan)
app.add_middleware(CORSMiddleware,
                   allow_origins=list(settings.cors_origins),
                   allow_credentials=True,
                   allow_methods=["*"],
                   allow_headers=["*"])

@app.get("/health")
def health():
    return {"status": "ok", "live_model": settings.gemini_live_model, "decision_model": settings.gemini_decision_model}



@app.post("/api/interviews")
async def create_interview_endpoint(payload: CreateInterviewRequest):
    plan = await asyncio.to_thread(generate_interview_plan, payload.job_description, payload.resume_text)
    interview_id = db.create_interview(payload.job_description, payload.resume_text, plan, mode=payload.mode,candidate_name=payload.candidate_name)

    return {
            "interview_id": interview_id,
            "mode": payload.mode,
            "invite_path": f"/interview/{interview_id}",
            "ws_path": f"/ws/interview/{interview_id}",
            "plan": plan.model_dump(),
        }