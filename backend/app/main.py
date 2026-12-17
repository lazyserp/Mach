from app.live_bridge import run_websocket_interview
from fastapi import WebSocket
from uuid import uuid4
import asyncio

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import HTTPException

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

@app.get("/api/interviews/{interview_id}")
def get_interview(interview_id: str):
    record = db.get_interview(interview_id=interview_id)
    if not record :
        raise HTTPException(status_code=404,detail="Interview Not Found")
    
    response = {
                    "id": interview_id,
                    "mode": record["mode"],
                    "status": record["status"],
                    "candidate_name": record["candidate_name"],
                    "role_title": record["role_title"],
                    "created_at": record["created_at"],
                    "total_questions": len(record["plan"]["questions"])
                }
    if record["mode"] == "practice":
        response["transcript"] = record["transcript"]
        response["scorecard"] = record["scorecard"]

    return response


@app.get("/api/recruiter/interviews/{interview_id}")
def get_interview_for_recruiter(interview_id: str):
    record = db.get_interview(interview_id=interview_id)
    if not record :
        raise HTTPException(status_code=404,detail="Interview Not Found")
    
    return record


@app.websocket("/ws/interview/{interview_id}")
async def interview_websocket(websocket: WebSocket, interview_id: str) -> None:
    await run_websocket_interview(websocket,interview_id)