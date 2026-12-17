from pydantic import BaseModel,Field
from typing import Literal

class CreateInterviewRequest(BaseModel):
    job_description: str = Field(min_length=20)
    resume_text: str = Field(min_length=20)
    mode: Literal["practice","recruiter"] = "practice"
    candidate_name: str = ""