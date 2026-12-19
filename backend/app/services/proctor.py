from typing import Any

# Risk bands inspired by Alex Proctor (0-39 Unlikely, 40-75 Possible, 76-100 Likely)
def _band_for_score(score: int) -> str:
    if score >= 76:
        return "likely"
    if score >= 40:
        return "possible"
    return "unlikely"


def _clamp_100(value: float) -> int:
    return max(0, min(100, int(round(value))))


def build_proctor_report(
    integrity_events: list[dict[str, Any]] | None = None,
    proctor_snapshots: list[dict[str, Any]] | None = None,
    transcript: list[dict[str, Any]] | None = None,
    scripted_answer_likelihood: float | None = None,
    scripted_answer_reason: str = "",
) -> dict[str, Any]:
    """
    Compute a 4-pillar Mach Proctor integrity assessment (0-100) from browser,
    camera/vision, and conversational telemetry.

    Pillars:
      1. another_person        - Multiple faces or off-camera assistance signals
      2. candidate_behavior    - Gaze away, face absent, camera covered
      3. answer_authenticity   - AI-copilot latency patterns, scripted phrasing, clipboard/DevTools
      4. environment_integrity - Tab switches, window blur, fullscreen exits, multi-monitor
    """
    events = integrity_events or []
    snapshots = proctor_snapshots or []

    # Bucket counts by event type
    counts: dict[str, int] = {}
    for ev in events:
        etype = str(ev.get("event") or "unknown").strip().lower()
        counts[etype] = counts.get(etype, 0) + 1

    # 1. Another Person
    multi_face_count = counts.get("multiple_faces", 0)
    another_person_score = _clamp_100(multi_face_count * 42)
    if multi_face_count == 0:
        another_person_reason = "Only the candidate was detected on camera throughout the session."
    elif multi_face_count == 1:
        another_person_reason = "A second face briefly appeared in the camera frame once."
    else:
        another_person_reason = (
            f"Multiple faces were detected in the camera frame {multi_face_count} times."
        )

    # 2. Candidate Behavior (Camera & Gaze)
    face_absent_count = counts.get("face_absent", 0)
    gaze_away_count = counts.get("gaze_away", 0)
    camera_covered_count = counts.get("camera_covered", 0)
    camera_denied_count = counts.get("camera_denied", 0)

    behavior_raw = (
        camera_denied_count * 55
        + camera_covered_count * 38
        + face_absent_count * 22
        + gaze_away_count * 14
    )
    behavior_score = _clamp_100(behavior_raw)
    behavior_notes: list[str] = []
    if camera_denied_count:
        behavior_notes.append("camera access was unavailable")
    if camera_covered_count:
        behavior_notes.append(f"camera appeared covered/dark {camera_covered_count}x")
    if face_absent_count:
        behavior_notes.append(f"face left frame {face_absent_count}x")
    if gaze_away_count:
        behavior_notes.append(f"sustained gaze away from screen {gaze_away_count}x")

    if not behavior_notes:
        behavior_reason = "Candidate remained centered on camera with natural eye contact."
    else:
        behavior_reason = "Observed: " + "; ".join(behavior_notes) + "."

    # 3. Answer Authenticity (AI Copilot / Scripted Signals + Clipboard/DevTools)
    latency_anomaly_count = counts.get("response_latency_anomaly", 0)
    clipboard_count = counts.get("clipboard_activity", 0)
    devtools_count = counts.get("devtools_or_resize", 0)

    llm_scripted_pct = 0.0
    if scripted_answer_likelihood is not None:
        llm_scripted_pct = max(0.0, min(1.0, float(scripted_answer_likelihood))) * 100.0

    telemetry_auth_score = (
        latency_anomaly_count * 18
        + clipboard_count * 26
        + devtools_count * 32
    )
    # Blend deterministic telemetry with LLM scripted-answer signal (weighted)
    auth_score = _clamp_100(max(telemetry_auth_score, llm_scripted_pct * 0.75 + telemetry_auth_score * 0.5))

    auth_notes: list[str] = []
    if clipboard_count:
        auth_notes.append(f"copy/paste activity ({clipboard_count}x)")
    if devtools_count:
        auth_notes.append(f"DevTools or abnormal viewport resize ({devtools_count}x)")
    if latency_anomaly_count:
        auth_notes.append(f"repeated delayed-then-rapid responses ({latency_anomaly_count}x)")
    if scripted_answer_reason and llm_scripted_pct >= 35:
        auth_notes.append(scripted_answer_reason.strip().rstrip("."))

    if not auth_notes:
        auth_reason = "Responses sounded conversational with natural pacing and no copilot tells."
    else:
        auth_reason = "Signals noted: " + "; ".join(auth_notes) + "."

    # 4. Environment & Session Integrity
    tab_hidden_count = counts.get("tab_hidden", 0)
    window_blur_count = counts.get("window_blur", 0)
    fullscreen_exit_count = counts.get("fullscreen_exit", 0)
    multi_monitor_count = counts.get("multi_monitor", 0)

    env_raw = (
        tab_hidden_count * 24
        + fullscreen_exit_count * 20
        + window_blur_count * 12
        + (12 if multi_monitor_count > 0 else 0)
    )
    env_score = _clamp_100(env_raw)
    env_notes: list[str] = []
    if tab_hidden_count:
        env_notes.append(f"switched browser tab {tab_hidden_count}x")
    if fullscreen_exit_count:
        env_notes.append(f"exited fullscreen {fullscreen_exit_count}x")
    if window_blur_count:
        env_notes.append(f"window lost focus {window_blur_count}x")
    if multi_monitor_count:
        env_notes.append("extended multi-monitor setup detected")

    if not env_notes:
        env_reason = "Candidate stayed in the fullscreen interview tab with no focus switches."
    else:
        env_reason = "Session telemetry: " + "; ".join(env_notes) + "."

    signals = [
        {
            "key": "another_person",
            "label": "Another Person",
            "score": another_person_score,
            "band": _band_for_score(another_person_score),
            "reason": another_person_reason,
            "event_count": multi_face_count,
        },
        {
            "key": "candidate_behavior",
            "label": "Candidate Behavior",
            "score": behavior_score,
            "band": _band_for_score(behavior_score),
            "reason": behavior_reason,
            "event_count": face_absent_count + gaze_away_count + camera_covered_count + camera_denied_count,
        },
        {
            "key": "answer_authenticity",
            "label": "Answer Authenticity",
            "score": auth_score,
            "band": _band_for_score(auth_score),
            "reason": auth_reason,
            "event_count": latency_anomaly_count + clipboard_count + devtools_count,
        },
        {
            "key": "environment_integrity",
            "label": "Tab & Environment",
            "score": env_score,
            "band": _band_for_score(env_score),
            "reason": env_reason,
            "event_count": tab_hidden_count + window_blur_count + fullscreen_exit_count + multi_monitor_count,
        },
    ]

    # Overall score is led by the highest pillar plus a boost from secondary pillars
    # so a real violation (e.g. multiple faces + tab switch) is never diluted below its peak signal.
    sorted_scores = sorted((s["score"] for s in signals), reverse=True)
    overall_score = _clamp_100(
        sorted_scores[0]
        + (sorted_scores[1] if len(sorted_scores) > 1 else 0) * 0.25
        + (sorted_scores[2] if len(sorted_scores) > 2 else 0) * 0.10
    )
    overall_band = _band_for_score(overall_score)

    if overall_band == "unlikely":
        summary = "No significant evidence of outside assistance. Session integrity looks clean."
    elif overall_band == "possible":
        summary = (
            "Mild integrity triggers were detected during the interview. "
            "Review the flagged timeline moments and snapshots below before deciding."
        )
    else:
        summary = (
            "Strong integrity signals indicate potential outside assistance. "
            "Manual human review of the flagged moments and camera snapshots is recommended."
        )

    return {
        "overall_score": overall_score,
        "risk_band": overall_band,
        "summary": summary,
        "total_events": len(events),
        "snapshot_count": len(snapshots),
        "signals": signals,
    }
