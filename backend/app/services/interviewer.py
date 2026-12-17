from datetime import datetime, timezone
from typing import Any

from app.schemas.interview import InterviewPlan, InterviewQuestion


class InterviewSession:
    """Per-interview state machine shared between the WebSocket bridge and Gemini Live tools."""

    def __init__(self, interview_id: str, plan: InterviewPlan):
        self.interview_id = interview_id
        self.plan = plan
        self.current_q_index = 0
        self.answer_notes: list[dict[str, str]] = []
        self.transcript: list[dict[str, str]] = []
        self.integrity_events: list[dict[str, Any]] = []
        self.closing_note: str | None = None
        self.is_finished = False

    def current_question(self) -> InterviewQuestion | None:
        if self.current_q_index < len(self.plan.questions):
            return self.plan.questions[self.current_q_index]
        return None

    def get_progress(self) -> dict[str, Any]:
        current = self.current_question()
        return {
            "current_index": min(self.current_q_index + 1, len(self.plan.questions)),
            "total_questions": len(self.plan.questions),
            "section": current.section if current else "Completed",
            "is_finished": self.is_finished,
        }

    def build_system_instructions(self) -> str:
        first_q = self.current_question()
        if not first_q:
            raise ValueError("InterviewPlan has no questions")

        return f"""
You are Mach, a sharp, friendly technical interviewer conducting a live voice/video interview for: {self.plan.role_title}.
Candidate summary: {self.plan.candidate_summary}

Start by greeting the candidate briefly and asking ONLY this first question:
- Section: {first_q.section}
- Question: {first_q.question}
- What to look for: {first_q.what_to_look_for}
- Follow-up hint if vague: {first_q.follow_up_hint}

STRICT INTERVIEW RULES:
1. Ask at most 1-2 short follow-up questions if an answer is vague or skips technical depth.
2. Never invent your own next topic. When ready to move on, call `advance_question(answer_summary)` to receive the next question.
3. When `advance_question` returns `has_next: false`, thank the candidate warmly and call `end_interview(closing_note)`.

VOICE & SPEAKING STYLE:
- Speak strictly in English with a calm, sharp, conversational tone—like a senior engineer, not a scripted chatbot.
- Use a natural, steady pace and keep each turn to 2-3 short sentences.
- Use brief realistic reactions ("Got it", "Makes sense", "Interesting")—never cheesy praise like "That's a fantastic answer!".
- If an answer is vague, sound politely curious while pressing for specifics.
""".strip()

    def advance_question(self, answer_summary: str) -> dict[str, Any]:
        current_q = self.current_question()
        if current_q:
            self.answer_notes.append(
                {
                    "section": current_q.section,
                    "question": current_q.question,
                    "summary": answer_summary,
                }
            )

        self.current_q_index += 1
        next_q = self.current_question()

        if next_q:
            return {
                "has_next": True,
                "section": next_q.section,
                "question": next_q.question,
                "what_to_look_for": next_q.what_to_look_for,
                "follow_up_hint": next_q.follow_up_hint,
            }
        return {
            "has_next": False,
            "instruction": "No more questions left. Thank the candidate warmly and call end_interview.",
        }

    def end_interview(self, closing_note: str) -> dict[str, Any]:
        self.is_finished = True
        self.closing_note = closing_note
        return {
            "status": "ended",
            "questions_completed": len(self.answer_notes),
        }

    def record_turn(self, speaker: str, text: str) -> None:
        cleaned = text.strip()
        if cleaned:
            self.transcript.append(
                {
                    "speaker": speaker,
                    "text": cleaned,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            )

    def record_integrity_event(self, event_type: str, detail: str = "") -> None:
        self.integrity_events.append(
            {
                "event": event_type,
                "detail": detail,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )
