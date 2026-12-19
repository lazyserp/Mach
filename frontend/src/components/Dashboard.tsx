import { useEffect, useId, useState, type CSSProperties } from 'react';
import { listMyInterviews } from '../lib/api';
import type { CreateInterviewResponse, InterviewSummary, User } from '../types/interview';
import SegmentedControl from './SegmentedControl';
import SetupScreen from './SetupScreen';

interface DashboardProps {
  user: User;
  onStartPractice: (res: CreateInterviewResponse, candidateName: string) => void;
  onOpenReport: (interviewId: string) => void;
  onLogout: () => void;
}

const RECRUITER_TABS = [
  { value: 'list' as const, label: 'Interviews' },
  { value: 'new' as const, label: 'New Screen' },
];

const CANDIDATE_TABS = [
  { value: 'practice' as const, label: 'Practice' },
  { value: 'reports' as const, label: 'Reports' },
];

function ScoreRing({ score10, stagger = 0 }: { score10: number | null; stagger?: number }) {
  const gradId = useId();
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const clamped = score10 === null ? 0 : Math.max(0, Math.min(10, score10));
  const progress = clamped / 10;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div
      className="score-ring"
      aria-label={score10 !== null ? `Score ${score10.toFixed(1)} out of 10` : 'No score yet'}
    >
      <svg viewBox="0 0 56 56">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#120910" />
            <stop offset="55%" stopColor="#8c163b" />
            <stop offset="100%" stopColor="#d44d7a" />
          </linearGradient>
        </defs>
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="#e8e1e8"
          strokeWidth="4.5"
        />
        {score10 !== null && (
          <circle
            className="score-ring-arc"
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={
              {
                '--ring-circ': circumference,
                '--ring-offset': strokeDashoffset,
                '--stagger': stagger,
              } as CSSProperties
            }
          />
        )}
      </svg>
      <span className="score-ring-val">{score10 !== null ? score10.toFixed(1) : '—'}</span>
    </div>
  );
}

function EmptyScreenArt() {
  const gradId = useId();
  const noiseId = useId();
  const clipId = useId();

  return (
    <svg width="166" height="114" viewBox="0 0 166 114" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="8%" y1="12%" x2="94%" y2="90%">
          <stop offset="0%" stopColor="#130816" />
          <stop offset="38%" stopColor="#52123a" />
          <stop offset="72%" stopColor="#b0204b" />
          <stop offset="100%" stopColor="#df7098" />
        </linearGradient>
        <filter id={noiseId}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.22" />
          </feComponentTransfer>
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <clipPath id={clipId}>
          <rect
            x="16"
            y="22"
            width="134"
            height="76"
            rx="14"
            transform="rotate(-7 83 60)"
          />
        </clipPath>
      </defs>

      {/* Grainient dark-plum-crimson-rose backing card (fans on hover) */}
      <g className="empty-art-back">
        <g clipPath={`url(#${clipId})`}>
          <rect
            x="16"
            y="22"
            width="134"
            height="76"
            rx="14"
            transform="rotate(-7 83 60)"
            fill={`url(#${gradId})`}
          />
          <rect
            x="10"
            y="10"
            width="146"
            height="96"
            filter={`url(#${noiseId})`}
            style={{ mixBlendMode: 'overlay' }}
          />
        </g>
      </g>

      {/* Crisp foreground white screen card (fans subtly on hover) */}
      <g className="empty-art-front">
        <g transform="rotate(3 83 54)">
          <rect
            x="16"
            y="16"
            width="134"
            height="76"
            rx="14"
            fill="#FFFFFF"
            stroke="#110910"
            strokeWidth="1.25"
          />
          <rect x="30" y="32" width="54" height="6" rx="3" fill="#110910" />
          <rect x="30" y="47" width="84" height="5.5" rx="2.75" fill="#DFD7DF" />
          <rect x="30" y="60" width="44" height="5.5" rx="2.75" fill="#E8E1E8" />
        </g>
      </g>
    </svg>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase();
}

function countWords(count: number, singular: string, plural: string): string {
  const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  const label = count < words.length ? words[count] : String(count);
  return `${label} ${count === 1 ? singular : plural}`;
}

export default function Dashboard({
  user,
  onStartPractice,
  onOpenReport,
  onLogout,
}: DashboardProps) {
  const isRecruiter = user.role === 'recruiter';
  const [recruiterTab, setRecruiterTab] = useState<'list' | 'new'>('list');
  const [candidateTab, setCandidateTab] = useState<'practice' | 'reports' | 'new'>('practice');
  const [interviews, setInterviews] = useState<InterviewSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [latestLink, setLatestLink] = useState('');

  async function refreshList() {
    setLoading(true);
    setError('');
    try {
      const rows = await listMyInterviews();
      setInterviews(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load interviews');
    }
    setLoading(false);
  }

  useEffect(() => {
    refreshList();
  }, []);

  function getInviteUrl(interviewId: string): string {
    return `${window.location.origin}/interview/${interviewId}`;
  }

  async function handleCopyLink(interviewId: string) {
    const url = getInviteUrl(interviewId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(interviewId);
      window.setTimeout(() => setCopiedId(''), 2000);
    } catch {
      window.prompt('Copy interview link:', url);
    }
  }

  function handleCreated(res: CreateInterviewResponse, candidateName: string) {
    if (isRecruiter) {
      setLatestLink(getInviteUrl(res.interview_id));
      setRecruiterTab('list');
      void refreshList();
    } else {
      onStartPractice(res, candidateName);
    }
  }

  const firstName = (user.full_name || 'there').trim().split(/\s+/)[0];
  const initial = (user.full_name || 'M').trim().charAt(0).toUpperCase();

  // Compute recruiter KPI numbers
  const completedRows = interviews.filter((i) => i.status === 'completed');
  const scoredRows = completedRows.filter((i) => i.overall_score_10 !== null);
  let avgScore = '—';
  if (scoredRows.length > 0) {
    const sum = scoredRows.reduce((acc, row) => acc + (row.overall_score_10 ?? 0), 0);
    avgScore = (sum / scoredRows.length).toFixed(1);
  }
  const hireCount = completedRows.filter(
    (i) => i.recommendation === 'hire' || i.recommendation === 'strong_hire',
  ).length;

  // === RECRUITER WORKSPACE ===
  if (isRecruiter) {
    const recruiterSubtitle =
      interviews.length === 0
        ? 'No screens live yet.'
        : `${countWords(interviews.length, 'screen', 'screens')} in your pipeline.`;

    return (
      <div className="page-shell">
        <header className="nav-header">
          <div className="nav-left">
            <div className="brand">
              Mach<span className="brand-dot">.</span>
            </div>
          </div>

          <nav className="nav-center" aria-label="Recruiter navigation">
            <SegmentedControl
              options={RECRUITER_TABS}
              value={recruiterTab}
              onChange={(next) => {
                if (next === 'new') setLatestLink('');
                setRecruiterTab(next);
              }}
              variant="dark"
              ariaLabel="Recruiter workspace views"
            />
          </nav>

          <div className="nav-right">
            <div className="avatar-badge" title={user.full_name}>
              <span>{initial}</span>
            </div>
            <button type="button" className="btn-ghost" onClick={onLogout}>
              Sign out
            </button>
          </div>
        </header>

        <main className="container container-wide">
          {recruiterTab === 'new' ? (
            <div key="recruiter-new" className="stage-swap">
              <SetupScreen
                role="recruiter"
                onCreated={handleCreated}
                onCancel={() => setRecruiterTab('list')}
              />
            </div>
          ) : (
            <div key="recruiter-list" className="stage-swap">
              <div className="dash-head enter-up" style={{ '--stagger': 0 } as CSSProperties}>
                <div>
                  <p className="section-label">Recruiter Workspace</p>
                  <h1 className="headline">
                    Good to see you, {firstName}.
                    <span className="headline-muted">{recruiterSubtitle}</span>
                  </h1>
                </div>

                <button
                  type="button"
                  className="btn-accent"
                  onClick={() => {
                    setLatestLink('');
                    setRecruiterTab('new');
                  }}
                >
                  <span>+ New Screen</span>
                </button>
              </div>

              {/* 4 Rounded KPI Cards (4th card in Spectral Dark obsidian-plum-crimson-rose) */}
              <div className="kpi-grid">
                <div className="kpi-card enter-up" style={{ '--stagger': 1 } as CSSProperties}>
                  <div className="kpi-label">Total Links</div>
                  <div className="kpi-value">{interviews.length}</div>
                </div>
                <div className="kpi-card enter-up" style={{ '--stagger': 2 } as CSSProperties}>
                  <div className="kpi-label">Completed</div>
                  <div className="kpi-value">{completedRows.length}</div>
                </div>
                <div className="kpi-card enter-up" style={{ '--stagger': 3 } as CSSProperties}>
                  <div className="kpi-label">Avg Score</div>
                  <div className="kpi-value">{avgScore}</div>
                </div>
                <div
                  className="kpi-card grainient-dark-card enter-up"
                  style={{ '--stagger': 4 } as CSSProperties}
                >
                  <div className="kpi-label">Hire Signal</div>
                  <div className="kpi-value">{hireCount}</div>
                </div>
              </div>

              {/* Newly generated invite link banner */}
              {latestLink && (
                <div className="invite-banner stage-swap">
                  <p className="section-label">Invite Link Ready</p>
                  <div className="invite-banner-row">
                    <code className="mono invite-url">{latestLink}</code>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        const id = latestLink.split('/').pop() || '';
                        void handleCopyLink(id);
                      }}
                    >
                      {copiedId && latestLink.endsWith(copiedId) ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>
              )}

              {error && <p className="error-text">{error}</p>}

              {loading ? (
                <p className="subtitle">Loading interviews...</p>
              ) : interviews.length === 0 ? (
                <div className="empty-card enter-up" style={{ '--stagger': 5 } as CSSProperties}>
                  <div className="empty-card-copy">
                    <h2 className="empty-card-title">Create your first technical screen.</h2>
                    <p className="empty-card-desc">
                      Set the role, and Mach. gives you a shareable link. Candidates interview
                      whenever they like.
                    </p>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setRecruiterTab('new')}
                    >
                      <span>Create first screen</span>
                      <span className="arrow-nudge" aria-hidden="true">
                        →
                      </span>
                    </button>
                  </div>

                  <div className="empty-card-art">
                    <EmptyScreenArt />
                  </div>
                </div>
              ) : (
                <div className="session-list">
                  {interviews.map((item, idx) => (
                    <div
                      key={item.id}
                      className="session-card enter-up"
                      style={{ '--stagger': Math.min(idx + 5, 12) } as CSSProperties}
                    >
                      <div className="session-left">
                        <ScoreRing score10={item.overall_score_10} stagger={idx} />
                        <div className="session-info">
                          <div className="session-title">
                            {item.candidate_name || 'Unnamed Candidate'} · {item.role_title}
                          </div>
                          <div className="session-meta">
                            {formatDate(item.created_at)} · {item.status}
                          </div>
                        </div>
                      </div>

                      <div className="session-actions">
                        <span
                          className={item.status === 'completed' ? 'pill pill-green' : 'pill'}
                        >
                          {item.status}
                        </span>

                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => handleCopyLink(item.id)}
                        >
                          {copiedId === item.id ? 'Copied' : 'Copy Link'}
                        </button>

                        {item.status === 'completed' && (
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => onOpenReport(item.id)}
                          >
                            <span>Report</span>
                            <span className="arrow-nudge" aria-hidden="true">
                              →
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    );
  }

  // === CANDIDATE PRACTICE WORKSPACE ===
  const visibleCandidateRows =
    candidateTab === 'reports' ? completedRows : interviews;

  const candidateSubtitle =
    candidateTab === 'reports'
      ? completedRows.length === 0
        ? 'No reports ready yet.'
        : `${countWords(completedRows.length, 'completed report', 'completed reports')}.`
      : interviews.length === 0
        ? 'Start your first run.'
        : `${countWords(interviews.length, 'run', 'runs')} so far.`;

  return (
    <div className="page-shell">
      <header className="nav-header">
        <div className="nav-left">
          <div className="brand">
            Mach<span className="brand-dot">.</span>
          </div>
        </div>

        <nav className="nav-center" aria-label="Candidate navigation">
          <SegmentedControl
            options={CANDIDATE_TABS}
            value={candidateTab === 'reports' ? 'reports' : 'practice'}
            onChange={(next) => setCandidateTab(next)}
            variant="dark"
            ariaLabel="Candidate workspace views"
          />
        </nav>

        <div className="nav-right">
          <div className="avatar-badge" title={user.full_name}>
            <span>{initial}</span>
          </div>
          <button type="button" className="btn-ghost" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className="container">
        {candidateTab === 'new' ? (
          <div key="candidate-new" className="stage-swap">
            <SetupScreen
              role="candidate"
              defaultName={user.full_name}
              onCreated={handleCreated}
              onCancel={() => setCandidateTab('practice')}
            />
          </div>
        ) : (
          <div key={candidateTab} className="stage-swap">
            <div className="dash-head enter-up" style={{ '--stagger': 0 } as CSSProperties}>
              <div>
                <p className="section-label">
                  {candidateTab === 'reports' ? 'Completed Reports' : 'Practice History'}
                </p>
                <h1 className="headline">
                  Sharpen your depth.
                  <span className="headline-muted">{candidateSubtitle}</span>
                </h1>
              </div>

              <button
                type="button"
                className="btn-accent"
                onClick={() => setCandidateTab('new')}
              >
                <span>+ New Practice</span>
              </button>
            </div>

            {error && <p className="error-text">{error}</p>}

            {loading ? (
              <p className="subtitle">Loading your sessions...</p>
            ) : visibleCandidateRows.length === 0 ? (
              <div className="empty-card enter-up" style={{ '--stagger': 1 } as CSSProperties}>
                <div className="empty-card-copy">
                  <h2 className="empty-card-title">
                    {candidateTab === 'reports'
                      ? 'Complete a run to unlock your report.'
                      : 'Start your first practice screen.'}
                  </h2>
                  <p className="empty-card-desc">
                    Paste any job description and your resume for a live voice screen with Mach.
                  </p>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setCandidateTab('new')}
                  >
                    <span>Start first practice</span>
                    <span className="arrow-nudge" aria-hidden="true">
                      →
                    </span>
                  </button>
                </div>

                <div className="empty-card-art">
                  <EmptyScreenArt />
                </div>
              </div>
            ) : (
              <div className="session-list">
                {visibleCandidateRows.map((item, idx) => (
                  <div
                    key={item.id}
                    className="session-card enter-up"
                    style={{ '--stagger': Math.min(idx + 1, 10) } as CSSProperties}
                  >
                    <div className="session-left">
                      <ScoreRing score10={item.overall_score_10} stagger={idx} />
                      <div className="session-info">
                        <div className="session-title">{item.role_title}</div>
                        <div className="session-meta">
                          {formatDate(item.created_at)} · {item.status}
                        </div>
                      </div>
                    </div>

                    <div className="session-actions">
                      {item.status === 'completed' ? (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => onOpenReport(item.id)}
                        >
                          <span>Report</span>
                          <span className="arrow-nudge" aria-hidden="true">
                            →
                          </span>
                        </button>
                      ) : (
                        <span className="pill">{item.status}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
