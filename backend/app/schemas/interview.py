import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class InterviewQuestion(BaseModel):
    section: str  # Intro, Resume Deep-Dive, Technical, Behavioral
    question: str
    what_to_look_for: str  # What makes a strong answer
    follow_up_hint: str  # What to probe if the candidate gives a vague answer


class InterviewPlan(BaseModel):
    role_title: str
    candidate_summary: str
    rubric_criteria: list[str]  # 4-5 skills/traits to grade on
    questions: list[InterviewQuestion]

    @field_validator("role_title")
    @classmethod
    def shorten_role_title(cls, value: str) -> str:
        # Strip parenthetical tech stacks & trailing dash/pipe subtitles so titles stay crisp
        cleaned = re.sub(r"\s*\([^)]*\)", "", value or "")
        cleaned = re.split(r"\s+[–—\-|]\s+", cleaned, maxsplit=1)[0]
        cleaned = re.sub(r"\s+", " ", cleaned).strip(" -|:,")
        words = cleaned.split()
        if len(words) > 5:
            cleaned = " ".join(words[:5])
        if len(cleaned) > 48:
            cleaned = cleaned[:48].rsplit(" ", 1)[0]
        return cleaned or "Voice Interview"


class EvidencePoint(BaseModel):
    point: str
    quote: str  # Short verbatim snippet from the candidate's transcript


class ConsistencyFinding(BaseModel):
    claim: str  # Specific project/skill claim from the resume
    verdict: Literal["verified", "partial", "unverified"]
    evidence: str


class EvidenceReport(BaseModel):
    executive_summary: str
    strengths: list[EvidencePoint]
    gaps: list[EvidencePoint]
    consistency_checks: list[ConsistencyFinding]
    suggested_followups: list[str]
    scripted_answer_likelihood: float = Field(default=0.0, ge=0.0, le=1.0)
    scripted_answer_reason: str = ""


class CreateInterviewRequest(BaseModel):
    job_description: str = Field(min_length=20, max_length=20000)
    resume_text: str = Field(min_length=20, max_length=20000)
    mode: Literal["practice", "recruiter"] = "practice"
    candidate_name: str = Field(default="", max_length=120)
    duration_minutes: Literal[10, 30] = 10
    interview_type: Literal["general", "technical", "ssb"] = "general"
    difficulty: Literal["foundational", "standard", "bar_raiser"] = "standard"
    voice_name: str = Field(default="Kore", max_length=64)
    language_code: str = Field(default="en-IN", max_length=16)
    additional_notes: str = Field(default="", max_length=1500)


class CreateRoleRequest(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    job_description: str = Field(min_length=20, max_length=20000)
    duration_minutes: Literal[10, 30] = 10
    interview_type: Literal["general", "technical", "ssb"] = "general"
    difficulty: Literal["foundational", "standard", "bar_raiser"] = "standard"
    voice_name: str = Field(default="Kore", max_length=64)
    language_code: str = Field(default="en-IN", max_length=16)
    additional_notes: str = Field(default="", max_length=1500)


class CandidatePiqPayload(BaseModel):
    entry_type: Literal["NDA", "TES", "CDS", "AFCAT", "TGC_SSC_TECH", "NCC_SPECIAL"] = "NDA"
    preferred_service: Literal["Army", "Air Force", "Navy"] = "Army"
    hometown: str = Field(default="", max_length=160)
    current_city: str = Field(default="", max_length=160)
    age: str = Field(default="", max_length=20)
    education_10th: str = Field(default="", max_length=240)
    education_12th: str = Field(default="", max_length=240)
    graduation: str = Field(default="", max_length=320)
    current_status: str = Field(default="", max_length=240)
    father_occupation: str = Field(default="", max_length=200)
    mother_occupation: str = Field(default="", max_length=200)
    siblings: str = Field(default="", max_length=240)
    hobbies_interests: str = Field(default="", max_length=400)
    sports_fitness: str = Field(default="", max_length=400)
    positions_of_responsibility: str = Field(default="", max_length=500)
    ncc_achievements: str = Field(default="", max_length=500)
    previous_ssb_attempts: str = Field(default="", max_length=400)
    strengths_weaknesses: str = Field(default="", max_length=500)
    extra_notes: str = Field(default="", max_length=800)


class ApplyToRoleRequest(BaseModel):
    candidate_name: str = Field(min_length=1, max_length=120)
    candidate_email: str = Field(min_length=3, max_length=160)
    resume_text: str = Field(min_length=20, max_length=20000)


class UpdateReviewStatusRequest(BaseModel):
    review_status: Literal["needs_review", "reviewed", "shortlisted", "rejected"]
