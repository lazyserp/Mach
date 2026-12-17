from app.planner import InterviewPlan, InterviewQuestion


class InterviewSession:
    def __init__(self, plan: InterviewPlan):
        self.plan = plan
        self.current_q_index = 0
        self.answer_notes: list[dict[str, str]] = []
        self.transcript: list[dict[str, str]] = []
        self.closing_note: str | None = None
        self.is_finished = False

    def current_question(self) -> InterviewQuestion | None:
        if self.current_q_index < len(self.plan.questions):
            return self.plan.questions[self.current_q_index]
        return None

    def build_system_instructions(self) -> str:
        first_q = self.current_question()
        if not first_q:
            raise ValueError("InterviewPlan has no questions")

        return f"""
You are Mach, a sharp, friendly technical interviewer conducting a live voice interview for: {self.plan.role_title}.
Candidate summary: {self.plan.candidate_summary}

Start by greeting the candidate briefly and asking ONLY this first question:
- Section: {first_q.section}
- Question: {first_q.question}
- What to look for: {first_q.what_to_look_for}
- Follow-up hint if vague: {first_q.follow_up_hint}

Strict interview rules:
1. Keep every spoken reply concise and conversational (2-3 sentences max).
2. Ask at most 1-2 short follow-up questions if an answer is vague or skips technical depth.
3. Never invent your own next topic. When ready to move on, call the `advance_question(answer_summary)` tool to get the next question.
4. When `advance_question` returns `has_next: false`, thank the candidate warmly and call `end_interview(closing_note)`.
VOICE & SPEAKING STYLE:
- Speak strictly in English with a calm, sharp, conversational tone—like a senior engineer, not a scripted chatbot.
- Use a natural, steady pace and keep each turn to 2-3 short sentences.
- Use brief realistic reactions ("Got it", "Makes sense", "Interesting")—never cheesy praise like "That's a fantastic answer!".
- If an answer is vague, sound politely curious while pressing for specifics.
""".strip()

    def advance_question(self, answer_summary: str) -> dict:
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

    def end_interview(self, closing_note: str) -> dict:
        self.is_finished = True
        self.closing_note = closing_note
        return {
            "status": "ended",
            "questions_completed": len(self.answer_notes),
        }

    def record_turn(self, speaker: str, text: str) -> None:
        if text.strip():
            self.transcript.append(
                {
                    "speaker": speaker,
                    "text": text.strip(),
                }
            )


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
            InterviewQuestion(
                section="Frontend",
                question="How do you manage state across Angular components?",
                what_to_look_for="Mentions services, RxJS Observables, or Angular Signals.",
                follow_up_hint="Ask about avoiding memory leaks with subscriptions.",
            ),
        ],
    )

    session = InterviewSession(sample_plan)

    prompt = session.build_system_instructions()
    print("=== SYSTEM PROMPT ===\n", prompt)
    assert "How does FastAPI handle async requests?" in prompt, "First question missing from system prompt!"

    session.record_turn("mach", "How does FastAPI handle async requests?")
    session.record_turn("candidate", "It uses an async event loop with uvicorn.")
    assert len(session.transcript) == 2

    step1 = session.advance_question("Explained event loop clearly.")
    print("\n=== STEP 1 ===\n", step1)
    assert step1["has_next"] is True
    assert step1["section"] == "Frontend"
    assert len(session.answer_notes) == 1

    step2 = session.advance_question("Good explanation of Angular signals.")
    print("\n=== STEP 2 ===\n", step2)
    assert step2["has_next"] is False
    assert len(session.answer_notes) == 2

    end = session.end_interview("Strong intern candidate.")
    print("\n=== END ===\n", end)
    assert session.is_finished is True
    assert end["questions_completed"] == 2

    print("\nALL SMOKE TESTS PASSED!")