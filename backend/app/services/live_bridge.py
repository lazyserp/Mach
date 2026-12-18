import asyncio
import json
import logging

from fastapi import WebSocket, WebSocketDisconnect
from google import genai
from google.genai import types

from app.core.config import settings
from app.db import database as db
from app.schemas.interview import InterviewPlan
from app.services.interviewer import InterviewSession
from app.services.scorer import score_interview

logger = logging.getLogger("mach.live_bridge")


def build_live_tools() -> list[types.Tool]:
    """Send Gemini a typed menu of the Python methods it is allowed to trigger."""
    return [
        types.Tool(
            function_declarations=[
                types.FunctionDeclaration(
                    name="advance_question",
                    description=(
                        "Call after the candidate answers the current topic (and any dynamic "
                        "follow-ups you asked) to save notes and get the next interview topic."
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
                        "Call ONLY after advance_question returns has_next=false and you "
                        "have thanked the candidate warmly."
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


def build_live_config(interview: InterviewSession) -> types.LiveConnectConfig:
    """Build the opening WebSocket handshake config for Gemini Live."""
    speech_kwargs: dict = {
        "voice_config": types.VoiceConfig(
            prebuilt_voice_config=types.PrebuiltVoiceConfig(
                voice_name=settings.default_voice_name
            )
        )
    }
    if "gemini-4-live" in settings.gemini_live_model and settings.default_language_code:
        speech_kwargs["language_code"] = settings.default_language_code

    return types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        speech_config=types.SpeechConfig(**speech_kwargs),
        system_instruction=types.Content(
            parts=[types.Part(text=interview.build_system_instructions())]
        ),
        tools=build_live_tools(),
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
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
    record = db.get_interview(interview_id)
    if not record:
        await websocket.close(code=4404, reason="No Interview Found")
        return

    if not settings.gemini_api_key:
        await websocket.close(code=1011, reason="Server missing GEMINI_API_KEY")
        return

    await websocket.accept()

    plan = InterviewPlan.model_validate(record["plan"])
    interview = InterviewSession(interview_id, plan)

    db.save_interview_results(
        interview_id=interview_id,
        status="in_progress",
        transcript=[],
        answer_notes=[],
        integrity_events=[],
    )

    mic_enabled = asyncio.Event()
    mic_enabled.set()
    stop_event = asyncio.Event()

    async def browser_to_model(model_session) -> None:
        try:
            while not stop_event.is_set():
                msg = await websocket.receive()
                if msg["type"] == "websocket.disconnect":
                    stop_event.set()
                    return

                if msg.get("bytes") and mic_enabled.is_set():
                    await model_session.send_realtime_input(
                        audio=types.Blob(data=msg["bytes"], mime_type="audio/pcm;rate=16000")
                    )
                elif msg.get("text"):
                    event = json.loads(msg["text"])
                    if event.get("type") == "end_call":
                        interview.end_interview("Candidate ended the call")
                        stop_event.set()
                        return
                    if event.get("type") == "integrity_event":
                        interview.record_integrity_event(
                            event.get("event", "unknown"),
                            event.get("detail", ""),
                        )
        except WebSocketDisconnect:
            stop_event.set()
        except Exception as exc:
            logger.exception("browser_to_model error: %s", exc)
            stop_event.set()

    async def handle_tool_calls(model_session, tool_call) -> None:
        mic_enabled.clear()
        try:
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
        finally:
            mic_enabled.set()

    async def model_to_browser(model_session) -> None:
        candidate_buf: list[str] = []
        mach_buf: list[str] = []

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
            while not stop_event.is_set():
                async for response in model_session.receive():
                    if response.tool_call:
                        await flush_turn("candidate", candidate_buf)
                        await flush_turn("mach", mach_buf)
                        await handle_tool_calls(model_session, response.tool_call)
                        if interview.is_finished:
                            await asyncio.sleep(2.0)
                            stop_event.set()
                            return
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
                        # Finalize the candidate's turn as soon as Mach starts replying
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
                                await _safe_send_bytes(websocket, part.inline_data.data)

                    if sc.turn_complete:
                        await flush_turn("candidate", candidate_buf)
                        await flush_turn("mach", mach_buf)
        except Exception as exc:
            logger.exception("model_to_browser error: %s", exc)
            stop_event.set()

    client = genai.Client(
        api_key=settings.gemini_api_key,
        http_options={"api_version": "v1beta"},
    )
    config = build_live_config(interview)

    try:
        async with client.aio.live.connect(
            model=settings.gemini_live_model,
            config=config,
        ) as model_session:
            await _safe_send_json(
                websocket,
                {
                    "type": "session_ready",
                    "interview_id": interview_id,
                    "role_title": plan.role_title,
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

            tasks = [
                asyncio.create_task(browser_to_model(model_session)),
                asyncio.create_task(model_to_browser(model_session)),
            ]
            try:
                await stop_event.wait()
            finally:
                stop_event.set()
                for task in tasks:
                    task.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)
    finally:
        scorecard = None
        if interview.transcript:
            try:
                scorecard = await asyncio.to_thread(
                    score_interview,
                    plan,
                    interview.transcript,
                    interview.answer_notes,
                    interview.integrity_events,
                )
            except Exception as exc:
                logger.warning("Auto-scoring failed for %s: %s", interview_id, exc)

        db.save_interview_results(
            interview_id=interview_id,
            status="completed",
            transcript=interview.transcript,
            answer_notes=interview.answer_notes,
            integrity_events=interview.integrity_events,
            scorecard=scorecard,
        )
        await _safe_send_json(
            websocket,
            {
                "type": "interview_ended",
                "interview_id": interview_id,
                "closing_note": interview.closing_note,
                "scorecard": scorecard if record["mode"] == "practice" else None,
            },
        )
        try:
            await websocket.close()
        except Exception:
            pass
