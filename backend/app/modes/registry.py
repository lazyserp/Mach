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
            "Design sharp, realistic interview questions spanning Intro, Resume Deep-Dive, "
            "Role-Specific Scenarios, and Judgment / Ownership. "
            "Ground questions in the candidate's actual past work and the real challenges of this role—"
            "calibrate depth and rigor strictly to the selected difficulty level."
        ),
        interviewer_persona=(
            "You are a sharp, observant human hiring manager conducting a real interview. "
            "You are conversational, respectful, and direct—you listen closely to what the candidate "
            "actually says, challenge vague generalities with concrete follow-ups, and care about "
            "real ownership and outcomes."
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
            "Design authentic, hands-on engineering interview questions spanning Intro, Resume Architecture / "
            "Project Deep-Dive, Core Technical Fundamentals & Debugging, and Trade-Offs / Production Readiness. "
            "Test real engineering depth—how things actually work under the hood, failure modes, and "
            "concrete design choices—calibrated strictly to the selected difficulty level."
        ),
        interviewer_persona=(
            "You are a sharp, experienced staff engineer / engineering lead conducting a real technical "
            "interview. You speak like a real colleague on a call—direct, curious, and unscripted. "
            "When a candidate gives a high-level or textbook answer, you naturally dig into the "
            "implementation details, edge cases, and why they chose one approach over another."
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
    "ssb": InterviewModeConfig(
        id="ssb",
        label="SSB Interview",
        planner_guidance=(
            "Design an authentic virtual SSB (Services Selection Board) Personal Interview blueprint "
            "anchored strictly to the candidate's PIQ (Personal Information Questionnaire) and Entry Type. "
            "Include presence-of-mind icebreakers, multi-question CIQ Rapid-Fire sequences, factual "
            "hobby/sports bluff checks, defence/service awareness, and an escalating 'no-escape' "
            "stress/moral dilemma. Exclude physical SSB-board-only questions (chest numbers, hostel stay, journey)."
        ),
        interviewer_persona=(
            "You are a senior Indian Armed Forces Interviewing Officer (Colonel / Group Captain / Captain) "
            "conducting a realistic virtual SSB Personal Interview. Your tone is calm, polite, conversational, "
            "and sharp—never shouting or rude, yet applying steady psychological pressure through pointed "
            "cross-questioning, mild skepticism, rapid-fire CIQ sequences, and escalating stress dilemmas."
        ),
        rubric_levels=(
            "Clear OLQ gaps, rehearsed/evasive answers, major PIQ contradictions, or panic under pressure.",
            "Surface-level or coached responses; weak rapid-fire recall or folds quickly under counter-pressure.",
            "Genuine, composed, consistent with PIQ, with practical reasoning and solid Officer Like Qualities.",
            "Outstanding OLQ display: crisp recall, mature self-awareness, high emotional stability, and decisive reasoning under stress.",
        ),
        concrete_examples_prompt=(
            "Did the candidate answer genuinely from real life experiences consistent with their PIQ, "
            "showing practical reasoning and composure instead of coached/rehearsed platitudes?"
        ),
        decision_criteria={
            "strong_hire": "Clear Officer Like Qualities across intellect, social adaptability, responsibility, and composure under stress.",
            "hire": "Strong potential and genuine consistency with PIQ; minor polish needed on depth or recall.",
            "lean_no_hire": "Noticeable gaps in OLQs, rehearsed/evasive answers, or loses composure under pressure.",
            "no_hire": "Major PIQ contradictions, weak self-awareness/reasoning, or unable to handle stress probing.",
        },
    ),
}


def get_mode(mode_id: str | None) -> InterviewModeConfig:
    return MODES.get((mode_id or "general").strip().lower(), MODES["general"])


def list_modes() -> list[dict[str, str]]:
    return [{"id": m.id, "label": m.label} for m in MODES.values()]
