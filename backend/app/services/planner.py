from app.schemas.interview import InterviewPlan
from app.services.llm import generate_json


def generate_interview_plan(
    job_description: str,
    resume_text: str,
    duration_minutes: int = 10,
) -> InterviewPlan:
    question_guidance = (
        "Include 4 to 5 crisp, high-signal questions suited for a focused 10-minute screen."
        if duration_minutes <= 10
        else "Include 8 to 10 in-depth questions suited for a thorough 30-minute interview, allowing deeper follow-ups and scenario probing."
    )

    recruiter_prompt = f"""
You are a sharp, experienced interviewer and hiring manager designing a structured {duration_minutes}-minute voice interview.

Analyze the Job Description and Candidate Resume below, then create a tailored interview plan:
- {question_guidance}
- Span relevant stages: Intro, Resume Deep-Dive, Core Role Depth / Scenarios, and Behavioral / Judgment.
- Target specific projects, claims, and potential gaps between the resume and the JD.
- Avoid generic textbook questions. Every question should feel personalized to this candidate.
- Include 4 to 5 clear rubric criteria to evaluate the candidate objectively.

JOB DESCRIPTION:
{job_description}

CANDIDATE RESUME:
{resume_text}
""".strip()

    return generate_json(recruiter_prompt, InterviewPlan)
