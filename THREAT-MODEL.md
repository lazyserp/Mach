# Threat model: Mach AI
<!-- threat-model-format: 1 -->

## System
Mach AI is a multi-tenant AI voice-interview and proctoring platform for candidate practice (B2C) and recruiter hiring pipelines (B2B). It runs as a React/Vite SPA served via Cloudflare Workers Static Assets (`cloudflare/`) fronting a Python FastAPI backend container (`backend/`) backed by Cloudflare D1 (SQLite locally), Cloudflare R2 (local disk fallback) for proctor JPEG snapshots, and Google Gemini APIs (planner, live voice, decision scorer). Local scripts (`create_recruiter.py`) and docs do not ship to end users.

## Principals
- P1 Unauthenticated internet user: Anyone reaching public routes. Controls: HTTP headers, URL parameters (`interview_id`, `role_token`), registration/login credentials, public role application forms, uploaded resume files (PDF/DOCX/TXT), WebSocket audio/JSON frames, and client-side proctor telemetry/snapshots. Trusted for: nothing.
- P2 Authenticated candidate: A registered user with `role = "candidate"`. Controls: practice interview creation inputs (JD, resume, notes), resume uploads, WebSocket frames, and requests to own interview reports. Trusted for: managing only their own practice interviews.
- P3 Authenticated recruiter: A founder-provisioned user with `role = "recruiter"`. Controls: role definitions (JD, notes, difficulty, voice), direct interview creation, applicant review statuses, and reads of recruiter dossiers and proctor snapshots. Trusted for: managing only roles, interviews, and snapshots they created (`created_by_user_id`).
- P4 Operator / Cloudflare environment: Provisions secrets (`JWT_SECRET`, `GEMINI_API_KEY`, D1/R2 tokens) and recruiter accounts. Trusted for: secret integrity and infrastructure configuration.

## Assets
- A1 Recruiter hiring dossiers & candidate PII: Candidate names, emails, resumes, transcripts, scorecards, and camera verification snapshots (confidential per recruiter tenant).
- A2 Interview integrity & scoring authenticity: Accuracy of AI scorecards, proctor risk bands, and prevention of unauthorized retakes, prompt injection, or forged proctor states.
- A3 Recruiter tenant isolation & role authorization: Preventing candidates or other recruiters from reading/modifying another recruiter's roles, applicants, review statuses, or camera snapshots.
- A4 Paid Gemini API & Cloudflare R2/D1 quota: Preventing unauthenticated abuse, unbounded uploads, or runaway WebSocket/LLM spend.
- A5 Account sessions & credentials: Password hashes (`argon2`), `mach_access_token` JWT cookies, and `JWT_SECRET`.

## Wanted
- W1 Cross-tenant or cross-role read/write of recruiter interviews, scorecards, transcripts, review statuses, or proctor camera snapshots. Where: S1, S2, S4. Why: Direct confidentiality and tenant-isolation breach (assumed).
- W2 Authentication bypass, privilege escalation (`candidate` -> `recruiter`), or forged/tampered session cookies. Where: S1. Why: Full recruiter account takeover (assumed).
- W3 Unauthenticated abuse, overwrite, or replay of WebSocket interviews (`/ws/interview/{id}`) or public role endpoints (`/api/apply/{role_token}/*`). Where: S2, S3. Why: Corrupts hiring pipelines and drains paid Gemini/R2 quota (assumed).
- W4 Path traversal, arbitrary file read/write, or malicious file upload via resume parsing or proctor snapshot storage/retrieval. Where: S2, S4. Why: Server/storage compromise or cross-interview snapshot access (assumed).
- W5 Prompt injection via untrusted candidate resume/JD/speech causing score manipulation or unauthorized tool calls, or XSS via rendered transcripts/resumes/reports. Where: S3, S5. Why: Defeats interview scoring integrity or compromises recruiter sessions (assumed).

## Not wanted
- N1 Missing defense-in-depth HTTP headers when no exploitable boundary violation exists. Reason: Prioritize concrete boundary violations before first pilot (assumed). Source: Pilot scope.
- N2 Local development defaults (`COOKIE_SECURE=false`, SQLite fallback) when overridden in Cloudflare production (`cloudflare/src/index.ts`). Reason: Production sets `COOKIE_SECURE="true"` and D1/R2 env vars. Source: `cloudflare/src/index.ts`.

## Validation
- V1 Every finding must name the principal, concrete HTTP/WebSocket request or input path, source file and line numbers, bypassed or missing control, and affected asset/principal.
- V2 Static source trace is sufficient in unit review mode; no target code execution or live network probing against production.

## Surfaces
### S1 Auth & Session Management
- paths: `backend/app/api/auth.py`, `backend/app/core/security.py`, `backend/app/core/config.py`
- reached by: P1, P2, P3
- input: email, password, full_name, `mach_access_token` cookie
- invariants:
  - I1 Public `/api/auth/register` always assigns `role="candidate"`. Enforced: `backend/app/api/auth.py` `register`.
  - I2 Passwords are hashed with Argon2 and verified via `verify_password`. Enforced: `backend/app/core/security.py` `hash_password`, `verify_password`.
  - I3 Authenticated routes resolve identity strictly from signed JWT cookie `mach_access_token`. Enforced: `backend/app/api/auth.py` `get_current_user`.
- sinks: JWT signing/verification, cookie issuance, database user lookups.

### S2 REST API, Recruiter Pipeline & Resume/Snapshot Endpoints
- paths: `backend/app/api/routes.py`, `backend/app/schemas/interview.py`, `backend/app/services/resume_parser.py`, `backend/app/services/storage.py`
- reached by: P1, P2, P3
- input: JSON payloads, `interview_id`, `role_id`, `role_token`, `filename`, uploaded PDF/DOCX/TXT files
- invariants:
  - I4 Recruiter endpoints require `user["role"] == "recruiter"` and verify `record["created_by_user_id"] == user["id"]`. Enforced: `backend/app/api/routes.py` `get_interview_for_recruiter`, `get_proctor_snapshot_image`, `update_review_status_endpoint`.
  - I5 Snapshot filenames are validated against `^[a-zA-Z0-9_-]+\.jpg$` before R2 or local disk access. Enforced: `backend/app/services/storage.py` `_SAFE_FILENAME_RE`.
  - I6 Public `GET /api/interviews/{interview_id}` returns `transcript` and `scorecard` only when `mode == "practice"`. Enforced: `backend/app/api/routes.py` `get_interview`.
- sinks: D1/SQLite queries, R2/filesystem reads and writes, PDF/DOCX parsing (`pypdf`, `python-docx`), LLM plan generation.

### S3 Live WebSocket Interview, Gemini Pipeline & Proctor Scoring
- paths: `backend/app/services/live_bridge.py`, `backend/app/services/interviewer.py`, `backend/app/services/planner.py`, `backend/app/services/llm.py`, `backend/app/services/scorer.py`, `backend/app/services/proctor.py`, `backend/app/modes/**`
- reached by: P1, P2, P3
- input: WebSocket binary PCM audio, JSON control/telemetry messages (`end_call`, `integrity_event`, `proctor_snapshot`), untrusted JD/resume/speech text
- invariants:
  - I7 Snapshot data URLs are size-capped and verified for JPEG magic bytes (`FF D8`) before storage. Enforced: `backend/app/services/storage.py` `decode_jpeg_data_url`.
  - I8 Interview session duration is capped server-side by `time_keeper`. Enforced: `backend/app/services/live_bridge.py` `time_keeper`.
- sinks: Gemini Live WebSocket tool execution, Gemini structured JSON generation, R2/disk snapshot writes, D1/SQLite result persistence.

### S4 Database & Cloudflare Edge Proxy
- paths: `backend/app/db/database.py`, `backend/app/main.py`, `cloudflare/src/index.ts`, `cloudflare/wrangler.jsonc`
- reached by: P1, P2, P3
- input: All HTTP/WebSocket requests proxied through Cloudflare Worker to FastAPI container; SQL parameters to SQLite/D1
- invariants:
  - I9 Worker proxies `/api/*`, `/ws/*`, and `/health` to `MachBackendContainer` and sets `COOKIE_SECURE="true"`. Enforced: `cloudflare/src/index.ts` `fetch`, `MachBackendContainer`.
  - I10 SQL queries use parameterized `?` placeholders for user-supplied values. Enforced: `backend/app/db/database.py`.
- sinks: SQLite/D1 SQL execution, CORS middleware, container environment forwarding.

### S5 Frontend SPA & Client-Side Proctoring
- paths: `frontend/src/**`
- reached by: P1, P2, P3
- input: API JSON responses, WebSocket transcript/delta messages, camera MediaStream, URL route params
- invariants:
  - I11 Frontend renders untrusted strings (candidate names, transcripts, quotes) through React JSX text escaping rather than `dangerouslySetInnerHTML`. Enforced: `frontend/src/components/**`.
- sinks: DOM rendering, WebSocket messaging, `localStorage`/cookies, MediaPipe WASM/camera access.

## Global invariants
- G1 Secrets (`GEMINI_API_KEY`, `JWT_SECRET`, D1/R2 tokens) are loaded strictly from environment variables and never exposed in API responses. Enforced: `backend/app/core/config.py` `Settings`.
