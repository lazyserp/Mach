from typing import Any

from google import genai

from app.core.config import settings
from app.modes import get_mode
from app.schemas.interview import InterviewPlan


def _format_transcript(transcript: list[dict[str, Any]]) -> str:
    if not transcript:
        return "(No candidate responses recorded.)"
    return "\n".join(
        f"{turn.get('speaker', 'unknown').upper()}: {turn.get('text', '')}"
        for turn in transcript
    )


def score_interview(
    plan: InterviewPlan,
    transcript: list[dict[str, Any]],
    answer_notes: list[dict[str, Any]] | None = None,
    integrity_events: list[dict[str, Any]] | None = None,
    interview_type: str = "general",
    difficulty: str = "standard",
    additional_notes: str = "",
) -> dict[str, Any]:
    if not settings.gemini_api_key:
        raise ValueError("GEMINI_API_KEY is not set in .env")

    mode_cfg = get_mode(interview_type)
    rubric_levels = list(mode_cfg.rubric_levels)

    client = genai.Client(
        api_key=settings.gemini_api_key,
        http_options={"api_version": "v1beta"},
    )

    notes_block = ""
    if answer_notes:
        notes_lines = [
            f"- [{n.get('section', '')}] {n.get('question', '')} -> {n.get('summary', '')}"
            for n in answer_notes
        ]
        notes_block = "\n\nINTERVIEWER NOTES:\n" + "\n".join(notes_lines)

    recruiter_guidance = ""
    cleaned_notes = additional_notes.strip()
    if cleaned_notes:
        recruiter_guidance = (
            f"\n\nRECRUITER EVALUATION NOTES (RESPECT THESE WHEN SCORING):\n{cleaned_notes}"
        )

    eval_input = (
        f"ROLE: {plan.role_title}\n"
        f"INTERVIEW MODE: {mode_cfg.label}\n"
        f"DIFFICULTY BAR: {difficulty}\n"
        f"CANDIDATE SUMMARY: {plan.candidate_summary}"
        f"{recruiter_guidance}\n\n"
        f"INTERVIEW TRANSCRIPT:\n{_format_transcript(transcript)}"
        f"{notes_block}"
    )

    notes_hint = (
        " Respect the recruiter evaluation notes provided in the input."
        if cleaned_notes
        else ""
    )

    questions: dict[str, Any] = {}
    for idx, criterion in enumerate(plan.rubric_criteria):
        questions[f"rubric_{idx}"] = {
            "type": "score",
            "instructions": f"Rate the candidate calibrated to a '{difficulty}' bar on: {criterion}.{notes_hint}",
            "criteria": rubric_levels,
        }

    questions["concrete_examples"] = {
        "type": "noul",
        "instructions": mode_cfg.concrete_examples_prompt,
    }
    questions["hiring_decision"] = {
        "type": "choice",
        "instructions": f"Overall screening recommendation for {plan.role_title} ({difficulty} bar).{notes_hint}",
        "criteria": mode_cfg.decision_criteria,
    }

    result = client.decisions.create(
        model=settings.gemini_decision_model,
        input=eval_input,
        questions=questions,
    )

    max_level = len(rubric_levels) - 1
    rubric_scores: list[dict[str, Any]] = []
    for idx, criterion in enumerate(plan.rubric_criteria):
        ans = result.answers[f"rubric_{idx}"]
        rubric_scores.append(
            {
                "criterion": criterion,
                "score": round(float(ans.score), 2),
                "max_score": max_level,
                "confidence": round(float(ans.confidence), 3),
                "probabilities": ans.probabilities,
            }
        )

    avg_score_10 = (
        round((sum(r["score"] / max_level for r in rubric_scores) / len(rubric_scores)) * 10, 1)
        if rubric_scores
        else 0.0
    )

    decision_ans = result.answers["hiring_decision"]
    examples_ans = result.answers["concrete_examples"]

    return {
        "model": settings.gemini_decision_model,
        "overall_score_10": avg_score_10,
        "recommendation": decision_ans.choice,
        "recommendation_confidence": round(float(decision_ans.confidence), 3),
        "recommendation_probabilities": decision_ans.probabilities,
        "concrete_examples_prob": round(float(examples_ans.noul), 3),
        "rubric_scores": rubric_scores,
        "integrity_flag_count": len(integrity_events or []),
        "output_tokens_billed": getattr(result.usage, "total_output_tokens", 0),
    }
