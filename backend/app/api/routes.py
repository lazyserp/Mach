import asyncio
import time
from collections import defaultdict

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile, WebSocket

from app.core.config import settings
from app.core.security import decode_access_token
from app.db import database as db
from app.modes import list_modes
from app.schemas.interview import (
    ApplyToRoleRequest,
    CandidatePiqPayload,
    CreateInterviewRequest,
    CreateRoleRequest,
    DemoRequest,
    UpdateReviewStatusRequest,
)
from app.services.email import send_demo_request_email
from app.services.live_bridge import get_scoring_status, run_websocket_interview, wait_for_scoring
from app.services.llm import UpstreamModelBusyError
from app.services.planner import generate_interview_plan
from app.services.proctor import build_proctor_report
from app.services.storage import is_r2_configured, load_proctor_snapshot_image
from app.api.auth import COOKIE_NAME, get_current_user
from app.services.resume_parser import MAX_FILE_BYTES, extract_resume_text

router = APIRouter()

# Lightweight per-IP sliding-window rate limiter for public endpoints
_rate_buckets: dict[str, list[float]] = defaultdict(list)


def _client_ip(request: Request) -> str:
    return (
        request.headers.get("cf-connecting-ip")
        or (request.client.host if request.client else "")
        or "unknown"
    )


def _enforce_rate_limit(key: str, limit: int, window_sec: int = 60) -> None:
    now = time.monotonic()
    cutoff = now - window_sec
    bucket = [t for t in _rate_buckets[key] if t > cutoff]
    if len(bucket) >= limit:
        _rate_buckets[key] = bucket
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a moment and try again.",
        )
    bucket.append(now)
    _rate_buckets[key] = bucket


async def _read_bounded_upload(file: UploadFile) -> bytes:
    content = await file.read(MAX_FILE_BYTES + 1)
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="File is too large. Please upload a file under 5 MB.",
        )
    return content


@router.get("/health")
def health():
    return {
        "status": "ok",
        "database": "d1" if db._is_d1_configured() else "sqlite",
        "storage": "r2" if is_r2_configured() else "local",
        "email": "resend" if bool(settings.resend_api_key.strip()) else "disabled",
        "email_from": settings.email_from,
        "app_base_url": settings.app_base_url,
        "live_model": settings.gemini_live_model,
        "decision_model": settings.gemini_decision_model,
    }


@router.get("/api/modes")
def get_interview_modes():
    return {"modes": list_modes()}

@router.post("/api/resume/parse")
async def parse_resume_endpoint(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    content = await _read_bounded_upload(file)
    try:
        text = await asyncio.to_thread(extract_resume_text, file.filename or "", content)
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

    try:
        plan = await asyncio.to_thread(
            generate_interview_plan,
            payload.job_description,
            payload.resume_text,
            payload.duration_minutes,
            payload.interview_type,
            payload.difficulty,
            additional_notes,
        )
    except UpstreamModelBusyError as exc:
        raise HTTPException(
            status_code=503,
            detail="Mach AI is briefly busy due to high demand. Please try again in a few seconds.",
        ) from exc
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

@router.get("/api/candidate/insights")
def get_candidate_insights_endpoint(user: dict = Depends(get_current_user)):
    return db.get_candidate_insights(user["id"])


@router.get("/api/candidate/piq")
def get_candidate_piq_endpoint(user: dict = Depends(get_current_user)):
    return {"piq": db.get_user_piq(user["id"])}


@router.put("/api/candidate/piq")
def save_candidate_piq_endpoint(
    payload: CandidatePiqPayload,
    user: dict = Depends(get_current_user),
):
    saved = db.save_user_piq(user["id"], payload.model_dump())
    return {"piq": saved}


@router.get("/api/interviews/{interview_id}")
async def get_interview(interview_id: str, request: Request, wait: bool = False):
    record = db.get_interview(interview_id=interview_id)
    if not record:
        raise HTTPException(status_code=404, detail="Interview Not Found")

    if record["mode"] == "practice":
        token = request.cookies.get(COOKIE_NAME)
        decoded = decode_access_token(token) if token else None
        if not decoded:
            raise HTTPException(status_code=401, detail="Authentication required")
        if record.get("created_by_user_id") and decoded.get("sub") != record["created_by_user_id"]:
            raise HTTPException(status_code=403, detail="Access denied")

    # If the caller wants to wait for in-flight background scoring, await the asyncio.Event
    # in a single request instead of polling repeatedly from the browser.
    if (
        wait
        and record["mode"] == "practice"
        and not record.get("scorecard")
        and get_scoring_status(interview_id) == "scoring"
    ):
        await wait_for_scoring(interview_id, timeout=25.0)
        refreshed = db.get_interview(interview_id=interview_id)
        if refreshed:
            record = refreshed

    live_scoring_status = get_scoring_status(interview_id)
    if record.get("scorecard"):
        scoring_status = "ready"
    elif live_scoring_status in ("scoring", "failed"):
        scoring_status = live_scoring_status
    else:
        scoring_status = "none"

    response = {
        "id": interview_id,
        "mode": record["mode"],
        "interview_type": record.get("interview_type", "general"),
        "status": record["status"],
        "scoring_status": scoring_status,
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

    # Ensure recruiter always gets a 4-pillar Proctor Report even for older/partial sessions
    if not (isinstance(record.get("scorecard"), dict) and record["scorecard"].get("proctor_report")):
        record["proctor_report"] = build_proctor_report(
            integrity_events=record.get("integrity_events"),
            proctor_snapshots=record.get("proctor_snapshots"),
            transcript=record.get("transcript"),
        )
    else:
        record["proctor_report"] = record["scorecard"]["proctor_report"]

    return record


@router.get("/api/recruiter/interviews/{interview_id}/snapshots/{filename}")
async def get_proctor_snapshot_image(
    interview_id: str,
    filename: str,
    user: dict = Depends(get_current_user),
):
    if user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Recruiter access required")

    record = db.get_interview(interview_id=interview_id)
    if not record:
        raise HTTPException(status_code=404, detail="Interview Not Found")

    if record["created_by_user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")

    image_bytes = await asyncio.to_thread(load_proctor_snapshot_image, interview_id, filename)
    if image_bytes is None:
        raise HTTPException(status_code=404, detail="Snapshot not found")

    return Response(
        content=image_bytes,
        media_type="image/jpeg",
        headers={"Cache-Control": "private, max-age=3600"},
    )


@router.patch("/api/recruiter/interviews/{interview_id}/review-status")
def update_review_status_endpoint(
    interview_id: str,
    payload: UpdateReviewStatusRequest,
    user: dict = Depends(get_current_user),
):
    if user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Recruiter access required")

    updated = db.update_interview_review_status(
        interview_id=interview_id,
        user_id=user["id"],
        review_status=payload.review_status,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Interview not found")
    return {"id": interview_id, "review_status": payload.review_status}


# === ROLE-CENTRIC PIPELINE (Reusable /apply/:role_token links) ===
@router.post("/api/roles", status_code=201)
def create_role_endpoint(payload: CreateRoleRequest, user: dict = Depends(get_current_user)):
    if user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Recruiter access required")

    role = db.create_role(
        title=payload.title,
        job_description=payload.job_description,
        created_by_user_id=user["id"],
        duration_minutes=payload.duration_minutes,
        interview_type=payload.interview_type,
        difficulty=payload.difficulty,
        voice_name=payload.voice_name.strip() or settings.default_voice_name,
        language_code=payload.language_code.strip() or settings.default_language_code,
        additional_notes=payload.additional_notes,
    )
    return {
        "role": role,
        "apply_path": f"/apply/{role['token']}",
    }


@router.get("/api/roles")
def list_roles_endpoint(user: dict = Depends(get_current_user)):
    if user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Recruiter access required")

    return {"roles": db.list_roles_for_user(user["id"])}


@router.get("/api/roles/{role_id}")
def get_role_detail_endpoint(role_id: str, user: dict = Depends(get_current_user)):
    if user["role"] != "recruiter":
        raise HTTPException(status_code=403, detail="Recruiter access required")

    detail = db.get_role_with_applicants(role_id, user["id"])
    if not detail:
        raise HTTPException(status_code=404, detail="Role not found")
    return detail


@router.get("/api/apply/{role_token}")
def get_public_role_endpoint(role_token: str):
    role = db.get_role_by_token(role_token)
    if not role:
        raise HTTPException(status_code=404, detail="Role link not found")

    return {
        "token": role["token"],
        "title": role["title"],
        "company_name": role.get("company_name") or "",
        "job_description": role["job_description"],
        "duration_minutes": role["duration_minutes"],
        "interview_type": role["interview_type"],
        "difficulty": role["difficulty"],
        "language_code": role["language_code"],
    }


@router.post("/api/apply/{role_token}/parse-resume")
async def parse_public_role_resume(
    role_token: str,
    request: Request,
    file: UploadFile = File(...),
):
    _enforce_rate_limit(f"parse:{_client_ip(request)}", limit=10, window_sec=60)
    if not db.get_role_by_token(role_token):
        raise HTTPException(status_code=404, detail="Role link not found")

    content = await _read_bounded_upload(file)
    try:
        text = await asyncio.to_thread(extract_resume_text, file.filename or "", content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {"filename": file.filename or "resume", "text": text, "char_count": len(text)}


@router.post("/api/apply/{role_token}/start", status_code=201)
async def start_role_application_endpoint(
    role_token: str,
    payload: ApplyToRoleRequest,
    request: Request,
):
    _enforce_rate_limit(f"apply:{_client_ip(request)}", limit=5, window_sec=60)
    role = db.get_role_by_token(role_token)
    if not role:
        raise HTTPException(status_code=404, detail="Role link not found")

    if db.has_completed_interview_for_role_email(role["id"], payload.candidate_email):
        raise HTTPException(
            status_code=409,
            detail="An interview for this role has already been completed with this email address.",
        )

    try:
        plan = await asyncio.to_thread(
            generate_interview_plan,
            role["job_description"],
            payload.resume_text,
            role["duration_minutes"],
            role["interview_type"],
            role["difficulty"],
            role["additional_notes"],
        )
    except UpstreamModelBusyError as exc:
        raise HTTPException(
            status_code=503,
            detail="Mach AI is briefly busy due to high demand. Please click Enter Interview Room again in a few seconds.",
        ) from exc
    interview_id = db.create_interview(
        job_description=role["job_description"],
        resume_text=payload.resume_text,
        plan=plan,
        mode="recruiter",
        candidate_name=payload.candidate_name.strip(),
        created_by_user_id=role["created_by_user_id"],
        duration_minutes=role["duration_minutes"],
        interview_type=role["interview_type"],
        difficulty=role["difficulty"],
        voice_name=role["voice_name"],
        language_code=role["language_code"],
        additional_notes=role["additional_notes"],
        role_id=role["id"],
        candidate_email=payload.candidate_email,
    )

    return {
        "interview_id": interview_id,
        "role_title": role["title"],
        "duration_minutes": role["duration_minutes"],
        "total_questions": len(plan.questions),
    }


@router.post("/api/demo")
async def submit_demo_request(payload: DemoRequest, request: Request):
    _enforce_rate_limit(f"demo:{_client_ip(request)}", limit=5, window_sec=300)
    has_resend = bool((settings.resend_api_key or "").strip())
    sent = await asyncio.to_thread(
        send_demo_request_email,
        payload.name,
        payload.company,
        payload.work_email,
    )
    if has_resend and not sent:
        raise HTTPException(
            status_code=502,
            detail="Could not send your request right now. Please email aman@trymach.dev directly.",
        )
    return {"status": "ok", "email_sent": sent}


@router.websocket("/ws/interview/{interview_id}")
async def interview_websocket(websocket: WebSocket, interview_id: str) -> None:
    await run_websocket_interview(websocket, interview_id)


