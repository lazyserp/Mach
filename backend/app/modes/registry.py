from dataclasses import dataclass


@dataclass(frozen=True)
class InterviewModeConfig:
    id: str
    label: str
    planner_guidance: str
    interviewer_persona: str
    rubric_levels: tuple[str, str, str, str]
    concrete_examples_prompt: str
    decision_criteria: dict[str, str]


MODES: dict[str, InterviewModeConfig] = {
    "general": InterviewModeConfig(
        id="general",
        label="General / Any Role",
        planner_guidance=(
            "Design friendly, practical questions spanning Intro, Resume Walkthrough, "
            "Everyday Role Scenarios, and Teamwork / Approach. "
            "Keep questions grounded in simple real-world examples from the candidate's background "
            "using plain, easy-to-follow spoken language."
        ),
        interviewer_persona=(
            "You are a warm, approachable, down-to-earth hiring manager having a natural "
            "conversation. Use simple, everyday language and make the candidate feel comfortable "
            "sharing real examples of their work."
        ),
        rubric_levels=(
            "Missing, off-topic, or unable to demonstrate basic grasp.",
            "Surface-level or vague; relies on generic buzzwords without concrete examples.",
            "Solid practical capability with clear reasoning and real examples.",
            "Exceptional depth with sharp judgment, concrete trade-offs, and clear ownership.",
        ),
        concrete_examples_prompt=(
            "Did the candidate back up their answers with specific, concrete real-world examples "
            "and outcomes instead of vague generalities?"
        ),
        decision_criteria={
            "strong_hire": "Consistently sharp judgment, clear ownership, concrete outcomes, and strong communication.",
            "hire": "Solid domain fundamentals and practical ability; ready to advance to final rounds.",
            "lean_no_hire": "Notable gaps in depth, clarity, or concrete evidence; below the hiring bar for this role.",
            "no_hire": "Unable to demonstrate core required capabilities or gave mostly vague/unconvincing answers.",
        },
    ),
    "technical": InterviewModeConfig(
        id="technical",
        label="Technical / Engineering",
        planner_guidance=(
            "Design friendly, hands-on engineering questions spanning Intro, Project Walkthrough, "
            "Core Fundamentals / Practical Problem-Solving, and Collaboration. "
            "Ask clear, straightforward questions about how things work and how the candidate "
            "solved real problems, matching the selected difficulty without overcomplicating."
        ),
        interviewer_persona=(
            "You are a warm, approachable, down-to-earth engineering lead having a friendly "
            "technical chat. Speak in plain, simple language and keep questions clear and easy "
            "to understand rather than intimidating or jargon-heavy."
        ),
        rubric_levels=(
            "Missing or incorrect technical understanding.",
            "Surface-level or vague; lacks concrete technical details.",
            "Solid practical engineering understanding with clear explanation.",
            "Deep technical mastery with concrete trade-offs, edge cases, and ownership.",
        ),
        concrete_examples_prompt=(
            "Did the candidate back up answers with concrete technical details, metrics, or "
            "debugging specifics instead of vague buzzwords?"
        ),
        decision_criteria={
            "strong_hire": "Consistently strong technical depth, clear ownership, and sharp communication.",
            "hire": "Solid engineering fundamentals and practical ability; ready to advance to final rounds.",
            "lean_no_hire": "Notable gaps in technical depth or clarity; below the hiring bar for this role.",
            "no_hire": "Unable to demonstrate core required technical skills or gave mostly vague/incorrect answers.",
        },
    ),
}


def get_mode(mode_id: str | None) -> InterviewModeConfig:
    return MODES.get((mode_id or "general").strip().lower(), MODES["general"])


def list_modes() -> list[dict[str, str]]:
    return [{"id": m.id, "label": m.label} for m in MODES.values()]
