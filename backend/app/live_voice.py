import asyncio
import os

import sounddevice as sd
from dotenv import find_dotenv, load_dotenv
from google import genai
from google.genai import types

OUTPUT_SAMPLE_RATE = 24000  # Gemini outputs 24kHz audio


async def main():
    load_dotenv(find_dotenv())
    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_LIVE_MODEL", "gemini-2.5-flash-native-audio-preview-12-2025")

    client = genai.Client(api_key=api_key, http_options={"api_version": "v1beta"})
    config = types.LiveConnectConfig(response_modalities=[types.Modality.AUDIO])

    with sd.RawOutputStream(samplerate=OUTPUT_SAMPLE_RATE, channels=1, dtype="int16") as speaker:
        async with client.aio.live.connect(model=model, config=config) as session:
            await session.send_client_content(
                turns=types.Content(
                    role="user",
                    parts=[types.Part(text="I feel like giving up due to continous failure , is it becasuse I cannot get more than what is in my destiny ?  is destiny a realthing ?")],
                ),
                turn_complete=True,
            )

            async for response in session.receive():
                if response.server_content and response.server_content.model_turn:
                    for part in response.server_content.model_turn.parts:
                        if part.inline_data and part.inline_data.data:
                            speaker.write(part.inline_data.data)


if __name__ == "__main__":
    asyncio.run(main())