import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getCandidateInsights, listMyInterviews } from '../lib/api';
import type {
  CandidateInsights,
  CreateInterviewResponse,
  InterviewSummary,
  User,
} from '../types/interview';
import SegmentedControl from './SegmentedControl';
import SetupScreen from './SetupScreen';

interface CandidateDashboardProps {
  user: User;
  activeTab: 'practice' | 'reports' | 'new';
  onStartPractice: (res: CreateInterviewResponse, candidateName: string) => void;
  onOpenReport: (interviewId: string) => void;
  onLogout: () => void;
}

const CANDIDATE_TABS = [
  { value: 'practice' as const, label: 'Practice' },
  { value: 'reports' as const, label: 'Reports' },
];

function MiniScoreRing({ score10 }: { score10: number | null }) {
  const gradId = useId();
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const clamped = score10 === null ? 0 : Math.max(0, Math.min(10, score10));
  const progress = clamped / 10;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div
      className="cand-ring"
      aria-label={score10 !== null ? `Score ${score10.toFixed(1)} out of 10` : 'Not scored'}
    >
      <svg viewBox="0 0 40 40">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6B1030" />
            <stop offset="100%" stopColor="#B81D4D" />
          </linearGradient>
        </defs>
        <circle className="cand-ring-track" cx="20" cy="20" r={radius} />
        {score10 !== null && (
          <circle
            className="cand-ring-fill"
            cx="20"
            cy="20"
            r={radius}
            stroke={`url(#${gradId})`}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        )}
      </svg>
    </div>
  );
}

function ScoreSparkline({ points }: { points: number[] }) {
  if (points.length < 2) {
    return (
      <svg className="cand-sparkline" viewBox="0 0 120 26" aria-hidden="true">
        <line
          x1="2"
          y1="18"
          x2="118"
          y2="18"
          stroke="rgba(158, 25, 61, 0.25)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points.map((val, idx) => {
    const x = 3 + (idx / (points.length - 1)) * 114;
    const y = 22 - ((val - min) / span) * 16;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg className="cand-sparkline" viewBox="0 0 120 26" aria-hidden="true">
      <polyline
        fill="none"
        stroke="#B81D4D"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function extractTopicLabel(title: string): string {
  const cleaned = title
    .replace(/\b(screening|screen|interview|role|practice|associate|senior|junior)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const words = (cleaned || title).split(' ').slice(0, 2).join(' ');
  return words || 'General';
}

function shortenSkillLabel(raw: string): string {
  // If formatted as "Short Title: Long explanation...", keep only the short title
  let text = raw.includes(':') ? raw.split(':')[0] : raw;
  // Strip parenthetical lists and trailing clauses
  text = text
    .replace(/\([^)]*\)/g, '')
    .replace(/^(accuracy on|ability to explain|ability to|demonstrates ability to|depth of|understanding of)\s+/i, '')
    .replace(/\s+(and their|clearly without|without)\b.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) text = raw.trim();
  text = text.charAt(0).toUpperCase() + text.slice(1);

  // Keep it a crisp one-liner (max ~40 chars on word boundary)
  if (text.length > 40) {
    const cut = text.slice(0, 40).replace(/\s+\S*$/, '').trim();
    text = cut || text.slice(0, 40).trim();
  }
  return text.replace(/[.,;:\-–]+$/, '');
}

export default function CandidateDashboard({
  user,
  activeTab,
  onStartPractice,
  onOpenReport,
  onLogout,
}: CandidateDashboardProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const tab = activeTab;
  const routeFocusNote =
    ((location.state as { focusNote?: string } | null)?.focusNote ?? '');

  const [interviews, setInterviews] = useState<InterviewSummary[]>([]);
  const [insights, setInsights] = useState<CandidateInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [topicFilter, setTopicFilter] = useState<string>('All');
  const [showAll, setShowAll] = useState(false);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [rows, insightData] = await Promise.all([
        listMyInterviews(),
        getCandidateInsights(),
      ]);
      setInterviews(rows);
      setInsights(insightData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load your dashboard');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const firstName = user.full_name?.trim().split(/\s+/)[0] || 'there';
  const initial = (user.full_name?.trim()[0] || user.email[0] || 'U').toUpperCase();

  const completedRows = useMemo(
    () => interviews.filter((r) => r.status === 'completed'),
    [interviews],
  );

  // Derive up to 2 most frequent topic pills from candidate's actual interview titles
  const topicPills = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of interviews) {
      const label = extractTopicLabel(item.role_title);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([label]) => label);
    return ['All', ...top];
  }, [interviews]);

  const baseRows = tab === 'reports' ? completedRows : interviews;
  const filteredRows = useMemo(() => {
    if (topicFilter === 'All') return baseRows;
    return baseRows.filter((item) => extractTopicLabel(item.role_title) === topicFilter);
  }, [baseRows, topicFilter]);

  const visibleRows = showAll || tab === 'reports' ? filteredRows : filteredRows.slice(0, 4);

  function openNewPractice(focusNote = '') {
    navigate('/candidate/new', { state: focusNote ? { focusNote } : undefined });
  }

  function handleCreatedPractice(res: CreateInterviewResponse, candidateName: string) {
    onStartPractice(res, candidateName);
  }

  const focusHint =
    (insights?.areas_to_improve?.[0]?.criterion
      ? shortenSkillLabel(insights.areas_to_improve[0].criterion)
      : null) || (interviews[0]?.role_title ? interviews[0].role_title : null);

  return (
    <div className="page-shell">
      {/* Candidate Shell Header with Pill Switcher */}
      <header className="cand-topbar">
        <div className="cand-topbar-inner">
          <div className="brand">
            Mach<span className="brand-dot">.</span>
          </div>

          <nav className="cand-nav-pill" aria-label="Candidate navigation">
            <SegmentedControl
              options={CANDIDATE_TABS}
              value={tab === 'reports' ? 'reports' : 'practice'}
              onChange={(next) => {
                setShowAll(false);
                navigate(next === 'reports' ? '/candidate/reports' : '/candidate');
              }}
              variant="dark"
              ariaLabel="Candidate workspace views"
            />
          </nav>

          <div className="nav-right">
            <div className="cand-avatar-solid" title={user.full_name}>
              {initial}
            </div>
            <button type="button" className="btn-ghost" onClick={onLogout}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="container container-recruiter">
        {tab === 'new' ? (
          <div key="candidate-new" className="stage-swap">
            <SetupScreen
              role="candidate"
              defaultName={user.full_name}
              initialNotes={routeFocusNote}
              onCreated={handleCreatedPractice}
              onCancel={() => navigate('/candidate')}
            />
          </div>
        ) : (
          <div key={tab} className="stage-swap">
            {/* Hero Greeting Row */}
            <div className="cand-hero enter-up" style={{ '--stagger': 0 } as CSSProperties}>
              <div>
                <p className="cand-eyebrow">Welcome back, {firstName}</p>
                <h1 className="cand-headline">Sharpen your depth.</h1>
                <p className="cand-sub">
                  {insights && insights.interviews_this_month > 0 ? (
                    <>
                      You have run {insights.interviews_this_month} practice{' '}
                      {insights.interviews_this_month === 1 ? 'interview' : 'interviews'} this
                      month.
                      {focusHint ? ` Your focus right now: ${focusHint}.` : ''}
                    </>
                  ) : (
                    'Start your first practice interview to unlock live scores, trends, and skill insights.'
                  )}
                </p>
              </div>

              <button
                type="button"
                className="btn-plum"
                onClick={() => openNewPractice()}
              >
                <span>+ New practice</span>
              </button>
            </div>

            {error && <p className="error-text">{error}</p>}

            {/* 4-Card KPI Strip */}
            <div className="cand-kpi-grid enter-up" style={{ '--stagger': 1 } as CSSProperties}>
              <div className="cand-kpi-card">
                <span className="cand-kpi-label">Interviews this month</span>
                <div className="cand-kpi-value">{insights?.interviews_this_month ?? 0}</div>
                <span className="cand-kpi-sub">
                  {insights?.completed_this_month ?? 0} completed ·{' '}
                  {insights?.in_progress_this_month ?? 0} in progress
                </span>
              </div>

              <div className="cand-kpi-card">
                <span className="cand-kpi-label">Average rating</span>
                <div className="cand-kpi-value">
                  {insights?.average_rating !== null && insights?.average_rating !== undefined
                    ? insights.average_rating.toFixed(1)
                    : '—'}
                  <span className="cand-kpi-denom"> / 10</span>
                </div>
                <ScoreSparkline points={insights?.score_trend ?? []} />
              </div>

              <div className="cand-kpi-card">
                <span className="cand-kpi-label">Best score</span>
                <div className="cand-kpi-value">
                  {insights?.best_score !== null && insights?.best_score !== undefined
                    ? insights.best_score.toFixed(1)
                    : '—'}
                  <span className="cand-kpi-denom"> / 10</span>
                </div>
                <span className="cand-kpi-sub cand-truncate">
                  {insights?.best_role_title || 'Complete a scored run'}
                </span>
              </div>

              <div className="cand-kpi-card">
                <span className="cand-kpi-label">Next milestone</span>
                <div className="cand-kpi-value">
                  {(insights?.next_milestone ?? 3.0).toFixed(1)}
                  <span className="cand-kpi-denom"> / 10</span>
                </div>
                <span className="cand-kpi-sub">
                  Average rating target for your next tier
                </span>
              </div>
            </div>

            {/* 2-Column Main Area */}
            <div className="cand-main-grid enter-up" style={{ '--stagger': 2 } as CSSProperties}>
              {/* Left: Recent Interviews Card */}
              <section className="cand-panel">
                <div className="cand-panel-head">
                  <h2 className="cand-panel-title">
                    {tab === 'reports' ? 'Completed reports' : 'Recent interviews'}
                  </h2>

                  {topicPills.length > 1 && (
                    <div className="cand-filter-pills" role="group" aria-label="Filter by topic">
                      {topicPills.map((pill) => (
                        <button
                          key={pill}
                          type="button"
                          className={
                            topicFilter === pill ? 'cand-filter-pill active' : 'cand-filter-pill'
                          }
                          onClick={() => {
                            setTopicFilter(pill);
                            setShowAll(false);
                          }}
                        >
                          {pill}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {loading ? (
                  <div className="cand-empty-inline">Loading your interviews...</div>
                ) : visibleRows.length === 0 ? (
                  <div className="cand-empty-inline">
                    <p style={{ marginBottom: 14 }}>
                      {tab === 'reports'
                        ? 'Complete a practice interview to unlock your first report.'
                        : 'No practice interviews yet. Start one to see your progress here.'}
                    </p>
                    <button
                      type="button"
                      className="btn-plum"
                      onClick={() => openNewPractice()}
                    >
                      <span>Start first practice →</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="cand-interview-list">
                      {visibleRows.map((item) => (
                        <div key={item.id} className="cand-interview-row">
                          <div className="cand-interview-left">
                            <MiniScoreRing score10={item.overall_score_10} />
                            <div className="cand-interview-info">
                              <div className="cand-interview-title">{item.role_title}</div>
                              <div className="cand-interview-meta">
                                {formatShortDate(item.created_at)} ·{' '}
                                {item.status === 'completed' ? 'Completed' : 'In progress'} ·{' '}
                                {item.overall_score_10 !== null
                                  ? `Score ${item.overall_score_10.toFixed(1)}`
                                  : 'Not scored'}
                              </div>
                            </div>
                          </div>

                          {item.status === 'completed' ? (
                            <button
                              type="button"
                              className="btn-ghost cand-report-btn"
                              onClick={() => onOpenReport(item.id)}
                            >
                              View report →
                            </button>
                          ) : (
                            <span className="pill">{item.status}</span>
                          )}
                        </div>
                      ))}
                    </div>

                    {tab !== 'reports' && filteredRows.length > 4 && (
                      <div className="cand-panel-footer">
                        <button
                          type="button"
                          className="cand-show-all-btn"
                          onClick={() => setShowAll((prev) => !prev)}
                        >
                          {showAll
                            ? 'Show fewer'
                            : `Show all ${filteredRows.length} interviews`}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </section>

              {/* Right: Areas to Improve + Recommended Next */}
              <aside className="cand-side-stack">
                <section className="cand-panel">
                  <div className="cand-side-head">
                    <h2 className="cand-panel-title">Areas to improve</h2>
                    <p className="cand-side-sub">
                      Weakest skills across your recent interviews.
                    </p>
                  </div>

                  {!insights || insights.areas_to_improve.length === 0 ? (
                    <div className="cand-empty-side">
                      Complete a scored practice interview to see your skill breakdown here.
                    </div>
                  ) : (
                    <div className="cand-skills-list">
                      {insights.areas_to_improve.map((skill) => {
                        const pct = Math.max(4, Math.min(100, (skill.avg_score_10 / 10) * 100));
                        const shortLabel = shortenSkillLabel(skill.criterion);
                        return (
                          <div key={skill.criterion} className="cand-skill-item">
                            <div className="cand-skill-top">
                              <span className="cand-skill-name" title={skill.criterion}>
                                {shortLabel}
                              </span>
                              <span className="cand-skill-score mono">
                                {skill.avg_score_10.toFixed(1)}
                              </span>
                            </div>
                            <div className="cand-skill-track">
                              <div className="cand-skill-fill" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="cand-recommend-card">
                  <span className="cand-recommend-eyebrow">Recommended next</span>
                  {insights?.recommended_next ? (
                    <>
                      <h3 className="cand-recommend-title">
                        {insights.areas_to_improve[0]
                          ? `Focus: ${shortenSkillLabel(insights.areas_to_improve[0].criterion)}`
                          : insights.recommended_next.title}
                      </h3>
                      <p className="cand-recommend-sub">
                        {insights.areas_to_improve[0]
                          ? `A focused 10-minute round on ${shortenSkillLabel(insights.areas_to_improve[0].criterion).toLowerCase()}, based on your lowest-rated skill.`
                          : insights.recommended_next.subtitle}
                      </p>
                      <button
                        type="button"
                        className="btn-plum cand-recommend-btn"
                        onClick={() =>
                          openNewPractice(insights.recommended_next?.focus_note || '')
                        }
                      >
                        Start this practice
                      </button>
                    </>
                  ) : (
                    <>
                      <h3 className="cand-recommend-title">Run a 10-minute warm-up</h3>
                      <p className="cand-recommend-sub">
                        Pick any target role and resume to get your baseline score and personalized
                        skill recommendations.
                      </p>
                      <button
                        type="button"
                        className="btn-plum cand-recommend-btn"
                        onClick={() => openNewPractice()}
                      >
                        Start this practice
                      </button>
                    </>
                  )}
                </section>
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
