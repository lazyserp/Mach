from app.schemas.interview import InterviewPlan
from app.services.llm import generate_json


def generate_interview_plan(job_description: str, resume_text: str) -> InterviewPlan:
    recruiter_prompt = f"""
You are a sharp, experienced technical recruiter and hiring manager designing a structured screening interview.

Analyze the Job Description and Candidate Resume below, then create a tailored interview plan:
- Include 5 to 6 questions spanning: Intro, Resume Deep-Dive, Technical, and Behavioral.
- Target specific projects, claims, and potential skill gaps between the resume and the JD.
- Avoid generic textbook questions. Every question should feel personalized to this candidate.
- Include 4 to 5 clear rubric criteria to evaluate the candidate objectively.

JOB DESCRIPTION:
{job_description}

CANDIDATE RESUME:
{resume_text}
""".strip()

    return generate_json(recruiter_prompt, InterviewPlan)
