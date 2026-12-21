from array import array
import asyncio
import json
import logging
import math
import time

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
# Track live background scoring state and waiters so clients can await completion in 1 request
_scoring_states: dict[str, str] = {}
_scoring_events: dict[str, asyncio.Event] = {}
# Prevent concurrent WebSocket sessions on the same interview_id
_active_interview_sessions: set[str] = set()
MAX_WS_TEXT_CHARS = 200_000
SILENCE_FOLLOWUP_SEC = 7.0
SILENCE_END_SEC = 45.0
PCM_SPEECH_RMS_THRESHOLD = 250.0
PCM_OUTPUT_BYTES_PER_SEC = 48_000.0  # 24kHz * 16-bit mono

PROCTOR_EVENT_COOLDOWN_SEC = 25.0
PROCTOR_GLOBAL_COOLDOWN_SEC = 12.0
# (min_occurrences_before_speaking, concise human description for Mach)
PROCTOR_VOICE_RULES: dict[str, tuple[int, str]] = {
    "multiple_faces": (
        1,
        "Another person appeared in the candidate's camera frame. Ask them to ensure they are alone in the room.",
    ),
    "tab_hidden": (
        1,
        "The candidate switched away from the interview tab. Remind them to stay on the interview tab.",
    ),
    "fullscreen_exit": (
        1,
        "The candidate exited fullscreen mode. Ask them to return to fullscreen mode.",
    ),
    "camera_covered": (
        1,
        "The candidate's camera appears covered or dark. Ask them to uncover or adjust their camera so they are clearly visible.",
    ),
    "face_absent": (
        1,
        "The candidate's face left the camera frame. Ask them to stay centered in view of the camera.",
    ),
    "clipboard_activity": (
        1,
        "Copy or paste activity was detected. Remind them that copying and pasting isn't permitted during the interview.",
    ),
    "devtools_or_resize": (
        1,
        "Developer tools or an unexpected window resize was detected. Remind them to keep the interview window clean and maximized.",
    ),
    "gaze_away": (
        2,
        "The candidate has repeatedly looked away from the screen for extended periods. Gently ask them to keep their focus on the screen.",
    ),
    "window_blur": (
        2,
        "The candidate has repeatedly clicked away from the interview window. Remind them to stay focused on the interview window.",
    ),
}


def _pcm16_rms(pcm_bytes: bytes) -> float:
    """Fast RMS amplitude on 16-bit little-endian mono PCM (subsampled by 4x for low CPU)."""
    if len(pcm_bytes) < 2:
        return 0.0
    usable = len(pcm_bytes) - (len(pcm_bytes) % 2)
    samples = array("h")
    samples.frombytes(pcm_bytes[:usable])
    if not samples:
        return 0.0
    step = 4 if len(samples) >= 32 else 1
    total_sq = 0
    count = 0
    for i in range(0, len(samples), step):
        val = samples[i]
        total_sq += val * val
        count += 1
    return math.sqrt(total_sq / count) if count else 0.0


def _append_transcript_chunk(buf: list[str], chunk: str) -> None:
    """Append streaming transcription text while deduplicating restarts and preserving spaces."""
    if not chunk:
        return
    current = "".join(buf)
    norm_chunk = chunk.strip()
    if not norm_chunk:
        return
    norm_cur = current.strip()
    # Skip exact duplicate restarts when Gemini Live re-emits the same utterance
    if norm_cur and (norm_cur == norm_chunk or norm_cur.endswith(norm_chunk)):
        return
    # If Gemini Live sends a full expanded replacement of what we already buffered, replace it
    if norm_cur and len(norm_chunk) > len(norm_cur) and norm_chunk.startswith(norm_cur):
        buf.clear()
        buf.append(chunk)
        return
    # Ensure a space after sentence-ending punctuation when next chunk doesn't start with whitespace
    if current and current[-1] in ".!?" and chunk[0].isalnum():
        buf.append(" ")
    buf.append(chunk)


def get_scoring_status(interview_id: str) -> str | None:
    return _scoring_states.get(interview_id)


async def wait_for_scoring(interview_id: str, timeout: float = 25.0) -> str | None:
    """Await an in-flight background scoring task up to `timeout` seconds (zero polling)."""
    event = _scoring_events.get(interview_id)
    if event is None or event.is_set():
        return _scoring_states.get(interview_id)
    try:
        await asyncio.wait_for(event.wait(), timeout=timeout)
    except asyncio.TimeoutError:
        pass
    return _scoring_states.get(interview_id)


async def _cleanup_scoring_state(interview_id: str, delay_sec: float = 300.0) -> None:
    await asyncio.sleep(delay_sec)
    if _scoring_states.get(interview_id) != "scoring":
        _scoring_states.pop(interview_id, None)
        _scoring_events.pop(interview_id, None)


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
    """Score the completed interview asynchronously in the background and persist to DB."""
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
        _scoring_states[interview_id] = "ready"
        logger.info("Background scoring completed for %s", interview_id)
    except asyncio.TimeoutError:
        _scoring_states[interview_id] = "failed"
        logger.warning("Background scoring timed out after 90s for %s", interview_id)
    except Exception as exc:
        _scoring_states[interview_id] = "failed"
        logger.warning("Background scoring failed for %s: %s", interview_id, exc)
    finally:
        event = _scoring_events.get(interview_id)
        if event is not None:
            event.set()
        cleanup_task = asyncio.create_task(_cleanup_scoring_state(interview_id))
        _background_scoring_tasks.add(cleanup_task)
        cleanup_task.add_done_callback(_background_scoring_tasks.discard)


def build_live_tools() -> list[types.Tool]:
    """Send Gemini a typed menu of synchronous BLOCKING tools (prevents mid-sentence cutoffs on gemini-4-live)."""
    return [
        types.Tool(
            function_declarations=[
                types.FunctionDeclaration(
                    name="advance_question",
                    behavior=types.Behavior.BLOCKING,
                    description=(
                        "Call ONLY after the candidate has answered the current topic AND you have "
                        "probed with at least 1-2 relevant follow-up questions (unless this is the brief "
                        "intro or the candidate explicitly said they don't know). Never call mid-sentence "
                        "or in the same turn as a follow-up question."
                    ),
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "answer_summary": types.Schema(
                                type=types.Type.STRING,
                                description="1-2 sentence summary of how the candidate performed on this topic.",
                            ),
                            "candidate_declined": types.Schema(
                                type=types.Type.BOOLEAN,
                                description="Set to true ONLY if the candidate explicitly said they don't know or asked to skip.",
                            ),
                        },
                        required=["answer_summary"],
                    ),
                ),
                types.FunctionDeclaration(
                    name="end_interview",
                    behavior=types.Behavior.BLOCKING,
                    description=(
                        "Call ONLY after advance_question returns has_next=false, time is up, "
                        "or the candidate explicitly asks to end/stop the interview (in which case "
                        "set candidate_requested_end=true). After calling this tool, deliver your "
                        "1-2 sentence closing goodbye."
                    ),
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "closing_note": types.Schema(
                                type=types.Type.STRING,
                                description="Brief overall recruiter impression of the interview.",
                            ),
                            "candidate_requested_end": types.Schema(
                                type=types.Type.BOOLEAN,
                                description="Set to true ONLY if the candidate explicitly asked to stop or end the interview.",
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

    silence_ms = 1200 if interview.interview_type == "ssb" else 1800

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
                silence_duration_ms=silence_ms,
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
        mode=str(record.get("mode") or "practice"),
        candidate_name=str(record.get("candidate_name") or ""),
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
    silence_state: dict[str, float | int | bool | None] = {
        "mach_speaking": True,
        "waiting_since": None,
        "continuous_silence_since": None,
        "nudge_sent": False,
        "voiced_frames": 0,
        "mach_turn_audio_bytes": 0,
        "mach_turn_started_at": None,
        "ending_for_silence": False,
        "candidate_speaking_since": None,
        "ssb_cutoff_count": 0,
        "ssb_last_cutoff_at": 0.0,
    }

    def _reset_candidate_silence() -> None:
        silence_state["waiting_since"] = None
        silence_state["continuous_silence_since"] = None
        silence_state["nudge_sent"] = False
        silence_state["voiced_frames"] = 0

    proctor_event_counts: dict[str, int] = {}
    proctor_spoken_counts: dict[str, int] = {}
    proctor_last_spoken_by_event: dict[str, float] = {}
    proctor_last_spoken_global: float = 0.0

    async def maybe_speak_proctor_alert(event_type: str) -> None:
        """Verbally call out live proctoring issues with cooldowns (recruiter & practice)."""
        nonlocal proctor_last_spoken_global
        if interview.is_finished or stop_event.is_set():
            return
        safe_type = str(event_type or "").strip().lower()
        rule = PROCTOR_VOICE_RULES.get(safe_type)
        if not rule:
            return

        min_count, guidance = rule
        count = proctor_event_counts.get(safe_type, 0) + 1
        proctor_event_counts[safe_type] = count
        if count < min_count:
            return

        now = time.monotonic()
        if (now - proctor_last_spoken_global) < PROCTOR_GLOBAL_COOLDOWN_SEC:
            return
        last_for_event = proctor_last_spoken_by_event.get(safe_type, 0.0)
        if (now - last_for_event) < PROCTOR_EVENT_COOLDOWN_SEC:
            return

        session = active_model_session
        if session is None:
            return

        spoken_times = proctor_spoken_counts.get(safe_type, 0) + 1
        proctor_spoken_counts[safe_type] = spoken_times
        proctor_last_spoken_by_event[safe_type] = now
        proctor_last_spoken_global = now

        audience = "the hiring team" if interview.mode == "recruiter" else "your session report"
        tone = (
            "Give a calm, polite 1-sentence reminder, then smoothly continue the current question."
            if spoken_times == 1
            else (
                f"This is repeat warning #{spoken_times} for this issue. Give a firmer, direct "
                f"1-sentence warning noting that integrity events are noted for {audience}, "
                "then continue the current question."
            )
        )
        # Speak immediately if Mach is idle; otherwise queue into next turn so Mach doesn't cut itself off
        should_interrupt = not bool(silence_state["mach_speaking"])
        try:
            await session.send_client_content(
                turns=types.Content(
                    role="user",
                    parts=[
                        types.Part(
                            text=f"[System proctor alert ({safe_type}): {guidance} {tone}]"
                        )
                    ],
                ),
                turn_complete=should_interrupt,
            )
            if should_interrupt:
                silence_state["mach_speaking"] = True
                silence_state["waiting_since"] = None
        except Exception as exc:
            logger.warning("Failed to send live proctor voice alert (%s): %s", safe_type, exc)

    async def handle_tool_calls(model_session, tool_call) -> None:
        responses: list[types.FunctionResponse] = []
        for fc in tool_call.function_calls:
            args = fc.args or {}
            if fc.name == "advance_question":
                result = interview.advance_question(
                    args.get("answer_summary", ""),
                    candidate_declined=bool(args.get("candidate_declined", False)),
                )
                if result.get("advanced", True):
                    await _safe_send_json(
                        websocket,
                        {"type": "progress", "progress": interview.get_progress()},
                    )
            elif fc.name == "end_interview":
                result = interview.end_interview(
                    args.get("closing_note", ""),
                    force=False,
                    candidate_requested=bool(args.get("candidate_requested_end", False)),
                )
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
                    pcm_data = msg["bytes"]
                    # Reset silence tracking immediately when candidate speaks after Mach finishes playing
                    wait_since = silence_state["waiting_since"]
                    if (
                        not silence_state["mach_speaking"]
                        and isinstance(wait_since, float)
                        and time.monotonic() >= wait_since
                    ):
                        if _pcm16_rms(pcm_data) >= PCM_SPEECH_RMS_THRESHOLD:
                            silence_state["voiced_frames"] = int(silence_state["voiced_frames"] or 0) + 1
                            if int(silence_state["voiced_frames"] or 0) >= 2:
                                _reset_candidate_silence()
                        else:
                            silence_state["voiced_frames"] = 0

                    session = active_model_session
                    if session is not None:
                        try:
                            await session.send_realtime_input(
                                audio=types.Blob(
                                    data=pcm_data,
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
                        interview.end_interview("Candidate ended the call", force=True)
                        stop_event.set()
                        return
                    if event.get("type") == "integrity_event":
                        ev_name = event.get("event", "unknown")
                        interview.record_integrity_event(
                            ev_name,
                            event.get("detail", ""),
                            severity=str(event.get("severity") or "medium"),
                            category=str(event.get("category") or "environment"),
                            elapsed_sec=(
                                int(event["elapsed_sec"])
                                if isinstance(event.get("elapsed_sec"), (int, float))
                                else None
                            ),
                        )
                        await maybe_speak_proctor_alert(ev_name)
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
            interview.end_interview("Interview time limit reached.", force=True)
            stop_event.set()

    async def silence_watcher() -> None:
        """Follow up after ~7s of candidate silence; end interview after 30s of continuous silence."""
        while not stop_event.is_set() and not interview.is_finished:
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=0.5)
                return
            except asyncio.TimeoutError:
                pass

            if stop_event.is_set() or interview.is_finished:
                return

            now = time.monotonic()
            cont_since = silence_state["continuous_silence_since"]
            wait_since = silence_state["waiting_since"]
            session = active_model_session
            if session is None:
                continue

            # 1. 30s of continuous silence from the candidate (only after 7s check-in was sent) -> end interview
            if (
                silence_state["nudge_sent"]
                and isinstance(cont_since, float)
                and (now - cont_since) >= SILENCE_END_SEC
            ):
                logger.info(
                    "Continuous candidate silence reached %.1fs for %s; ending interview.",
                    now - cont_since,
                    interview_id,
                )
                silence_state["ending_for_silence"] = True
                interview.end_interview(
                    "Interview ended automatically due to 30 seconds of continuous candidate silence.",
                    force=True,
                )
                try:
                    await session.send_client_content(
                        turns=types.Content(
                            role="user",
                            parts=[
                                types.Part(
                                    text=(
                                        "[System notice: The candidate has been completely silent "
                                        "for 30 seconds. Politely wrap up in 1 short sentence and "
                                        "say goodbye—do not ask any further questions.]"
                                    )
                                )
                            ],
                        ),
                        turn_complete=True,
                    )
                except Exception as exc:
                    logger.warning("Failed to send silence-end wrap-up: %s", exc)
                    stop_event.set()
                    return

                # Ensure session ends promptly even if goodbye audio doesn't arrive
                try:
                    await asyncio.wait_for(stop_event.wait(), timeout=6.5)
                except asyncio.TimeoutError:
                    stop_event.set()
                return

            # 2. ~7s of complete silence -> Mach checks in with a natural follow-up
            if (
                not silence_state["mach_speaking"]
                and not silence_state["nudge_sent"]
                and isinstance(wait_since, float)
                and (now - wait_since) >= SILENCE_FOLLOWUP_SEC
            ):
                silence_state["nudge_sent"] = True
                silence_state["mach_speaking"] = True
                silence_state["waiting_since"] = None
                try:
                    await session.send_client_content(
                        turns=types.Content(
                            role="user",
                            parts=[
                                types.Part(
                                    text=(
                                        "[System notice: The candidate has been completely silent "
                                        "for about 7 seconds. Ask a brief, natural 1-sentence "
                                        "follow-up or gently rephrase/prompt them to help them get "
                                        "started—stay on the current topic and do not advance yet.]"
                                    )
                                )
                            ],
                        ),
                        turn_complete=True,
                    )
                except Exception as exc:
                    logger.warning("Failed to send 7s silence follow-up: %s", exc)
                    silence_state["mach_speaking"] = False
                    silence_state["waiting_since"] = now

            # 3. SSB mode only: controlled mid-answer IO cut-off if candidate rambles > 22s
            # (Never cut off during initial CIQ rapid-fire recall turn.)
            if interview.interview_type == "ssb" and not silence_state["mach_speaking"]:
                cand_since = silence_state["candidate_speaking_since"]
                max_cutoffs = 2 if duration_minutes <= 10 else 4
                cutoff_count = int(silence_state["ssb_cutoff_count"] or 0)
                last_cutoff = float(silence_state["ssb_last_cutoff_at"] or 0.0)
                current_q = interview.current_question()
                in_initial_ciq = (
                    current_q is not None
                    and "rapid fire" in current_q.section.lower()
                    and interview._candidate_turns_on_current_q == 0
                )
                if (
                    isinstance(cand_since, float)
                    and not in_initial_ciq
                    and cutoff_count < max_cutoffs
                    and (now - cand_since) >= 22.0
                    and (now - last_cutoff) >= 60.0
                ):
                    silence_state["ssb_cutoff_count"] = cutoff_count + 1
                    silence_state["ssb_last_cutoff_at"] = now
                    silence_state["candidate_speaking_since"] = None
                    silence_state["mach_speaking"] = True
                    silence_state["waiting_since"] = None
                    try:
                        await session.send_client_content(
                            turns=types.Content(
                                role="user",
                                parts=[
                                    types.Part(
                                        text=(
                                            "[System IO pacing cue: The candidate has been speaking "
                                            "at length. Politely but firmly cut in mid-answer with "
                                            "1 crisp sentence to challenge a specific claim or push "
                                            "them to answer directly—do not advance to a new phase.]"
                                        )
                                    )
                                ],
                            ),
                            turn_complete=True,
                        )
                    except Exception as exc:
                        logger.warning("Failed to send SSB mid-answer cut-off: %s", exc)
                        silence_state["mach_speaking"] = False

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
                        silence_state["mach_speaking"] = False
                        silence_state["mach_turn_audio_bytes"] = 0
                        silence_state["mach_turn_started_at"] = None
                        _reset_candidate_silence()
                        await _safe_send_json(websocket, {"type": "interrupted"})

                    if sc.input_transcription and sc.input_transcription.text:
                        _reset_candidate_silence()
                        if silence_state["candidate_speaking_since"] is None:
                            silence_state["candidate_speaking_since"] = time.monotonic()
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
                        silence_state["mach_speaking"] = True
                        silence_state["waiting_since"] = None
                        silence_state["candidate_speaking_since"] = None
                        await flush_turn("candidate", candidate_buf)
                        _append_transcript_chunk(mach_buf, sc.output_transcription.text)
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
                                silence_state["mach_speaking"] = True
                                silence_state["waiting_since"] = None
                                if silence_state["mach_turn_started_at"] is None:
                                    silence_state["mach_turn_started_at"] = time.monotonic()
                                silence_state["mach_turn_audio_bytes"] = (
                                    int(silence_state["mach_turn_audio_bytes"] or 0)
                                    + len(part.inline_data.data)
                                )
                                if ending_after_turn or silence_state["ending_for_silence"]:
                                    closing_audio_seen = True
                                await _safe_send_bytes(websocket, part.inline_data.data)

                    if sc.turn_complete:
                        silence_state["candidate_speaking_since"] = None
                        await flush_turn("candidate", candidate_buf)
                        await flush_turn("mach", mach_buf)
                        if ending_after_turn or silence_state["ending_for_silence"]:
                            # Give the browser audio buffer time to finish playing Mach's goodbye
                            await asyncio.sleep(3.0 if closing_audio_seen else 0.8)
                            stop_event.set()
                            return

                        # Estimate exact moment browser finishes playing Mach's audio turn
                        now_mono = time.monotonic()
                        rem_playback = 0.0
                        turn_started = silence_state["mach_turn_started_at"]
                        turn_bytes = int(silence_state["mach_turn_audio_bytes"] or 0)
                        if isinstance(turn_started, float) and turn_bytes > 0:
                            audio_dur = turn_bytes / PCM_OUTPUT_BYTES_PER_SEC
                            elapsed_play = now_mono - turn_started
                            rem_playback = max(0.0, audio_dur - elapsed_play) + 0.4
                        silence_state["mach_turn_audio_bytes"] = 0
                        silence_state["mach_turn_started_at"] = None
                        silence_state["mach_speaking"] = False
                        ready_at = now_mono + rem_playback
                        silence_state["waiting_since"] = ready_at
                        if silence_state["continuous_silence_since"] is None:
                            silence_state["continuous_silence_since"] = ready_at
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
    silence_task = asyncio.create_task(silence_watcher())

    try:
        max_resumes = 6
        resume_count = 0
        live_models: list[str] = [settings.gemini_live_model]
        if (
            settings.gemini_live_fallback_model
            and settings.gemini_live_fallback_model not in live_models
        ):
            live_models.append(settings.gemini_live_fallback_model)
        live_model_idx = 0

        while not stop_event.is_set():
            active_live_model = live_models[live_model_idx]
            config = build_live_config(
                interview,
                resumption_handle=resumption_handle,
                voice_name=voice_name,
                language_code=language_code,
            )
            reconnect_event = asyncio.Event()

            try:
                async with client.aio.live.connect(
                    model=active_live_model,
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
                                parts=[
                                    types.Part(
                                        text="Hi Mach, I am ready to begin the interview."
                                    )
                                ],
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
            except Exception as connect_exc:
                if not session_ready_sent and live_model_idx + 1 < len(live_models):
                    next_model = live_models[live_model_idx + 1]
                    logger.warning(
                        "Live connect failed on %s (%s); falling back to %s",
                        active_live_model,
                        connect_exc,
                        next_model,
                    )
                    live_model_idx += 1
                    resumption_handle = None
                    continue
                raise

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
        for t in (browser_task, timer_task, silence_task):
            if not t.done():
                t.cancel()
        await asyncio.gather(browser_task, timer_task, silence_task, return_exceptions=True)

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

        # Fire-and-forget scoring in the background (updates scorecard_json in DB when ready)
        if interview.transcript:
            _scoring_states[interview_id] = "scoring"
            _scoring_events[interview_id] = asyncio.Event()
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
