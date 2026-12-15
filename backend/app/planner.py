from pydantic import BaseModel
from app.llm import generate_json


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


if __name__ == "__main__":
    sample_jd = """
    Software Engineer Intern (Full-Stack / AI Systems)
    - Build responsive web UIs in Angular/TypeScript
    - Design Python backend APIs with FastAPI and SQLite/PostgreSQL
    - Integrate LLMs cleanly with structured outputs and low latency
    """

    sample_resume = """
    Aman Jha - Frontend Intern (Angular, TypeScript)
    - Built enterprise UI features using Angular and TypeScript
    - Strong Python developer; built a FastAPI + Docker + vLLM self-hosted AI MVP
    - Interested in deep tech, AI systems, and shipping end-to-end products
    """

    plan = generate_interview_plan(sample_jd, sample_resume)
    print(plan.model_dump_json(indent=2))
