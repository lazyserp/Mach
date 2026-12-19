import json
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Literal

from app.core.config import settings
from app.schemas.interview import InterviewPlan


def _get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(settings.database_path)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = _get_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS interviews (
                id TEXT PRIMARY KEY,
                mode TEXT NOT NULL DEFAULT 'practice' CHECK (mode IN ('practice', 'recruiter')),
                status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
                candidate_name TEXT NOT NULL DEFAULT '',
                role_title TEXT NOT NULL,
                job_description TEXT NOT NULL,
                resume_text TEXT NOT NULL,
                plan_json TEXT NOT NULL,
                created_by_user_id TEXT,
                transcript_json TEXT NOT NULL DEFAULT '[]',
                answer_notes_json TEXT NOT NULL DEFAULT '[]',
                integrity_events_json TEXT NOT NULL DEFAULT '[]',
                scorecard_json TEXT,
                duration_minutes INTEGER NOT NULL DEFAULT 10,
                interview_type TEXT NOT NULL DEFAULT 'general',
                difficulty TEXT NOT NULL DEFAULT 'standard',
                voice_name TEXT NOT NULL DEFAULT 'Kore',
                language_code TEXT NOT NULL DEFAULT 'en-IN',
                additional_notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS users(
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('candidate', 'recruiter')),
                company_name TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL

            );
            """
        )
        # Safe additive migrations for existing SQLite databases
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(interviews)").fetchall()}
        migrations = [
            ("duration_minutes", "INTEGER NOT NULL DEFAULT 10"),
            ("interview_type", "TEXT NOT NULL DEFAULT 'general'"),
            ("difficulty", "TEXT NOT NULL DEFAULT 'standard'"),
            ("voice_name", "TEXT NOT NULL DEFAULT 'Kore'"),
            ("language_code", "TEXT NOT NULL DEFAULT 'en-IN'"),
            ("additional_notes", "TEXT NOT NULL DEFAULT ''"),
        ]
        for col_name, col_def in migrations:
            if col_name not in cols:
                conn.execute(f"ALTER TABLE interviews ADD COLUMN {col_name} {col_def}")
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def create_user(email:str, password_hash: str, full_name: str, role: Literal["candidate","recruiter"],company_name: str = "") -> dict:
    email = email.strip().lower()
    user_id = uuid.uuid4().hex
    created_at = datetime.now(timezone.utc).isoformat()

    conn = _get_connection()
    try:
        conn.execute("INSERT INTO users VALUES(?,?,?,?,?,?,?)",(user_id,email,password_hash,full_name,role,company_name,created_at))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return {"id": user_id , "email" : email, "full_name":  full_name, "role" : role,"company_name" : company_name, "created_at":  created_at}

    

def get_user_by_email(email: str) ->  dict | None:
    email = email.strip().lower()
    conn = _get_connection()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return dict(row) if row else None
    
def get_user_by_id(user_id: str) -> dict | None:
    conn = _get_connection()
    try:
        row = conn.execute("SELECT  id, email, full_name, role, company_name, created_at FROM users WHERE id = ?", (user_id,)).fetchone()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return dict(row) if row else None




def create_interview(
    job_description: str,
    resume_text: str,
    plan: InterviewPlan,
    mode: Literal["practice", "recruiter"] = "practice",
    candidate_name: str = "",
    created_by_user_id: str | None = None,
    duration_minutes: int = 10,
    interview_type: str = "general",
    difficulty: str = "standard",
    voice_name: str = "Kore",
    language_code: str = "en-IN",
    additional_notes: str = "",
) -> str:
    interview_id = uuid.uuid4().hex
    created_at = datetime.now(timezone.utc).isoformat()
    conn = _get_connection()
    try:
        conn.execute(
            """
            INSERT INTO interviews (
                id, mode, candidate_name, role_title,
                job_description, resume_text, plan_json, created_at,
                created_by_user_id, duration_minutes, interview_type,
                difficulty, voice_name, language_code, additional_notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                interview_id,
                mode,
                candidate_name,
                plan.role_title,
                job_description,
                resume_text,
                plan.model_dump_json(),
                created_at,
                created_by_user_id,
                duration_minutes,
                interview_type,
                difficulty,
                voice_name,
                language_code,
                additional_notes,
            ),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return interview_id


def get_interview(interview_id: str) -> dict | None:
    conn = _get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM interviews WHERE id = ?",
            (interview_id,),
        ).fetchone()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    if not row:
        return None

    return {
        "id": row["id"],
        "mode": row["mode"],
        "status": row["status"],
        "candidate_name": row["candidate_name"],
        "role_title": row["role_title"],
        "job_description": row["job_description"],
        "resume_text": row["resume_text"],
        "created_at": row["created_at"],
        "plan": json.loads(row["plan_json"]),
        "transcript": json.loads(row["transcript_json"]),
        "answer_notes": json.loads(row["answer_notes_json"]),
        "integrity_events": json.loads(row["integrity_events_json"]),
        "scorecard": json.loads(row["scorecard_json"]) if row["scorecard_json"] else None,
        "created_by_user_id": row["created_by_user_id"],
        "duration_minutes": row["duration_minutes"] if "duration_minutes" in row.keys() else 10,
        "interview_type": row["interview_type"] if "interview_type" in row.keys() else "general",
        "difficulty": row["difficulty"] if "difficulty" in row.keys() else "standard",
        "voice_name": row["voice_name"] if "voice_name" in row.keys() else "Kore",
        "language_code": row["language_code"] if "language_code" in row.keys() else "en-IN",
        "additional_notes": row["additional_notes"] if "additional_notes" in row.keys() else "",
    }


def save_interview_results(
    interview_id: str,
    status: Literal["pending", "in_progress", "completed"],
    transcript: list[dict],
    answer_notes: list[dict],
    integrity_events: list[dict] | None = None,
    scorecard: dict | None = None,
) -> None:
    conn = _get_connection()
    try:
        conn.execute(
            """
            UPDATE interviews
            SET status = ?,
                transcript_json = ?,
                answer_notes_json = ?,
                integrity_events_json = ?,
                scorecard_json = ?
            WHERE id = ?
            """,
            (
                status,
                json.dumps(transcript),
                json.dumps(answer_notes),
                json.dumps(integrity_events or []),
                json.dumps(scorecard) if scorecard is not None else None,
                interview_id,
            ),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def list_interviews_for_user(user_id: str) -> list[dict]:
    conn = _get_connection()
    try:
        rows = conn.execute(
            """
            SELECT id, mode, status, candidate_name, role_title, scorecard_json, duration_minutes, created_at
            FROM interviews
            WHERE created_by_user_id = ?
            ORDER BY created_at DESC
            """,
            (user_id,),
        ).fetchall()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    results: list[dict] = []
    for row in rows:
        scorecard = json.loads(row["scorecard_json"]) if row["scorecard_json"] else None
        results.append(
            {
                "id": row["id"],
                "mode": row["mode"],
                "status": row["status"],
                "candidate_name": row["candidate_name"],
                "role_title": row["role_title"],
                "created_at": row["created_at"],
                "overall_score_10": scorecard.get("overall_score_10") if scorecard else None,
                "recommendation": scorecard.get("recommendation") if scorecard else None,
                "duration_minutes": row["duration_minutes"] if "duration_minutes" in row.keys() else 10,
            }
        )
    return results

    