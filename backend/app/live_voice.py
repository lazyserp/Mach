import asyncio
import os

import sounddevice as sd
from dotenv import find_dotenv, load_dotenv
from google import genai
from google.genai import types

from app.interviewer import InterviewSession
from app.planner import InterviewPlan, InterviewQuestion

OUTPUT_SAMPLE_RATE = 24000  # Gemini Live outputs 24kHz 16-bit mono PCM


async def main(interview: InterviewSession) -> None:
    load_dotenv(find_dotenv())
    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_LIVE_MODEL", "gemini-4-live").removeprefix("models/")

    if not api_key:
        raise ValueError("Set GEMINI_API_KEY in .env")

    
    speech_kwargs: dict = {
        "voice_config": types.VoiceConfig(
            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Kore")
        )
    }
    if "gemini-4-live" in model:
        speech_kwargs["language_code"] = "en-IN"

    client = genai.Client(api_key=api_key, http_options={"api_version": "v1beta"})
    config = types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        speech_config=types.SpeechConfig(**speech_kwargs),
        system_instruction=types.Content(
            parts=[types.Part(text=interview.build_system_instructions())]
        ),
    )

    audio_out_queue: asyncio.Queue[bytes | None] = asyncio.Queue()

    async def play_speaker_audio(speaker: sd.RawOutputStream) -> None:
        while True:
            chunk = await audio_out_queue.get()
            if chunk is None:  # Sentinel telling the player to stop cleanly
                break
            await asyncio.to_thread(speaker.write, chunk)

    print(f"Connecting to {model} (voice=Kore)...")
    with sd.RawOutputStream(samplerate=OUTPUT_SAMPLE_RATE, channels=1, dtype="int16") as speaker:
        player_task = asyncio.create_task(play_speaker_audio(speaker))
        try:
            async with client.aio.live.connect(model=model, config=config) as session:
                await session.send_client_content(
                    turns=types.Content(
                        role="user",
                        parts=[types.Part(text="Hi Mach, I am ready to begin the interview.")],
                    ),
                    turn_complete=True,
                )

                async for response in session.receive():
                    if response.server_content and response.server_content.model_turn:
                        for part in response.server_content.model_turn.parts:
                            if part.inline_data and part.inline_data.data:
                                await audio_out_queue.put(part.inline_data.data)
        finally:
            await audio_out_queue.put(None)
            await player_task


if __name__ == "__main__":
    sample_plan = InterviewPlan(
        role_title="Software Engineer Intern",
        candidate_summary="Strong Python and Angular intern.",
        rubric_criteria=["Python backend", "Angular frontend", "Communication"],
        questions=[
            InterviewQuestion(
                section="Technical",
                question="How does FastAPI handle async requests?",
                what_to_look_for="Understands event loop, async/await, and blocking I/O.",
                follow_up_hint="Ask what happens if you run a slow sync DB call inside an async route.",
            ),
        ],
    )
    asyncio.run(main(InterviewSession(sample_plan)))
