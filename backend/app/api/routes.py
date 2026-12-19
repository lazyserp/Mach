import asyncio

from fastapi import APIRouter, HTTPException, WebSocket,Depends, File, UploadFile

from app.core.config import settings
from app.db import database as db
from app.modes import list_modes
from app.schemas.interview import CreateInterviewRequest
from app.services.live_bridge import run_websocket_interview
from app.services.planner import generate_interview_plan
from app.api.auth import get_current_user
from app.services.resume_parser import extract_resume_text

router = APIRouter()


@router.get("/health")
def health():
    return {
        "status": "ok",
        "live_model": settings.gemini_live_model,
        "decision_model": settings.gemini_decision_model,
    }


@router.get("/api/modes")
def get_interview_modes():
    return {"modes": list_modes()}

@router.post("/api/resume/parse")
async def parse_resume_endpoint(file: UploadFile = File(...), user: dict= Depends(get_current_user)):
    content = await file.read()
    try:
        text = await asyncio.to_thread(extract_resume_text,file.filename or "",content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "filename": file.filename or "resume",
        "text": text,
        "char_count": len(text)
    }

@router.post("/api/interviews")
async def create_interview_endpoint(payload: CreateInterviewRequest,user:dict = Depends(get_current_user)):
    mode = "recruiter" if user["role"] == "recruiter" else "practice"
    candidate_name = payload.candidate_name.strip() or ( user["full_name"] if mode == "practice" else "")
    voice_name = payload.voice_name.strip() or settings.default_voice_name
    language_code = payload.language_code.strip() or settings.default_language_code
    additional_notes = payload.additional_notes.strip()

    plan = await asyncio.to_thread(
        generate_interview_plan,
        payload.job_description,
        payload.resume_text,
        payload.duration_minutes,
        payload.interview_type,
        payload.difficulty,
        additional_notes,
    )
    interview_id = db.create_interview(
        payload.job_description,
        payload.resume_text,
        plan,
        mode=mode,
        candidate_name=candidate_name,
        created_by_user_id=user["id"],
        duration_minutes=payload.duration_minutes,
        interview_type=payload.interview_type,
        difficulty=payload.difficulty,
        voice_name=voice_name,
        language_code=language_code,
        additional_notes=additional_notes,
    )

    response = {
        "interview_id": interview_id,
        "mode": mode,
        "role_title": plan.role_title,
        "total_questions": len(plan.questions),
        "duration_minutes": payload.duration_minutes,
        "interview_type": payload.interview_type,
        "difficulty": payload.difficulty,
        "voice_name": voice_name,
        "language_code": language_code,
        "invite_path": f"/interview/{interview_id}",
        "ws_path": f"/ws/interview/{interview_id}",
    }
    if mode == "recruiter":
        response["plan"] = plan.model_dump()

    return response


@router.get("/api/interviews")
def list_my_interviews(user: dict = Depends(get_current_user)):
    interviews = db.list_interviews_for_user(user['id'])
    return {"interviews": interviews}


@router.get("/api/interviews/{interview_id}")
def get_interview(interview_id: str):
    record = db.get_interview(interview_id=interview_id)
    if not record:
        raise HTTPException(status_code=404, detail="Interview Not Found")

    response = {
        "id": interview_id,
        "mode": record["mode"],
        "status": record["status"],
        "candidate_name": record["candidate_name"],
        "role_title": record["role_title"],
        "created_at": record["created_at"],
        "duration_minutes": record.get("duration_minutes", 10),
        "total_questions": len(record["plan"]["questions"]),
    }
    if record["mode"] == "practice":
        response["transcript"] = record["transcript"]
        response["scorecard"] = record["scorecard"]

    return response


@router.get("/api/recruiter/interviews/{interview_id}")
def get_interview_for_recruiter(interview_id: str, user: dict = Depends(get_current_user)):
    if user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Recruiter access required")

    record = db.get_interview(interview_id=interview_id)
    if not record:
        raise HTTPException(status_code=404, detail="Interview Not Found")

    if record["created_by_user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")

    return record


@router.websocket("/ws/interview/{interview_id}")
async def interview_websocket(websocket: WebSocket, interview_id: str) -> None:
    await run_websocket_interview(websocket, interview_id)


