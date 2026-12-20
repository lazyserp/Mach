import json
import secrets
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any, Literal

import httpx

from app.core.config import settings
from app.schemas.interview import InterviewPlan

_d1_http_client: httpx.Client | None = None


def _is_d1_configured() -> bool:
    return bool(
        settings.cloudflare_account_id
        and settings.cloudflare_d1_database_id
        and settings.cloudflare_api_token
    )


def _get_d1_http_client() -> httpx.Client:
    global _d1_http_client
    if _d1_http_client is None:
        _d1_http_client = httpx.Client(
            base_url=(
                f"https://api.cloudflare.com/client/v4/accounts/"
                f"{settings.cloudflare_account_id}/d1/database/{settings.cloudflare_d1_database_id}"
            ),
            headers={
                "Authorization": f"Bearer {settings.cloudflare_api_token}",
                "Content-Type": "application/json",
            },
            timeout=30.0,
        )
    return _d1_http_client


class _D1Cursor:
    def __init__(self, rows: list[dict[str, Any]], rowcount: int) -> None:
        self._rows = rows
        self._index = 0
        self.rowcount = rowcount

    def fetchone(self) -> dict[str, Any] | None:
        if self._index >= len(self._rows):
            return None
        row = self._rows[self._index]
        self._index += 1
        return row

    def fetchall(self) -> list[dict[str, Any]]:
        remaining = self._rows[self._index :]
        self._index = len(self._rows)
        return remaining


class _D1Connection:
    """Minimal sqlite3.Connection-compatible adapter backed by Cloudflare D1 REST API."""

    def execute(self, sql: str, params: tuple[Any, ...] | list[Any] = ()) -> _D1Cursor:
        payload: dict[str, Any] = {"sql": sql}
        if params:
            payload["params"] = list(params)
        resp = _get_d1_http_client().post("/query", json=payload)
        resp.raise_for_status()
        data = resp.json()
        if not data.get("success"):
            raise RuntimeError(f"Cloudflare D1 query failed: {data.get('errors')}")
        result_sets = data.get("result") or []
        first = result_sets[0] if result_sets else {}
        rows = first.get("results") or []
        meta = first.get("meta") or {}
        return _D1Cursor(rows=rows, rowcount=int(meta.get("changes", 0)))

    def executescript(self, sql_script: str) -> None:
        statements = [stmt.strip() for stmt in sql_script.split(";") if stmt.strip()]
        for stmt in statements:
            self.execute(stmt)

    def commit(self) -> None:
        pass

    def rollback(self) -> None:
        pass

    def close(self) -> None:
        pass


def _get_connection() -> sqlite3.Connection | _D1Connection:
    if _is_d1_configured():
        return _D1Connection()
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
                proctor_snapshots_json TEXT NOT NULL DEFAULT '[]',
                scorecard_json TEXT,
                duration_minutes INTEGER NOT NULL DEFAULT 10,
                interview_type TEXT NOT NULL DEFAULT 'general',
                difficulty TEXT NOT NULL DEFAULT 'standard',
                voice_name TEXT NOT NULL DEFAULT 'Kore',
                language_code TEXT NOT NULL DEFAULT 'en-IN',
                additional_notes TEXT NOT NULL DEFAULT '',
                role_id TEXT,
                candidate_email TEXT NOT NULL DEFAULT '',
                review_status TEXT NOT NULL DEFAULT 'needs_review',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS roles (
                id TEXT PRIMARY KEY,
                token TEXT NOT NULL UNIQUE,
                title TEXT NOT NULL,
                job_description TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL DEFAULT 10,
                interview_type TEXT NOT NULL DEFAULT 'general',
                difficulty TEXT NOT NULL DEFAULT 'standard',
                voice_name TEXT NOT NULL DEFAULT 'Kore',
                language_code TEXT NOT NULL DEFAULT 'en-IN',
                additional_notes TEXT NOT NULL DEFAULT '',
                created_by_user_id TEXT NOT NULL,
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

            CREATE TABLE IF NOT EXISTS password_reset_tokens(
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                used_at TEXT,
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
            ("role_id", "TEXT"),
            ("candidate_email", "TEXT NOT NULL DEFAULT ''"),
            ("review_status", "TEXT NOT NULL DEFAULT 'needs_review'"),
            ("proctor_snapshots_json", "TEXT NOT NULL DEFAULT '[]'"),
        ]
        for col_name, col_def in migrations:
            if col_name not in cols:
                conn.execute(f"ALTER TABLE interviews ADD COLUMN {col_name} {col_def}")

        user_cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
        if "piq_json" not in user_cols:
            conn.execute("ALTER TABLE users ADD COLUMN piq_json TEXT NOT NULL DEFAULT '{}'")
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
        conn.execute(
            """
            INSERT INTO users (id, email, password_hash, full_name, role, company_name, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, email, password_hash, full_name, role, company_name, created_at),
        )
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


def get_user_piq(user_id: str) -> dict[str, Any]:
    conn = _get_connection()
    try:
        row = conn.execute("SELECT piq_json FROM users WHERE id = ?", (user_id,)).fetchone()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    if not row or not row["piq_json"]:
        return {}
    try:
        parsed = json.loads(row["piq_json"])
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


def save_user_piq(user_id: str, piq_data: dict[str, Any]) -> dict[str, Any]:
    conn = _get_connection()
    try:
        conn.execute(
            "UPDATE users SET piq_json = ? WHERE id = ?",
            (json.dumps(piq_data), user_id),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    return piq_data


def create_password_reset_token(user_id: str, token_hash: str, expires_at: str) -> str:
    token_id = uuid.uuid4().hex
    created_at = datetime.now(timezone.utc).isoformat()
    conn = _get_connection()
    try:
        conn.execute(
            """
            INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
            VALUES (?, ?, ?, ?, NULL, ?)
            """,
            (token_id, user_id, token_hash, expires_at, created_at),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    return token_id


def get_valid_reset_token(token_hash: str) -> dict | None:
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = _get_connection()
    try:
        row = conn.execute(
            """
            SELECT id, user_id, token_hash, expires_at, used_at, created_at
            FROM password_reset_tokens
            WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
            """,
            (token_hash, now_iso),
        ).fetchone()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    return dict(row) if row else None


def mark_reset_token_used(token_id: str) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = _get_connection()
    try:
        conn.execute(
            "UPDATE password_reset_tokens SET used_at = ? WHERE id = ?",
            (now_iso, token_id),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def invalidate_reset_tokens_for_user(user_id: str) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = _get_connection()
    try:
        conn.execute(
            "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
            (now_iso, user_id),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def update_user_password(user_id: str, password_hash: str) -> bool:
    conn = _get_connection()
    try:
        cur = conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (password_hash, user_id),
        )
        conn.commit()
        return cur.rowcount > 0
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()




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
    role_id: str | None = None,
    candidate_email: str = "",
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
                difficulty, voice_name, language_code, additional_notes,
                role_id, candidate_email
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                role_id,
                candidate_email.strip().lower(),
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
        "proctor_snapshots": (
            json.loads(row["proctor_snapshots_json"])
            if "proctor_snapshots_json" in row.keys() and row["proctor_snapshots_json"]
            else []
        ),
        "scorecard": json.loads(row["scorecard_json"]) if row["scorecard_json"] else None,
        "created_by_user_id": row["created_by_user_id"],
        "duration_minutes": row["duration_minutes"] if "duration_minutes" in row.keys() else 10,
        "interview_type": row["interview_type"] if "interview_type" in row.keys() else "general",
        "difficulty": row["difficulty"] if "difficulty" in row.keys() else "standard",
        "voice_name": row["voice_name"] if "voice_name" in row.keys() else "Kore",
        "language_code": row["language_code"] if "language_code" in row.keys() else "en-IN",
        "additional_notes": row["additional_notes"] if "additional_notes" in row.keys() else "",
        "role_id": row["role_id"] if "role_id" in row.keys() else None,
        "candidate_email": row["candidate_email"] if "candidate_email" in row.keys() else "",
    }


def save_interview_results(
    interview_id: str,
    status: Literal["pending", "in_progress", "completed"],
    transcript: list[dict],
    answer_notes: list[dict],
    integrity_events: list[dict] | None = None,
    scorecard: dict | None = None,
    proctor_snapshots: list[dict] | None = None,
) -> None:
    conn = _get_connection()
    try:
        if proctor_snapshots is not None:
            conn.execute(
                """
                UPDATE interviews
                SET status = ?,
                    transcript_json = ?,
                    answer_notes_json = ?,
                    integrity_events_json = ?,
                    proctor_snapshots_json = ?,
                    scorecard_json = ?
                WHERE id = ?
                """,
                (
                    status,
                    json.dumps(transcript),
                    json.dumps(answer_notes),
                    json.dumps(integrity_events or []),
                    json.dumps(proctor_snapshots),
                    json.dumps(scorecard) if scorecard is not None else None,
                    interview_id,
                ),
            )
        else:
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


def create_role(
    title: str,
    job_description: str,
    created_by_user_id: str,
    duration_minutes: int = 10,
    interview_type: str = "general",
    difficulty: str = "standard",
    voice_name: str = "Kore",
    language_code: str = "en-IN",
    additional_notes: str = "",
) -> dict:
    role_id = uuid.uuid4().hex
    token = secrets.token_urlsafe(8)
    created_at = datetime.now(timezone.utc).isoformat()
    conn = _get_connection()
    try:
        conn.execute(
            """
            INSERT INTO roles (
                id, token, title, job_description, duration_minutes,
                interview_type, difficulty, voice_name, language_code,
                additional_notes, created_by_user_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                role_id,
                token,
                title.strip(),
                job_description.strip(),
                duration_minutes,
                interview_type,
                difficulty,
                voice_name,
                language_code,
                additional_notes.strip(),
                created_by_user_id,
                created_at,
            ),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return {
        "id": role_id,
        "token": token,
        "title": title.strip(),
        "job_description": job_description.strip(),
        "duration_minutes": duration_minutes,
        "interview_type": interview_type,
        "difficulty": difficulty,
        "voice_name": voice_name,
        "language_code": language_code,
        "additional_notes": additional_notes.strip(),
        "created_by_user_id": created_by_user_id,
        "created_at": created_at,
    }


def list_roles_for_user(user_id: str) -> list[dict]:
    conn = _get_connection()
    try:
        role_rows = conn.execute(
            """
            SELECT * FROM roles
            WHERE created_by_user_id = ?
            ORDER BY created_at DESC
            """,
            (user_id,),
        ).fetchall()

        interview_rows = conn.execute(
            """
            SELECT role_id, status, scorecard_json
            FROM interviews
            WHERE created_by_user_id = ? AND role_id IS NOT NULL
            """,
            (user_id,),
        ).fetchall()
    finally:
        conn.close()

    stats: dict[str, dict] = {}
    for iv in interview_rows:
        rid = iv["role_id"]
        bucket = stats.setdefault(rid, {"total": 0, "completed": 0, "scores": []})
        bucket["total"] += 1
        if iv["status"] == "completed":
            bucket["completed"] += 1
            if iv["scorecard_json"]:
                sc = json.loads(iv["scorecard_json"])
                if sc and sc.get("overall_score_10") is not None:
                    bucket["scores"].append(float(sc["overall_score_10"]))

    results: list[dict] = []
    for r in role_rows:
        st = stats.get(r["id"], {"total": 0, "completed": 0, "scores": []})
        scores = st["scores"]
        avg = round(sum(scores) / len(scores), 1) if scores else None
        results.append(
            {
                "id": r["id"],
                "token": r["token"],
                "title": r["title"],
                "duration_minutes": r["duration_minutes"],
                "interview_type": r["interview_type"],
                "difficulty": r["difficulty"],
                "voice_name": r["voice_name"],
                "language_code": r["language_code"],
                "created_at": r["created_at"],
                "applicant_count": st["total"],
                "completed_count": st["completed"],
                "avg_score_10": avg,
            }
        )
    return results


def get_role_by_token(token: str) -> dict | None:
    conn = _get_connection()
    try:
        row = conn.execute(
            """
            SELECT r.*, u.company_name
            FROM roles r
            LEFT JOIN users u ON u.id = r.created_by_user_id
            WHERE r.token = ?
            """,
            (token,),
        ).fetchone()
    finally:
        conn.close()

    return dict(row) if row else None


def has_completed_interview_for_role_email(role_id: str, candidate_email: str) -> bool:
    email = candidate_email.strip().lower()
    if not email:
        return False
    conn = _get_connection()
    try:
        row = conn.execute(
            """
            SELECT 1 FROM interviews
            WHERE role_id = ? AND candidate_email = ? AND status = 'completed'
            LIMIT 1
            """,
            (role_id, email),
        ).fetchone()
    finally:
        conn.close()
    return row is not None


def get_role_with_applicants(role_id: str, user_id: str) -> dict | None:
    conn = _get_connection()
    try:
        role_row = conn.execute(
            "SELECT * FROM roles WHERE id = ? AND created_by_user_id = ?",
            (role_id, user_id),
        ).fetchone()
        if not role_row:
            return None

        app_rows = conn.execute(
            """
            SELECT id, status, candidate_name, candidate_email, role_title,
                   scorecard_json, duration_minutes, review_status, created_at
            FROM interviews
            WHERE role_id = ?
            ORDER BY created_at DESC
            """,
            (role_id,),
        ).fetchall()
    finally:
        conn.close()

    applicants: list[dict] = []
    for row in app_rows:
        sc = json.loads(row["scorecard_json"]) if row["scorecard_json"] else None
        applicants.append(
            {
                "id": row["id"],
                "status": row["status"],
                "candidate_name": row["candidate_name"],
                "candidate_email": row["candidate_email"] if "candidate_email" in row.keys() else "",
                "role_title": row["role_title"],
                "duration_minutes": row["duration_minutes"],
                "created_at": row["created_at"],
                "overall_score_10": sc.get("overall_score_10") if sc else None,
                "recommendation": sc.get("recommendation") if sc else None,
                "review_status": (
                    row["review_status"]
                    if "review_status" in row.keys() and row["review_status"]
                    else "needs_review"
                ),
            }
        )

    # Rank highest-scoring completed applicants first, then newest
    applicants.sort(
        key=lambda a: (
            a["overall_score_10"] is not None,
            a["overall_score_10"] if a["overall_score_10"] is not None else -1.0,
            a["created_at"],
        ),
        reverse=True,
    )

    role_dict = dict(role_row)
    role_dict["applicants"] = applicants
    return role_dict


def update_interview_review_status(
    interview_id: str,
    user_id: str,
    review_status: Literal["needs_review", "reviewed", "shortlisted", "rejected"],
) -> bool:
    conn = _get_connection()
    try:
        cur = conn.execute(
            """
            UPDATE interviews
            SET review_status = ?
            WHERE id = ? AND created_by_user_id = ?
            """,
            (review_status, interview_id, user_id),
        )
        conn.commit()
        return cur.rowcount > 0
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def get_candidate_insights(user_id: str) -> dict :
    conn = _get_connection()

    try:
        rows = conn.execute("""
                            SELECT status, role_title, scorecard_json, created_at
                            FROM interviews
                            WHERE created_by_user_id = ? AND mode = 'practice'
                            ORDER BY created_at DESC
                            """,
                            (user_id,),).fetchall()
    finally:
        conn.close()

    
    month_prefix = datetime.now(timezone.utc).strftime("%Y-%m")
    interviews_this_month = 0
    completed_this_month = 0
    in_progress_this_month = 0

    scored_runs: list[tuple[float, str, dict]] = []
    latest_role_title = rows[0]["role_title"] if rows else None

    for row in rows:
        created_at = row["created_at"] or ""
        if created_at.startswith(month_prefix):
            interviews_this_month += 1
            if row["status"] == "completed":
                completed_this_month += 1
            else:
                in_progress_this_month += 1
        if row["scorecard_json"]:
            sc = json.loads(row["scorecard_json"])
            overall = sc.get("overall_score_10")
            if overall is not None:
                scored_runs.append((float(overall), row["role_title"],sc))


    # 2. Average, best score, and chronological sparkline (oldest -> newest, last 8)
    average_rating: float | None = None
    best_score: float | None = None
    best_role_title: str | None = None
    score_trend: list[float] = []

    if scored_runs:
        scores = [s for s, _, _ in scored_runs]
        average_rating = round(sum(scores) / len(scores), 1)
        best_score, best_role_title, _ = max(scored_runs, key=lambda x: x[0])
        score_trend = [round(s, 1) for s, _, _ in reversed(scored_runs[:8])]

    # 3. Next milestone target
    milestones = [3.0, 5.0, 7.0, 8.5, 9.5]
    current_avg = average_rating or 0.0
    next_milestone = next((m for m in milestones if m > current_avg), 10.0)

    # 4. Weakest rubric criteria across the 10 most recent scored runs
    skill_totals: dict[str, dict] = {}
    for _, _, sc in scored_runs[:10]:
        for item in sc.get("rubric_scores") or []:
            criterion = (item.get("criterion") or "").strip()
            max_score = float(item.get("max_score") or 0)
            score = item.get("score")
            if not criterion or max_score <= 0 or score is None:
                continue

            normalized_10 = (float(score) / max_score) * 10.0
            key = criterion.lower()
            if key not in skill_totals:
                skill_totals[key] = {"criterion": criterion, "sum": 0.0, "count": 0}
            skill_totals[key]["sum"] += normalized_10
            skill_totals[key]["count"] += 1

    areas_to_improve = sorted(
        [
            {
                "criterion": entry["criterion"],
                "avg_score_10": round(entry["sum"] / entry["count"], 1),
                "count": entry["count"],
            }
            for entry in skill_totals.values()
        ],
        key=lambda x: x["avg_score_10"],
    )[:4]

    # 5. Recommended next focus based on the lowest-rated skill
    recommended_next = None
    if areas_to_improve:
        weakest = areas_to_improve[0]["criterion"]
        recommended_next = {
            "title": f"Focus: {weakest}",
            "subtitle": (
                f"A focused 10-minute round to strengthen {weakest.lower()}, "
                "based on your lowest-rated skill."
            ),
            "focus_note": (
                f"Focus heavily on {weakest} and ask clear, step-by-step questions "
                "so the candidate can practice explaining it."
            ),
            "role_title": latest_role_title,
        }

    return {
        "interviews_this_month": interviews_this_month,
        "completed_this_month": completed_this_month,
        "in_progress_this_month": in_progress_this_month,
        "average_rating": average_rating,
        "best_score": round(best_score, 1) if best_score is not None else None,
        "best_role_title": best_role_title,
        "next_milestone": next_milestone,
        "score_trend": score_trend,
        "areas_to_improve": areas_to_improve,
        "recommended_next": recommended_next,
    }