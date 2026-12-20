import { useState, type CSSProperties } from 'react';
import { API_BASE } from '../lib/api';
import { downloadInterviewReportPdf } from '../lib/reportPdf';
import type {
  IntegrityEvent,
  ProctorReport,
  ProctorRiskBand,
  ProctorSnapshot,
  Scorecard,
  TranscriptTurn,
} from '../types/interview';

interface AnswerNote {
  section: string;
  question: string;
  summary: string;
}

interface ReportScreenProps {
  roleTitle: string;
  candidateName: string;
  isRecruiter: boolean;
  interviewType?: 'general' | 'technical' | 'ssb';
  scorecard: Scorecard | null;
  transcript: TranscriptTurn[];
  answerNotes?: AnswerNote[];
  integrityEvents?: IntegrityEvent[];
  proctorSnapshots?: ProctorSnapshot[];
  proctorReport?: ProctorReport | null;
  closingNote?: string | null;
  onBack: () => void;
}

// Renders 5 crisp horizontal rubric ticks with staggered left-to-right grow-in
function TickBar({ ratio }: { ratio: number }) {
  const filledCount = Math.round(Math.max(0, Math.min(1, ratio)) * 5);
  return (
    <div className="tick-bar" aria-label={`${filledCount} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={n <= filledCount ? 'tick filled' : 'tick'}
          style={{ '--tick-idx': n - 1 } as CSSProperties}
        />
      ))}
    </div>
  );
}

function formatLabel(value: string, isRecruiter: boolean, isSsb = false): string {
  if (isSsb) {
    if (value === 'strong_hire') return 'Recommended';
    if (value === 'hire') return 'High Potential';
    if (value === 'lean_no_hire') return 'Needs OLQ Prep';
    return 'Early Stage';
  }
  if (!isRecruiter) {
    if (value === 'strong_hire') return 'Interview Ready';
    if (value === 'hire') return 'Solid Readiness';
    if (value === 'lean_no_hire') return 'Needs Deeper Prep';
    return 'Early Practice';
  }

  if (value === 'strong_hire') return 'Strong Hire';
  if (value === 'hire') return 'Hire';
  if (value === 'lean_no_hire') return 'Lean No Hire';
  if (value === 'no_hire') return 'No Hire';
  return value.replace(/_/g, ' ');
}

function verdictLabel(verdict: string): string {
  if (verdict === 'verified') return 'Verified';
  if (verdict === 'partial') return 'Partial';
  return 'Unverified';
}

function riskBandLabel(band: ProctorRiskBand): string {
  if (band === 'likely') return 'Likely';
  if (band === 'possible') return 'Possible';
  return 'Unlikely';
}

function formatElapsed(sec?: number): string {
  if (typeof sec !== 'number' || Number.isNaN(sec) || sec < 0) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatFullTimestamp(iso?: string, fallbackSec?: number): string {
  if (iso) {
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      const datePart = d.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      const timePart = d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
      return `${datePart}, at ${timePart}`;
    }
  }
  return formatElapsed(fallbackSec);
}

function resolveSnapshotSrc(snap: ProctorSnapshot): string {
  if (snap.url) {
    return snap.url.startsWith('http') ? snap.url : `${API_BASE}${snap.url}`;
  }
  return snap.image_data_url || '';
}

function formatEventName(eventKey: string): string {
  const map: Record<string, string> = {
    multiple_faces: 'Multiple Faces Detected',
    face_absent: 'Face Left Camera Frame',
    gaze_away: 'Sustained Gaze Off-Screen',
    camera_covered: 'Camera Covered / Dark',
    camera_denied: 'Camera Unavailable',
    tab_hidden: 'Tab Switched',
    window_blur: 'Window Focus Lost',
    fullscreen_exit: 'Exited Fullscreen',
    clipboard_activity: 'Copy / Paste Activity',
    devtools_or_resize: 'DevTools / Viewport Resize',
    multi_monitor: 'Multi-Monitor Setup',
    response_latency_anomaly: 'Delayed Response Pattern',
  };
  return map[eventKey] || eventKey.replace(/_/g, ' ');
}

export default function ReportScreen({
  roleTitle,
  candidateName,
  isRecruiter,
  interviewType = 'general',
  scorecard,
  transcript,
  answerNotes = [],
  integrityEvents = [],
  proctorSnapshots = [],
  proctorReport,
  closingNote,
  onBack,
}: ReportScreenProps) {
  const [activeSnapshot, setActiveSnapshot] = useState<ProctorSnapshot | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const isSsb = interviewType === 'ssb';
  const score10 = scorecard ? scorecard.overall_score_10.toFixed(1) : '—';
  const confidencePct = scorecard ? Math.round(scorecard.recommendation_confidence * 100) : null;
  const concretePct = scorecard ? Math.round(scorecard.concrete_examples_prob * 100) : null;
  const evidence = scorecard?.evidence ?? null;
  const resolvedProctor = proctorReport ?? scorecard?.proctor_report ?? null;

  async function handleDownloadPdf() {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadInterviewReportPdf({
        roleTitle,
        candidateName,
        isRecruiter,
        interviewType,
        scorecard,
        transcript,
        answerNotes,
        integrityEvents,
        proctorReport: resolvedProctor,
        closingNote,
      });
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <div className="page-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="btn-ghost" onClick={onBack}>
            ← Back
          </button>
          <div className="topbar-divider" />
          <span className="brand">
            Mach<span className="brand-dot">.</span>
          </span>
          <div className="topbar-divider" />
          <span className="topbar-role">
            {candidateName || 'Candidate'} · {roleTitle}
          </span>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="btn-ghost"
            disabled={downloadingPdf}
            onClick={() => void handleDownloadPdf()}
          >
            {downloadingPdf ? 'Generating PDF...' : 'Download PDF'}
          </button>
          <span className="pill">
            {isSsb ? 'SSB OLQ Report' : isRecruiter ? 'Recruiter Dossier' : 'Practice Report'}
          </span>
        </div>
      </header>

      {/* 2-Column Editorial Layout */}
      <div className="report-layout">
        {/* Left Sticky Score Rail */}
        <aside className="report-rail enter-up" style={{ '--stagger': 0 } as CSSProperties}>
          <p className="section-label">Overall Score</p>

          <div>
            <span className="report-score-big">{score10}</span>
            <span className="report-score-denom">/ 10</span>
          </div>

          {scorecard && (
            <div style={{ marginTop: 14 }}>
              <span className="pill pill-accent">
                {formatLabel(scorecard.recommendation, isRecruiter, isSsb)}
                {confidencePct !== null ? ` · ${confidencePct}%` : ''}
              </span>
            </div>
          )}

          <p className="report-caveat">
            {isSsb
              ? 'Simulated SSB OLQ debrief based on your PIQ consistency, rapid-fire recall, and composure under pressure.'
              : isRecruiter
                ? 'AI decision support only. Always combine with human review before making hiring decisions.'
                : 'Practice readiness estimate based on technical depth, specifics, and clarity.'}
          </p>

          {/* Rubric Criteria with 5-Tick Bars */}
          {scorecard && scorecard.rubric_scores.length > 0 && (
            <div className="report-block">
              <p className="section-label">{isSsb ? 'OLQ Breakdown' : 'Rubric Breakdown'}</p>
              {scorecard.rubric_scores.map((item, idx) => {
                const ratio = item.max_score > 0 ? item.score / item.max_score : 0;
                return (
                  <div key={idx} className="rubric-item">
                    <div className="rubric-head">
                      <span>{item.criterion}</span>
                      <span className="mono" style={{ color: 'var(--muted)' }}>
                        {item.score.toFixed(1)}/{item.max_score}
                      </span>
                    </div>
                    <TickBar ratio={ratio} />
                  </div>
                );
              })}
            </div>
          )}

          {/* Dotted Mono Session Metadata */}
          <div className="report-block">
            <p className="section-label">Session Telemetry</p>

            {concretePct !== null && (
              <div className="meta-row">
                <span className="meta-label">Concrete Specifics</span>
                <span className="meta-dots" />
                <span className="meta-value">{concretePct}%</span>
              </div>
            )}

            <div className="meta-row">
              <span className="meta-label">Transcript Turns</span>
              <span className="meta-dots" />
              <span className="meta-value">{transcript.length}</span>
            </div>

            {isRecruiter && resolvedProctor && (
              <div className="meta-row">
                <span className="meta-label">Proctor Risk</span>
                <span className="meta-dots" />
                <span className={`meta-value proctor-text-${resolvedProctor.risk_band}`}>
                  {riskBandLabel(resolvedProctor.risk_band)} ({resolvedProctor.overall_score}/100)
                </span>
              </div>
            )}

            {isRecruiter && (
              <div className="meta-row">
                <span className="meta-label">Integrity Signals</span>
                <span className="meta-dots" />
                <span className="meta-value">{integrityEvents.length}</span>
              </div>
            )}

            {isRecruiter && proctorSnapshots.length > 0 && (
              <div className="meta-row">
                <span className="meta-label">Camera Snapshots</span>
                <span className="meta-dots" />
                <span className="meta-value">{proctorSnapshots.length}</span>
              </div>
            )}

            {scorecard?.model && (
              <div className="meta-row">
                <span className="meta-label">Scorer</span>
                <span className="meta-dots" />
                <span className="meta-value">{scorecard.model}</span>
              </div>
            )}
          </div>
        </aside>

        {/* Right Evidence Column */}
        <main className="report-main enter-up" style={{ '--stagger': 1 } as CSSProperties}>
          {!scorecard && (
            <div className="report-section">
              <p className="section-label">Status</p>
              <p className="subtitle">
                No scorecard is available yet. Complete at least one spoken exchange for Mach to evaluate the interview.
              </p>
            </div>
          )}

          {evidence?.executive_summary && (
            <section className="report-section">
              <p className="section-label">Executive Summary</p>
              <p className="dossier-summary">{evidence.executive_summary}</p>
            </section>
          )}

          {evidence && (evidence.strengths.length > 0 || evidence.gaps.length > 0) && (
            <section className="report-section">
              <p className="section-label">Evidence-Backed Signal</p>
              <div className="evidence-grid">
                {evidence.strengths.length > 0 && (
                  <div className="evidence-col">
                    <div className="evidence-col-title strength">Strengths</div>
                    {evidence.strengths.map((item, idx) => (
                      <div key={idx} className="evidence-item">
                        <p className="evidence-point">{item.point}</p>
                        {item.quote && (
                          <blockquote className="evidence-quote">“{item.quote}”</blockquote>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {evidence.gaps.length > 0 && (
                  <div className="evidence-col">
                    <div className="evidence-col-title gap">Gaps &amp; Risks</div>
                    {evidence.gaps.map((item, idx) => (
                      <div key={idx} className="evidence-item">
                        <p className="evidence-point">{item.point}</p>
                        {item.quote && (
                          <blockquote className="evidence-quote">“{item.quote}”</blockquote>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {evidence && evidence.consistency_checks.length > 0 && (
            <section className="report-section">
              <p className="section-label">
                {isSsb ? 'PIQ-vs-Interview Consistency' : 'Resume-vs-Interview Consistency'}
              </p>
              <div className="consistency-list">
                {evidence.consistency_checks.map((item, idx) => (
                  <div key={idx} className="consistency-row">
                    <div className="consistency-head">
                      <span className="consistency-claim">{item.claim}</span>
                      <span className={`pill verdict-${item.verdict}`}>
                        {verdictLabel(item.verdict)}
                      </span>
                    </div>
                    <p className="note-summary">{item.evidence}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Mach Proctor · 4-Pillar Integrity Analysis (Recruiter Only) */}
          {isRecruiter && (resolvedProctor || integrityEvents.length > 0 || proctorSnapshots.length > 0) && (
            <section className="report-section">
              <div className="proctor-header">
                <div>
                  <p className="section-label" style={{ marginBottom: 6 }}>
                    Mach Proctor · Session Integrity
                  </p>
                  <p className="subtitle" style={{ margin: 0 }}>
                    {resolvedProctor?.summary ||
                      'Automated camera, gaze, answer authenticity, and browser telemetry for human review.'}
                  </p>
                </div>

                {resolvedProctor && (
                  <div className={`proctor-summary-badge band-${resolvedProctor.risk_band}`}>
                    <span className="proctor-summary-label">
                      Outside Assistance: {riskBandLabel(resolvedProctor.risk_band)}
                    </span>
                    <span className="proctor-summary-score mono">
                      {resolvedProctor.overall_score}/100
                    </span>
                  </div>
                )}
              </div>

              {/* 4 Signal Pillar Cards */}
              {resolvedProctor && resolvedProctor.signals.length > 0 && (
                <div className="proctor-signal-grid">
                  {resolvedProctor.signals.map((sig) => (
                    <div key={sig.key} className="proctor-signal-card">
                      <div className="proctor-signal-top">
                        <span className="proctor-signal-name">{sig.label}</span>
                        <span className={`proctor-band-pill band-${sig.band}`}>
                          {riskBandLabel(sig.band)} · {sig.score}
                        </span>
                      </div>
                      <div className="proctor-bar-track" aria-hidden="true">
                        <div
                          className={`proctor-bar-fill band-${sig.band}`}
                          style={{ width: `${Math.max(4, sig.score)}%` }}
                        />
                      </div>
                      <p className="proctor-signal-reason">{sig.reason}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Camera Verification Snapshots */}
              {proctorSnapshots.length > 0 && (
                <div className="proctor-subblock">
                  <p className="proctor-sublabel">
                    Camera Verification Frames ({proctorSnapshots.length})
                  </p>
                  <div className="snapshot-grid">
                    {proctorSnapshots.map((snap, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={snap.flagged ? 'snapshot-card flagged' : 'snapshot-card'}
                        onClick={() => setActiveSnapshot(snap)}
                      >
                        <img
                          src={resolveSnapshotSrc(snap)}
                          alt={snap.reason}
                          className="snapshot-img"
                          loading="lazy"
                        />
                        <div className="snapshot-meta">
                          <span className="snapshot-timestamp">
                            {formatFullTimestamp(snap.timestamp, snap.elapsed_sec)}
                          </span>
                          {snap.flagged && <span className="snapshot-flag-tag">Flagged</span>}
                        </div>
                        <span className="snapshot-caption">{snap.reason}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Timestamped Integrity Event Log */}
              {integrityEvents.length > 0 && (
                <div className="proctor-subblock">
                  <p className="proctor-sublabel">
                    Flagged Events Timeline ({integrityEvents.length})
                  </p>
                  <div className="integrity-timeline">
                    {integrityEvents.map((ev, idx) => (
                      <div key={idx} className="integrity-row">
                        <span className={`integrity-sev sev-${ev.severity || 'medium'}`}>
                          {ev.severity || 'medium'}
                        </span>
                        <div className="integrity-body">
                          <div className="integrity-event-head">
                            <span className="integrity-event-title">
                              {formatEventName(ev.event)}
                            </span>
                            <span className="integrity-time">
                              {formatFullTimestamp(ev.timestamp, ev.elapsed_sec)}
                            </span>
                          </div>
                          {ev.detail && <div className="integrity-event-detail">{ev.detail}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="report-caveat" style={{ marginTop: 14 }}>
                Proctoring signals assist human review and can include false positives (OS
                notifications, lighting changes, or dual monitors). Never auto-reject on automated
                signals alone.
              </p>
            </section>
          )}

          {evidence && evidence.suggested_followups.length > 0 && (
            <section className="report-section">
              <p className="section-label">
                {isSsb
                  ? 'Top Actionable Fixes for Next SSB'
                  : isRecruiter
                    ? 'Suggested Round-2 Follow-Ups'
                    : 'Recommended Prep Focus'}
              </p>
              <ol className="followup-list">
                {evidence.suggested_followups.map((q, idx) => (
                  <li key={idx}>{q}</li>
                ))}
              </ol>
            </section>
          )}

          {closingNote && (
            <section className="report-section">
              <p className="section-label">Interviewer Summary</p>
              <p className="turn-text">{closingNote}</p>
            </section>
          )}

          {/* Question-by-Question Notes (Recruiter View) */}
          {isRecruiter && answerNotes.length > 0 && (
            <section className="report-section">
              <p className="section-label">Question-by-Question Notes</p>
              {answerNotes.map((note, idx) => (
                <div key={idx} className="note-row">
                  <span className="pill">{note.section}</span>
                  <div className="note-question">{note.question}</div>
                  <p className="note-summary">{note.summary}</p>
                </div>
              ))}
            </section>
          )}

          {/* Full Verbatim Transcript */}
          <section className="report-section">
            <p className="section-label">Verbatim Transcript</p>
            {transcript.length === 0 ? (
              <p className="subtitle">No transcript turns recorded.</p>
            ) : (
              <div>
                {transcript.map((turn, idx) => (
                  <div key={idx} className="transcript-turn">
                    <div
                      className={
                        turn.speaker === 'mach' ? 'speaker-tag mach' : 'speaker-tag candidate'
                      }
                    >
                      {turn.speaker === 'mach' ? 'Mach' : candidateName || 'Candidate'}
                    </div>
                    <p className="turn-text">{turn.text}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Snapshot Lightbox Modal */}
      {activeSnapshot && (
        <div
          className="snapshot-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveSnapshot(null)}
        >
          <div className="snapshot-modal" onClick={(e) => e.stopPropagation()}>
            <img
              src={resolveSnapshotSrc(activeSnapshot)}
              alt={activeSnapshot.reason}
              className="snapshot-modal-img"
            />
            <div className="snapshot-modal-footer">
              <div>
                <div className="snapshot-modal-reason">{activeSnapshot.reason}</div>
                <div className="snapshot-modal-time">
                  {formatFullTimestamp(activeSnapshot.timestamp, activeSnapshot.elapsed_sec)}
                </div>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setActiveSnapshot(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
