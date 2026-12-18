import { useEffect, useState } from 'react';
import { listMyInterviews } from '../lib/api';
import type { CreateInterviewResponse, InterviewSummary, User } from '../types/interview';
import SetupScreen from './SetupScreen';

interface DashboardProps {
  user: User;
  onStartPractice: (res: CreateInterviewResponse, candidateName: string) => void;
  onOpenReport: (interviewId: string) => void;
  onLogout: () => void;
}

function ScoreTicks({ score10 }: { score10: number | null }) {
  if (score10 === null) {
    return <span className="mono" style={{ color: 'var(--muted-dim)', fontSize: '0.8rem' }}>—</span>;
  }

  const filled = Math.round((score10 / 10) * 5);
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <div className="tick-bar">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={n <= filled ? 'tick filled' : 'tick'} />
        ))}
      </div>
      <span className="mono" style={{ fontSize: '0.82rem' }}>
        {score10.toFixed(1)}
      </span>
    </div>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function Dashboard({
  user,
  onStartPractice,
  onOpenReport,
  onLogout,
}: DashboardProps) {
  const isRecruiter = user.role === 'recruiter';
  const [tab, setTab] = useState<'list' | 'new'>('list');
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
      setTab('list');
      void refreshList();
    } else {
      onStartPractice(res, candidateName);
    }
  }

  // Compute simple recruiter KPI numbers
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

  // === RECRUITER WORKSPACE (220px Hairline Rail + Main Canvas) ===
  if (isRecruiter) {
    return (
      <div className="workspace-layout">
        <aside className="rail">
          <div>
            <div className="brand">
              Mach<span className="brand-dot">.</span>
            </div>

            <nav className="rail-nav">
              <button
                type="button"
                className={tab === 'list' ? 'rail-item active' : 'rail-item'}
                onClick={() => setTab('list')}
              >
                {tab === 'list' && <span className="brass-dot" />}
                <span>Interviews</span>
              </button>

              <button
                type="button"
                className={tab === 'new' ? 'rail-item active' : 'rail-item'}
                onClick={() => {
                  setLatestLink('');
                  setTab('new');
                }}
              >
                {tab === 'new' && <span className="brass-dot" />}
                <span>New Screen</span>
              </button>
            </nav>
          </div>

          <div className="rail-footer">
            <div>
              <div className="rail-user">{user.full_name}</div>
              <div className="rail-company">{user.company_name || 'Recruiter'}</div>
            </div>
            <button type="button" className="btn-ghost full-width" onClick={onLogout}>
              Sign out
            </button>
          </div>
        </aside>

        <main className="workspace-main">
          <div className="workspace-body">
            {tab === 'new' ? (
              <SetupScreen
                role="recruiter"
                onCreated={handleCreated}
                onCancel={() => setTab('list')}
              />
            ) : (
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    gap: 16,
                  }}
                >
                  <div>
                    <p className="section-label">Recruiter Workspace</p>
                    <h1 className="headline">
                      Screening pipeline.{' '}
                      <span className="headline-muted">
                        {user.company_name || 'All interviews'}
                      </span>
                    </h1>
                  </div>

                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setLatestLink('');
                      setTab('new');
                    }}
                  >
                    + New Screen
                  </button>
                </div>

                {/* Hairline-divided 4-metric KPI strip */}
                <div className="kpi-strip">
                  <div className="kpi-cell">
                    <div className="kpi-label">Total Links</div>
                    <div className="kpi-value">{interviews.length}</div>
                  </div>
                  <div className="kpi-cell">
                    <div className="kpi-label">Completed</div>
                    <div className="kpi-value">{completedRows.length}</div>
                  </div>
                  <div className="kpi-cell">
                    <div className="kpi-label">Avg Score</div>
                    <div className="kpi-value">{avgScore}</div>
                  </div>
                  <div className="kpi-cell">
                    <div className="kpi-label">Hire Signal</div>
                    <div className="kpi-value">{hireCount}</div>
                  </div>
                </div>

                {/* Newly generated invite link banner */}
                {latestLink && (
                  <div className="frame" style={{ marginBottom: 24, padding: 18 }}>
                    <p className="section-label">Invite Link Ready</p>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <code className="mono" style={{ fontSize: '0.84rem', color: 'var(--gold)' }}>
                        {latestLink}
                      </code>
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

                {/* Candidate Ledger */}
                {loading ? (
                  <p className="subtitle">Loading interviews...</p>
                ) : interviews.length === 0 ? (
                  <div className="empty-ledger">
                    <p className="section-label">No screens yet</p>
                    <p className="subtitle" style={{ marginBottom: 20 }}>
                      Create your first technical screen to generate a shareable candidate link.
                    </p>
                    <button type="button" className="btn-primary" onClick={() => setTab('new')}>
                      Create first screen →
                    </button>
                  </div>
                ) : (
                  <div className="ledger">
                    {interviews.map((item) => (
                      <div key={item.id} className="ledger-row">
                        <div className="ledger-primary">
                          <div className="ledger-title">
                            {item.candidate_name || 'Unnamed Candidate'}
                          </div>
                          <div className="ledger-meta">
                            {item.role_title} · {formatDate(item.created_at)}
                          </div>
                        </div>

                        <div className="ledger-right">
                          <span
                            className={
                              item.status === 'completed' ? 'pill pill-green' : 'pill'
                            }
                          >
                            {item.status}
                          </span>

                          <ScoreTicks score10={item.overall_score_10} />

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
                              Report →
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // === CANDIDATE VIEW (Calm Centered Editorial Column) ===
  return (
    <div className="page-shell">
      <header className="app-header">
        <div className="topbar-left">
          <div className="brand">
            Mach<span className="brand-dot">.</span>
          </div>
          <div className="topbar-divider" />
          <span className="topbar-role">Candidate Practice</span>
        </div>

        <div className="topbar-right">
          <span className="pill">{user.full_name}</span>
          <button type="button" className="btn-ghost" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </header>

      <div className="container">
        {tab === 'new' ? (
          <SetupScreen
            role="candidate"
            defaultName={user.full_name}
            onCreated={handleCreated}
            onCancel={() => setTab('list')}
          />
        ) : (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 16,
                marginBottom: 28,
              }}
            >
              <div>
                <p className="section-label">Practice History</p>
                <h1 className="headline">
                  Sharpen your depth.{' '}
                  <span className="headline-muted">Review past runs or start a new one.</span>
                </h1>
              </div>

              <button type="button" className="btn-primary" onClick={() => setTab('new')}>
                + New Practice
              </button>
            </div>

            {error && <p className="error-text">{error}</p>}

            {loading ? (
              <p className="subtitle">Loading your sessions...</p>
            ) : interviews.length === 0 ? (
              <div className="empty-ledger">
                <p className="section-label">Ready when you are</p>
                <p className="subtitle" style={{ marginBottom: 20 }}>
                  Paste any job description and your resume for a live voice screen with Mach.
                </p>
                <button type="button" className="btn-primary" onClick={() => setTab('new')}>
                  Start first practice →
                </button>
              </div>
            ) : (
              <div className="ledger">
                {interviews.map((item) => (
                  <div key={item.id} className="ledger-row">
                    <div className="ledger-primary">
                      <div className="ledger-title">{item.role_title}</div>
                      <div className="ledger-meta">
                        {formatDate(item.created_at)} · {item.status}
                      </div>
                    </div>

                    <div className="ledger-right">
                      <ScoreTicks score10={item.overall_score_10} />
                      {item.status === 'completed' && (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => onOpenReport(item.id)}
                        >
                          Report →
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
