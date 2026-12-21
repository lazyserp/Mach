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
    nature_of_commission: Literal["Permanent Commission", "Short Service Commission"] = "Permanent Commission"
    preferred_service: Literal["Army", "Air Force", "Navy"] = "Army"
    # 4. Residence
    place_max_residence: str = Field(default="", max_length=240)
    place_present_residence: str = Field(default="", max_length=240)
    place_permanent_residence: str = Field(default="", max_length=240)
    # 5, 8, 9. Personal & Physical
    mother_tongue: str = Field(default="", max_length=80)
    dob: str = Field(default="", max_length=40)
    marital_status: str = Field(default="Single", max_length=40)
    age: str = Field(default="", max_length=40)
    height_m: str = Field(default="", max_length=24)
    weight_kg: str = Field(default="", max_length=24)
    present_occupation_income: str = Field(default="", max_length=240)
    # 6. Family
    parents_alive: str = Field(default="Yes", max_length=120)
    father_details: str = Field(default="", max_length=320)
    mother_details: str = Field(default="", max_length=320)
    siblings_details: str = Field(default="", max_length=400)
    # 7. Educational Record
    edu_matric: str = Field(default="", max_length=320)
    edu_12th: str = Field(default="", max_length=320)
    edu_graduation: str = Field(default="", max_length=360)
    edu_postgrad: str = Field(default="", max_length=320)
    # 10. NCC Training
    ncc_training: str = Field(default="", max_length=300)
    # 11. Games, Hobbies, Extra-Curricular & Responsibility
    games_sports: str = Field(default="", max_length=450)
    hobbies_interests: str = Field(default="", max_length=450)
    extracurricular_activities: str = Field(default="", max_length=450)
    positions_of_responsibility: str = Field(default="", max_length=500)
    # 13, 14. Previous SSB Attempts
    chances_availed: str = Field(default="0", max_length=40)
    previous_interviews: str = Field(default="", max_length=600)


class ApplyToRoleRequest(BaseModel):
    candidate_name: str = Field(min_length=1, max_length=120)
    candidate_email: str = Field(min_length=3, max_length=160)
    resume_text: str = Field(min_length=20, max_length=20000)


class UpdateReviewStatusRequest(BaseModel):
    review_status: Literal["needs_review", "reviewed", "shortlisted", "rejected"]


class DemoRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    company: str = Field(min_length=1, max_length=160)
    work_email: str = Field(min_length=3, max_length=160)

    @field_validator("name", "company", "work_email")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = (value or "").strip()
        if not cleaned:
            raise ValueError("This field is required.")
        return cleaned

    @field_validator("work_email")
    @classmethod
    def validate_email_shape(cls, value: str) -> str:
        if "@" not in value or "." not in value.split("@", 1)[-1]:
            raise ValueError("Please enter a valid email address.")
        return value
