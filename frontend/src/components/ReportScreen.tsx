import type { CSSProperties } from 'react';
import type { Scorecard, TranscriptTurn } from '../types/interview';

interface AnswerNote {
  section: string;
  question: string;
  summary: string;
}

interface IntegrityEvent {
  event: string;
  detail: string;
  timestamp: string;
}

interface ReportScreenProps {
  roleTitle: string;
  candidateName: string;
  isRecruiter: boolean;
  scorecard: Scorecard | null;
  transcript: TranscriptTurn[];
  answerNotes?: AnswerNote[];
  integrityEvents?: IntegrityEvent[];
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

function formatLabel(value: string, isRecruiter: boolean): string {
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

export default function ReportScreen({
  roleTitle,
  candidateName,
  isRecruiter,
  scorecard,
  transcript,
  answerNotes = [],
  integrityEvents = [],
  closingNote,
  onBack,
}: ReportScreenProps) {
  const score10 = scorecard ? scorecard.overall_score_10.toFixed(1) : '—';
  const confidencePct = scorecard ? Math.round(scorecard.recommendation_confidence * 100) : null;
  const concretePct = scorecard ? Math.round(scorecard.concrete_examples_prob * 100) : null;
  const evidence = scorecard?.evidence ?? null;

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
          <span className="pill">{isRecruiter ? 'Recruiter Dossier' : 'Practice Report'}</span>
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
                {formatLabel(scorecard.recommendation, isRecruiter)}
                {confidencePct !== null ? ` · ${confidencePct}%` : ''}
              </span>
            </div>
          )}

          <p className="report-caveat">
            {isRecruiter
              ? 'AI decision support only. Always combine with human review before making hiring decisions.'
              : 'Practice readiness estimate based on technical depth, specifics, and clarity.'}
          </p>

          {/* Rubric Criteria with 5-Tick Brass Bars */}
          {scorecard && scorecard.rubric_scores.length > 0 && (
            <div className="report-block">
              <p className="section-label">Rubric Breakdown</p>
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

            {isRecruiter && (
              <div className="meta-row">
                <span className="meta-label">Integrity Signals</span>
                <span className="meta-dots" />
                <span className="meta-value">{integrityEvents.length}</span>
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
              <p className="section-label">Resume-vs-Interview Consistency</p>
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

          {evidence && evidence.suggested_followups.length > 0 && (
            <section className="report-section">
              <p className="section-label">
                {isRecruiter ? 'Suggested Round-2 Follow-Ups' : 'Recommended Prep Focus'}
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

          {/* Integrity Timeline (Recruiter Only, Non-Punitive) */}
          {isRecruiter && integrityEvents.length > 0 && (
            <section className="report-section">
              <p className="section-label">Integrity Signals (For Human Review Only)</p>
              <p className="subtitle" style={{ marginBottom: 14 }}>
                Browser signals can have false positives (notifications, dual monitors). Never auto-reject on signals alone.
              </p>
              {integrityEvents.map((ev, idx) => (
                <div key={idx} className="meta-row">
                  <span className="meta-label">{ev.event}</span>
                  <span className="meta-dots" />
                  <span className="meta-value">{ev.detail || ev.timestamp}</span>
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
    </div>
  );
}
