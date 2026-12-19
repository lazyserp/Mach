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
            "Design role-appropriate questions spanning Intro, Resume Deep-Dive, "
            "Core Domain / Real-World Scenarios, and Judgment / Behavioral. "
            "Target concrete outcomes, decisions under ambiguity, stakeholder trade-offs, "
            "and specific claims from the candidate's background rather than generic textbook prompts."
        ),
        interviewer_persona=(
            "You are a sharp, warm, experienced hiring manager who adapts naturally to the "
            "candidate's domain. Probe real decisions, ownership, measurable outcomes, and "
            "how the candidate thinks under ambiguity."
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
            "Design hands-on engineering questions spanning Intro, Resume Deep-Dive, "
            "Core Technical Depth / Debugging & Architecture, and Behavioral / Ownership. "
            "Target specific systems, scale bottlenecks, failure modes, and skill gaps "
            "between the candidate's resume and the job description."
        ),
        interviewer_persona=(
            "You are a sharp, calm Staff Engineer / Technical Hiring Lead. Probe real "
            "implementation details, failure modes, debugging instincts, and engineering trade-offs "
            "rather than memorized definitions."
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
