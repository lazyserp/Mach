from google.genai import types

from app.config import settings
from app.interviewer import InterviewSession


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
