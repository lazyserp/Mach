from typing import Literal

from pydantic import BaseModel, Field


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


class CreateInterviewRequest(BaseModel):
    job_description: str = Field(min_length=20)
    resume_text: str = Field(min_length=20)
    mode: Literal["practice", "recruiter"] = "practice"
    candidate_name: str = ""
    duration_minutes: Literal[10, 30] = 10
    interview_type: Literal["general", "technical"] = "general"
    difficulty: Literal["foundational", "standard", "bar_raiser"] = "standard"
    voice_name: str = "Kore"
    language_code: str = "en-IN"
    additional_notes: str = Field(default="", max_length=1500)
