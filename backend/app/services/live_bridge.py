import asyncio
import json
import logging

from fastapi import WebSocket, WebSocketDisconnect
from google import genai
from google.genai import types

from app.api.auth import COOKIE_NAME
from app.core.config import settings
from app.core.security import decode_access_token
from app.db import database as db
from app.schemas.interview import InterviewPlan
from app.services.interviewer import InterviewSession
from app.services.scorer import score_interview

logger = logging.getLogger("mach.live_bridge")

# Keep strong references to background scoring tasks so asyncio never garbage-collects them early
_background_scoring_tasks: set[asyncio.Task] = set()
# Prevent concurrent WebSocket sessions on the same interview_id
_active_interview_sessions: set[str] = set()
MAX_WS_TEXT_CHARS = 200_000


def _is_allowed_ws_origin(websocket: WebSocket) -> bool:
    origin = (websocket.headers.get("origin") or "").strip().rstrip("/")
    if not origin:
        return True
    allowed = {o.rstrip("/") for o in settings.cors_origins}
    host = (websocket.headers.get("host") or "").strip()
    if host:
        allowed.add(f"https://{host}")
        allowed.add(f"http://{host}")
    return origin in allowed


async def _run_background_scoring(
    interview_id: str,
    plan: InterviewPlan,
    transcript: list[dict],
    answer_notes: list[dict],
    integrity_events: list[dict],
    interview_type: str,
    difficulty: str,
    additional_notes: str,
    resume_text: str,
    proctor_snapshots: list[dict] | None = None,
) -> None:
    """Score the completed interview asynchronously in the background and persist to SQLite."""
    try:
        scorecard = await asyncio.wait_for(
            asyncio.to_thread(
                score_interview,
                plan,
                transcript,
                answer_notes,
                integrity_events,
                interview_type,
                difficulty,
                additional_notes,
                resume_text,
                proctor_snapshots,
            ),
            timeout=90.0,
        )
        db.save_interview_results(
            interview_id=interview_id,
            status="completed",
            transcript=transcript,
            answer_notes=answer_notes,
            integrity_events=integrity_events,
            scorecard=scorecard,
            proctor_snapshots=proctor_snapshots,
        )
        logger.info("Background scoring completed for %s", interview_id)
    except asyncio.TimeoutError:
        logger.warning("Background scoring timed out after 90s for %s", interview_id)
    except Exception as exc:
        logger.warning("Background scoring failed for %s: %s", interview_id, exc)


def build_live_tools() -> list[types.Tool]:
    """Send Gemini a typed menu of fast in-memory synchronous tools (prevents double-question turns)."""
    return [
        types.Tool(
            function_declarations=[
                types.FunctionDeclaration(
                    name="advance_question",
                    description=(
                        "Call ONLY after the candidate has answered the current topic (and any "
                        "follow-ups you asked) and you are ready to move on. Returns the next "
                        "interview topic. Do not ask a follow-up question in the same turn."
                    ),
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "answer_summary": types.Schema(
                                type=types.Type.STRING,
                                description="1-2 sentence summary of how the candidate performed on this topic.",
                            ),
                        },
                        required=["answer_summary"],
                    ),
                ),
                types.FunctionDeclaration(
                    name="end_interview",
                    description=(
                        "Call ONLY after advance_question returns has_next=false (or time is up). "
                        "After calling this tool, deliver your warm 1-2 sentence closing goodbye."
                    ),
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "closing_note": types.Schema(
                                type=types.Type.STRING,
                                description="Brief overall recruiter impression of the interview.",
                            ),
                        },
                        required=["closing_note"],
                    ),
                ),
            ]
        )
    ]


def build_live_config(
    interview: InterviewSession,
    resumption_handle: str | None = None,
    voice_name: str | None = None,
    language_code: str | None = None,
) -> types.LiveConnectConfig:
    """Build the Gemini Live WebSocket handshake config with VAD, compression & resumption."""
    chosen_voice = (voice_name or settings.default_voice_name or "Kore").strip()
    chosen_lang = (language_code or settings.default_language_code or "en-IN").strip()
    speech_kwargs: dict = {
        "voice_config": types.VoiceConfig(
            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=chosen_voice)
        )
    }
    if "gemini-4-live" in settings.gemini_live_model and chosen_lang:
        speech_kwargs["language_code"] = chosen_lang

    return types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        speech_config=types.SpeechConfig(**speech_kwargs),
        system_instruction=types.Content(
            parts=[types.Part(text=interview.build_system_instructions())]
        ),
        tools=build_live_tools(),
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
        realtime_input_config=types.RealtimeInputConfig(
            automatic_activity_detection=types.AutomaticActivityDetection(
                disabled=False,
                start_of_speech_sensitivity=types.StartSensitivity.START_SENSITIVITY_LOW,
                end_of_speech_sensitivity=types.EndSensitivity.END_SENSITIVITY_LOW,
                prefix_padding_ms=250,
                silence_duration_ms=1400,
            )
        ),
        # Enables continuous >15 min audio sessions (required for 30-min interviews)
        context_window_compression=types.ContextWindowCompressionConfig(
            sliding_window=types.SlidingWindow()
        ),
        # Enables seamless transparent reconnection on GoAway (~10 min WS refresh)
        session_resumption=types.SessionResumptionConfig(handle=resumption_handle),
    )


async def _safe_send_json(websocket: WebSocket, payload: dict) -> None:
    try:
        await websocket.send_json(payload)
    except Exception:
        pass


async def _safe_send_bytes(websocket: WebSocket, data: bytes) -> None:
    try:
        await websocket.send_bytes(data)
    except Exception:
        pass


async def run_websocket_interview(websocket: WebSocket, interview_id: str) -> None:
    if not _is_allowed_ws_origin(websocket):
        await websocket.close(code=4403, reason="Origin not allowed")
        return

    record = db.get_interview(interview_id)
    if not record:
        await websocket.close(code=4404, reason="No Interview Found")
        return

    if record.get("status") == "completed":
        await websocket.close(code=4409, reason="Interview already completed")
        return

    if record.get("mode") == "practice":
        token = websocket.cookies.get(COOKIE_NAME)
        decoded = decode_access_token(token) if token else None
        if not decoded:
            await websocket.close(code=4401, reason="Authentication required")
            return
        if record.get("created_by_user_id") and decoded.get("sub") != record["created_by_user_id"]:
            await websocket.close(code=4403, reason="Access denied")
            return

    if interview_id in _active_interview_sessions:
        await websocket.close(code=4409, reason="Interview already in progress")
        return

    if not settings.gemini_api_key:
        await websocket.close(code=1011, reason="Server missing GEMINI_API_KEY")
        return

    _active_interview_sessions.add(interview_id)
    await websocket.accept()

    plan = InterviewPlan.model_validate(record["plan"])
    duration_minutes = int(record.get("duration_minutes") or 10)
    interview_type = str(record.get("interview_type") or "general")
    difficulty = str(record.get("difficulty") or "standard")
    voice_name = str(record.get("voice_name") or settings.default_voice_name)
    language_code = str(record.get("language_code") or settings.default_language_code)
    additional_notes = str(record.get("additional_notes") or "")

    interview = InterviewSession(
        interview_id,
        plan,
        duration_minutes=duration_minutes,
        interview_type=interview_type,
        difficulty=difficulty,
        additional_notes=additional_notes,
        language_code=language_code,
    )

    db.save_interview_results(
        interview_id=interview_id,
        status="in_progress",
        transcript=[],
        answer_notes=[],
        integrity_events=[],
    )

    stop_event = asyncio.Event()
    resumption_handle: str | None = None
    active_model_session = None
    session_ready_sent = False

    async def handle_tool_calls(model_session, tool_call) -> None:
        responses: list[types.FunctionResponse] = []
        for fc in tool_call.function_calls:
            args = fc.args or {}
            if fc.name == "advance_question":
                result = interview.advance_question(args.get("answer_summary", ""))
                await _safe_send_json(
                    websocket,
                    {"type": "progress", "progress": interview.get_progress()},
                )
            elif fc.name == "end_interview":
                result = interview.end_interview(args.get("closing_note", ""))
            else:
                result = {"error": f"Unknown tool: {fc.name}"}

            responses.append(
                types.FunctionResponse(
                    id=fc.id,
                    name=fc.name,
                    response={"result": result},
                )
            )

        await model_session.send_tool_response(function_responses=responses)

    async def browser_to_model() -> None:
        """Persistent browser reader across transparent upstream session resumptions."""
        try:
            while not stop_event.is_set():
                msg = await websocket.receive()
                if msg["type"] == "websocket.disconnect":
                    stop_event.set()
                    return

                if msg.get("bytes"):
                    session = active_model_session
                    if session is not None:
                        try:
                            await session.send_realtime_input(
                                audio=types.Blob(
                                    data=msg["bytes"],
                                    mime_type="audio/pcm;rate=16000",
                                )
                            )
                        except Exception:
                            # Upstream may be reconnecting via session resumption; drop frame safely
                            pass
                elif msg.get("text"):
                    raw_text = msg["text"]
                    if len(raw_text) > MAX_WS_TEXT_CHARS:
                        continue
                    try:
                        event = json.loads(raw_text)
                    except json.JSONDecodeError:
                        continue
                    if not isinstance(event, dict):
                        continue
                    if event.get("type") == "end_call":
                        interview.end_interview("Candidate ended the call")
                        stop_event.set()
                        return
                    if event.get("type") == "integrity_event":
                        interview.record_integrity_event(
                            event.get("event", "unknown"),
                            event.get("detail", ""),
                            severity=str(event.get("severity") or "medium"),
                            category=str(event.get("category") or "environment"),
                            elapsed_sec=(
                                int(event["elapsed_sec"])
                                if isinstance(event.get("elapsed_sec"), (int, float))
                                else None
                            ),
                        )
                    elif event.get("type") == "proctor_snapshot":
                        await asyncio.to_thread(
                            interview.record_proctor_snapshot,
                            str(event.get("image_data_url") or ""),
                            str(event.get("reason") or "periodic"),
                            (
                                int(event["elapsed_sec"])
                                if isinstance(event.get("elapsed_sec"), (int, float))
                                else None
                            ),
                            bool(event.get("flagged", False)),
                        )
        except WebSocketDisconnect:
            stop_event.set()
        except Exception as exc:
            logger.exception("browser_to_model error: %s", exc)
            stop_event.set()

    async def time_keeper() -> None:
        """Runs across the full interview lifetime (survives upstream resumptions)."""
        total_seconds = duration_minutes * 60
        warn_at = max(30, total_seconds - 60)

        try:
            await asyncio.wait_for(stop_event.wait(), timeout=warn_at)
            return
        except asyncio.TimeoutError:
            pass

        if not stop_event.is_set() and not interview.is_finished:
            session = active_model_session
            if session is not None:
                try:
                    await session.send_client_content(
                        turns=types.Content(
                            role="user",
                            parts=[
                                types.Part(
                                    text=(
                                        "[System time update: roughly 1 minute remaining in this "
                                        f"{duration_minutes}-minute interview. Finish the current "
                                        "topic naturally, call end_interview, and then thank the candidate warmly.]"
                                    )
                                )
                            ],
                        ),
                        turn_complete=False,
                    )
                except Exception as exc:
                    logger.warning("Failed to send 1-min wrap-up nudge: %s", exc)

        # Wait remaining time + 15s grace so Mach can complete its closing sentence
        remaining_with_grace = max(15, (total_seconds - warn_at) + 15)
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=remaining_with_grace)
            return
        except asyncio.TimeoutError:
            pass

        if not stop_event.is_set() and not interview.is_finished:
            interview.end_interview("Interview time limit reached.")
            stop_event.set()

    async def run_model_loop(model_session, reconnect_event: asyncio.Event) -> None:
        nonlocal resumption_handle
        candidate_buf: list[str] = []
        mach_buf: list[str] = []
        ending_after_turn = False
        closing_audio_seen = False
        closing_deadline_task: asyncio.Task | None = None

        async def _closing_safety_timeout(seconds: float) -> None:
            await asyncio.sleep(seconds)
            if not stop_event.is_set():
                logger.info("Closing safety timeout reached for %s; wrapping up.", interview_id)
                stop_event.set()

        async def flush_turn(speaker: str, buf: list[str]) -> None:
            if not buf:
                return
            full_text = "".join(buf).strip()
            buf.clear()
            if not full_text:
                return
            interview.record_turn(speaker, full_text)
            await _safe_send_json(
                websocket,
                {"type": "transcript", "speaker": speaker, "text": full_text},
            )

        try:
            while not stop_event.is_set() and not reconnect_event.is_set():
                async for response in model_session.receive():
                    if response.session_resumption_update:
                        update = response.session_resumption_update
                        if update.resumable and update.new_handle:
                            resumption_handle = update.new_handle

                    if response.go_away:
                        logger.info(
                            "Gemini Live GoAway received (time_left=%s); resuming seamlessly.",
                            response.go_away.time_left,
                        )
                        await flush_turn("candidate", candidate_buf)
                        await flush_turn("mach", mach_buf)
                        reconnect_event.set()
                        return

                    if response.tool_call:
                        await flush_turn("candidate", candidate_buf)
                        await flush_turn("mach", mach_buf)
                        await handle_tool_calls(model_session, response.tool_call)
                        if interview.is_finished and not ending_after_turn:
                            # Keep streaming Mach's closing goodbye smoothly until turn_complete
                            ending_after_turn = True
                            closing_audio_seen = False
                            closing_deadline_task = asyncio.create_task(
                                _closing_safety_timeout(12.0)
                            )
                        continue

                    sc = response.server_content
                    if not sc:
                        continue

                    if sc.interrupted:
                        await flush_turn("mach", mach_buf)
                        await _safe_send_json(websocket, {"type": "interrupted"})

                    if sc.input_transcription and sc.input_transcription.text:
                        candidate_buf.append(sc.input_transcription.text)
                        live_cand = "".join(candidate_buf).strip()
                        if live_cand:
                            await _safe_send_json(
                                websocket,
                                {
                                    "type": "transcript_delta",
                                    "speaker": "candidate",
                                    "text": live_cand,
                                },
                            )

                    if sc.output_transcription and sc.output_transcription.text:
                        await flush_turn("candidate", candidate_buf)
                        mach_buf.append(sc.output_transcription.text)
                        live_mach = "".join(mach_buf).strip()
                        if live_mach:
                            await _safe_send_json(
                                websocket,
                                {
                                    "type": "transcript_delta",
                                    "speaker": "mach",
                                    "text": live_mach,
                                },
                            )

                    if sc.model_turn:
                        for part in sc.model_turn.parts:
                            if part.inline_data and part.inline_data.data:
                                if ending_after_turn:
                                    closing_audio_seen = True
                                await _safe_send_bytes(websocket, part.inline_data.data)

                    if sc.turn_complete:
                        await flush_turn("candidate", candidate_buf)
                        await flush_turn("mach", mach_buf)
                        if ending_after_turn:
                            # Give the browser audio buffer a brief moment to finish playing Mach's goodbye
                            await asyncio.sleep(1.5 if closing_audio_seen else 0.6)
                            stop_event.set()
                            return
        except Exception as exc:
            await flush_turn("candidate", candidate_buf)
            await flush_turn("mach", mach_buf)
            if not stop_event.is_set() and resumption_handle:
                logger.warning("Upstream Live stream interrupted (%s); attempting resume.", exc)
                reconnect_event.set()
            else:
                logger.exception("model_to_browser error: %s", exc)
                stop_event.set()
        finally:
            if closing_deadline_task and not closing_deadline_task.done():
                closing_deadline_task.cancel()

    client = genai.Client(
        api_key=settings.gemini_api_key,
        http_options={"api_version": "v1beta"},
    )

    browser_task = asyncio.create_task(browser_to_model())
    timer_task = asyncio.create_task(time_keeper())

    try:
        max_resumes = 6
        resume_count = 0

        while not stop_event.is_set():
            config = build_live_config(
                interview,
                resumption_handle=resumption_handle,
                voice_name=voice_name,
                language_code=language_code,
            )
            reconnect_event = asyncio.Event()

            async with client.aio.live.connect(
                model=settings.gemini_live_model,
                config=config,
            ) as model_session:
                active_model_session = model_session

                if not session_ready_sent:
                    session_ready_sent = True
                    await _safe_send_json(
                        websocket,
                        {
                            "type": "session_ready",
                            "interview_id": interview_id,
                            "role_title": plan.role_title,
                            "duration_minutes": duration_minutes,
                            "progress": interview.get_progress(),
                        },
                    )
                    await model_session.send_client_content(
                        turns=types.Content(
                            role="user",
                            parts=[types.Part(text="Hi Mach, I am ready to begin the interview.")],
                        ),
                        turn_complete=True,
                    )

                model_task = asyncio.create_task(run_model_loop(model_session, reconnect_event))
                stop_waiter = asyncio.create_task(stop_event.wait())
                reconnect_waiter = asyncio.create_task(reconnect_event.wait())

                try:
                    await asyncio.wait(
                        [stop_waiter, reconnect_waiter],
                        return_when=asyncio.FIRST_COMPLETED,
                    )
                finally:
                    active_model_session = None
                    for t in (model_task, stop_waiter, reconnect_waiter):
                        if not t.done():
                            t.cancel()
                    await asyncio.gather(
                        model_task, stop_waiter, reconnect_waiter, return_exceptions=True
                    )

            if stop_event.is_set():
                break

            if reconnect_event.is_set() and resumption_handle and resume_count < max_resumes:
                resume_count += 1
                logger.info("Resuming Gemini Live session (%d/%d)...", resume_count, max_resumes)
                continue

            break
    finally:
        _active_interview_sessions.discard(interview_id)
        stop_event.set()
        for t in (browser_task, timer_task):
            if not t.done():
                t.cancel()
        await asyncio.gather(browser_task, timer_task, return_exceptions=True)

        # Save the completed transcript immediately so the candidate isn't kept waiting
        db.save_interview_results(
            interview_id=interview_id,
            status="completed",
            transcript=interview.transcript,
            answer_notes=interview.answer_notes,
            integrity_events=interview.integrity_events,
            scorecard=None,
            proctor_snapshots=interview.proctor_snapshots,
        )

        # Fire-and-forget scoring in the background (updates scorecard_json in SQLite when ready)
        if interview.transcript:
            scoring_task = asyncio.create_task(
                _run_background_scoring(
                    interview_id=interview_id,
                    plan=plan,
                    transcript=list(interview.transcript),
                    answer_notes=list(interview.answer_notes),
                    integrity_events=list(interview.integrity_events),
                    interview_type=interview_type,
                    difficulty=difficulty,
                    additional_notes=additional_notes,
                    resume_text=record.get("resume_text", ""),
                    proctor_snapshots=list(interview.proctor_snapshots),
                )
            )
            _background_scoring_tasks.add(scoring_task)
            scoring_task.add_done_callback(_background_scoring_tasks.discard)

        await _safe_send_json(
            websocket,
            {
                "type": "interview_ended",
                "interview_id": interview_id,
                "closing_note": interview.closing_note,
                "scorecard": None,
            },
        )
        try:
            await websocket.close()
        except Exception:
            pass
