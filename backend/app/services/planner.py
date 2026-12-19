from app.modes import get_mode
from app.schemas.interview import InterviewPlan
from app.services.llm import generate_json

DIFFICULTY_GUIDANCE: dict[str, str] = {
    "foundational": (
        "Difficulty: FOUNDATIONAL (Junior / Early-career). Focus on core fundamentals, "
        "clear reasoning, and direct hands-on projects without expecting senior system-level scope."
    ),
    "standard": (
        "Difficulty: STANDARD (Mid-level / Solid practitioner). Probe real-world ownership, "
        "practical trade-offs, and debugging or problem-solving depth."
    ),
    "bar_raiser": (
        "Difficulty: BAR-RAISER (Senior / Staff / High-bar). Probe deep edge cases, failure modes, "
        "ambiguous trade-offs, cross-team impact, and rigorous claim verification."
    ),
}


def generate_interview_plan(
    job_description: str,
    resume_text: str,
    duration_minutes: int = 10,
    interview_type: str = "general",
    difficulty: str = "standard",
    additional_notes: str = "",
) -> InterviewPlan:
    mode_cfg = get_mode(interview_type)
    diff_text = DIFFICULTY_GUIDANCE.get(difficulty, DIFFICULTY_GUIDANCE["standard"])
    question_guidance = (
        "Include 4 to 5 crisp, high-signal questions suited for a focused 10-minute screen."
        if duration_minutes <= 10
        else "Include 8 to 10 in-depth questions suited for a thorough 30-minute interview, allowing deeper follow-ups and scenario probing."
    )

    notes_section = ""
    cleaned_notes = additional_notes.strip()
    if cleaned_notes:
        notes_section = f"\n\nADDITIONAL INTERVIEWER / RECRUITER INSTRUCTIONS:\n{cleaned_notes}\n"

    recruiter_prompt = f"""
You are a sharp, experienced interviewer and hiring manager designing a structured {duration_minutes}-minute voice interview ({mode_cfg.label}).

MODE GUIDANCE:
{mode_cfg.planner_guidance}

{diff_text}

PLAN REQUIREMENTS:
- role_title: Keep it short, clean, and brief — 2 to 4 words max (e.g. "Backend Engineer", "Product Manager", "Data Analyst"). Do NOT include parenthetical tech stacks, team suffixes, or locations.
- {question_guidance}
- Avoid generic textbook questions. Every question should feel personalized to this candidate and role.
- Include 4 to 5 clear rubric criteria to evaluate the candidate objectively.{notes_section}

JOB DESCRIPTION:
{job_description}

CANDIDATE RESUME:
{resume_text}
""".strip()

    return generate_json(recruiter_prompt, InterviewPlan)
