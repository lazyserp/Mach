import { useEffect, useId, useState, type CSSProperties } from 'react';
import { getRoleDetail, listMyInterviews, listMyRoles } from '../lib/api';
import type {
  CreateInterviewResponse,
  InterviewSummary,
  RoleDetail,
  RoleSummary,
  User,
} from '../types/interview';
import CreateRoleScreen from './CreateRoleScreen';
import SegmentedControl from './SegmentedControl';
import SetupScreen from './SetupScreen';

interface DashboardProps {
  user: User;
  onStartPractice: (res: CreateInterviewResponse, candidateName: string) => void;
  onOpenReport: (interviewId: string) => void;
  onLogout: () => void;
}

const RECRUITER_TABS = [
  { value: 'roles' as const, label: 'Roles' },
  { value: 'list' as const, label: 'All Screens' },
  { value: 'new_role' as const, label: 'New Role' },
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
  const [recruiterTab, setRecruiterTab] = useState<'roles' | 'list' | 'new_role' | 'new_screen'>(
    'roles',
  );
  const [candidateTab, setCandidateTab] = useState<'practice' | 'reports' | 'new'>('practice');
  const [interviews, setInterviews] = useState<InterviewSummary[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [selectedRole, setSelectedRole] = useState<RoleDetail | null>(null);
  const [loadingRoleDetail, setLoadingRoleDetail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [latestLink, setLatestLink] = useState('');

  async function refreshAll() {
    setLoading(true);
    setError('');
    try {
      if (isRecruiter) {
        const [rows, roleRows] = await Promise.all([listMyInterviews(), listMyRoles()]);
        setInterviews(rows);
        setRoles(roleRows);
      } else {
        const rows = await listMyInterviews();
        setInterviews(rows);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace');
    }
    setLoading(false);
  }

  useEffect(() => {
    void refreshAll();
  }, []);

  function getInviteUrl(interviewId: string): string {
    return `${window.location.origin}/interview/${interviewId}`;
  }

  function getApplyUrl(roleToken: string): string {
    return `${window.location.origin}/apply/${roleToken}`;
  }

  async function handleCopyUrl(url: string, key: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      window.prompt('Copy link:', url);
    }
  }

  async function handleOpenRole(roleId: string) {
    setLoadingRoleDetail(true);
    setError('');
    try {
      const detail = await getRoleDetail(roleId);
      setSelectedRole(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load role applicants');
    } finally {
      setLoadingRoleDetail(false);
    }
  }

  function handleCreatedScreen(res: CreateInterviewResponse, candidateName: string) {
    if (isRecruiter) {
      setLatestLink(getInviteUrl(res.interview_id));
      setRecruiterTab('list');
      void refreshAll();
    } else {
      onStartPractice(res, candidateName);
    }
  }

  function handleCreatedRole(role: RoleSummary, applyPath: string) {
    setLatestLink(`${window.location.origin}${applyPath}`);
    setSelectedRole(null);
    setRecruiterTab('roles');
    void refreshAll();
    void role;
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
      roles.length === 0 && interviews.length === 0
        ? 'No roles live yet.'
        : `${countWords(roles.length, 'open role', 'open roles')} · ${countWords(interviews.length, 'screen', 'screens')}.`;

    const activeNavTab: 'roles' | 'list' | 'new_role' =
      recruiterTab === 'new_screen' ? 'list' : recruiterTab;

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
              value={activeNavTab}
              onChange={(next) => {
                setSelectedRole(null);
                if (next === 'new_role') setLatestLink('');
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
          {recruiterTab === 'new_role' ? (
            <div key="recruiter-new-role" className="stage-swap">
              <CreateRoleScreen
                onCreated={handleCreatedRole}
                onCancel={() => setRecruiterTab('roles')}
              />
            </div>
          ) : recruiterTab === 'new_screen' ? (
            <div key="recruiter-new-screen" className="stage-swap">
              <SetupScreen
                role="recruiter"
                onCreated={handleCreatedScreen}
                onCancel={() => setRecruiterTab('list')}
              />
            </div>
          ) : selectedRole ? (
            /* === ROLE APPLICANTS PIPELINE (RANKED BY SCORE) === */
            <div key={`role-${selectedRole.id}`} className="stage-swap">
              <div className="dash-head">
                <div>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ marginBottom: 14 }}
                    onClick={() => setSelectedRole(null)}
                  >
                    ← All Roles
                  </button>
                  <p className="section-label">
                    Role Pipeline · {selectedRole.duration_minutes} mins · {selectedRole.difficulty}
                  </p>
                  <h1 className="headline-sm">
                    {selectedRole.title}.{' '}
                    <span className="headline-muted-inline">
                      {countWords(selectedRole.applicants.length, 'applicant', 'applicants')} ranked
                      by score.
                    </span>
                  </h1>
                </div>

                <button
                  type="button"
                  className="btn-accent"
                  onClick={() =>
                    void handleCopyUrl(getApplyUrl(selectedRole.token), `role-${selectedRole.id}`)
                  }
                >
                  <span>
                    {copiedKey === `role-${selectedRole.id}`
                      ? 'Apply Link Copied'
                      : 'Copy Apply Link'}
                  </span>
                </button>
              </div>

              <div className="invite-banner">
                <p className="section-label">Reusable Candidate Apply Link</p>
                <div className="invite-banner-row">
                  <code className="mono invite-url">{getApplyUrl(selectedRole.token)}</code>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() =>
                      void handleCopyUrl(
                        getApplyUrl(selectedRole.token),
                        `banner-${selectedRole.id}`,
                      )
                    }
                  >
                    {copiedKey === `banner-${selectedRole.id}` ? 'Copied' : 'Copy Link'}
                  </button>
                </div>
              </div>

              {selectedRole.applicants.length === 0 ? (
                <div className="empty-card">
                  <div className="empty-card-copy">
                    <h2 className="empty-card-title">No applicants yet.</h2>
                    <p className="empty-card-desc">
                      Share the apply link above. Each candidate enters their details, uploads their
                      PDF/DOCX resume, and interviews with Mach automatically.
                    </p>
                  </div>
                  <div className="empty-card-art">
                    <EmptyScreenArt />
                  </div>
                </div>
              ) : (
                <div className="session-list">
                  {selectedRole.applicants.map((app, idx) => (
                    <div
                      key={app.id}
                      className="session-card enter-up"
                      style={{ '--stagger': Math.min(idx, 10) } as CSSProperties}
                    >
                      <div className="session-left">
                        <ScoreRing score10={app.overall_score_10} stagger={idx} />
                        <div className="session-info">
                          <div className="session-title">
                            #{idx + 1} · {app.candidate_name || 'Unnamed Applicant'}
                          </div>
                          <div className="session-meta">
                            {app.candidate_email ? `${app.candidate_email} · ` : ''}
                            {formatDate(app.created_at)} · {app.status}
                          </div>
                        </div>
                      </div>

                      <div className="session-actions">
                        <span className={app.status === 'completed' ? 'pill pill-green' : 'pill'}>
                          {app.status}
                        </span>
                        {app.status === 'completed' && (
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => onOpenReport(app.id)}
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
          ) : (
            <div key={`recruiter-${recruiterTab}`} className="stage-swap">
              <div className="dash-head enter-up" style={{ '--stagger': 0 } as CSSProperties}>
                <div>
                  <p className="section-label">Recruiter Workspace</p>
                  <h1 className="headline">
                    Good to see you, {firstName}.
                    <span className="headline-muted">{recruiterSubtitle}</span>
                  </h1>
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  {recruiterTab === 'list' && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setLatestLink('');
                        setRecruiterTab('new_screen');
                      }}
                    >
                      + Single Invite
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-accent"
                    onClick={() => {
                      setLatestLink('');
                      setRecruiterTab('new_role');
                    }}
                  >
                    <span>+ New Role</span>
                  </button>
                </div>
              </div>

              {/* 4 Rounded KPI Cards */}
              <div className="kpi-grid">
                <div className="kpi-card enter-up" style={{ '--stagger': 1 } as CSSProperties}>
                  <div className="kpi-label">Open Roles</div>
                  <div className="kpi-value">{roles.length}</div>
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

              {/* Newly generated shareable link banner */}
              {latestLink && (
                <div className="invite-banner stage-swap">
                  <p className="section-label">
                    {latestLink.includes('/apply/')
                      ? 'Reusable Role Apply Link Ready'
                      : 'Invite Link Ready'}
                  </p>
                  <div className="invite-banner-row">
                    <code className="mono invite-url">{latestLink}</code>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void handleCopyUrl(latestLink, 'latest')}
                    >
                      {copiedKey === 'latest' ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>
              )}

              {error && <p className="error-text">{error}</p>}

              {loading || loadingRoleDetail ? (
                <p className="subtitle">Loading workspace...</p>
              ) : recruiterTab === 'roles' ? (
                roles.length === 0 ? (
                  <div className="empty-card enter-up" style={{ '--stagger': 5 } as CSSProperties}>
                    <div className="empty-card-copy">
                      <h2 className="empty-card-title">Create your first hiring role.</h2>
                      <p className="empty-card-desc">
                        Set the JD, difficulty, and voice once. Mach. gives you a reusable apply
                        link—every candidate uploads their resume and interviews on their schedule.
                      </p>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => setRecruiterTab('new_role')}
                      >
                        <span>Create first role</span>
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
                    {roles.map((r, idx) => (
                      <div
                        key={r.id}
                        className="session-card enter-up"
                        style={{ '--stagger': Math.min(idx + 5, 12) } as CSSProperties}
                      >
                        <div className="session-left">
                          <ScoreRing score10={r.avg_score_10} stagger={idx} />
                          <div className="session-info">
                            <div className="session-title">{r.title}</div>
                            <div className="session-meta">
                              {r.duration_minutes} MIN · {r.difficulty} ·{' '}
                              {r.applicant_count}{' '}
                              {r.applicant_count === 1 ? 'APPLICANT' : 'APPLICANTS'} ·{' '}
                              {formatDate(r.created_at)}
                            </div>
                          </div>
                        </div>

                        <div className="session-actions">
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() =>
                              void handleCopyUrl(getApplyUrl(r.token), `apply-${r.id}`)
                            }
                          >
                            {copiedKey === `apply-${r.id}` ? 'Copied' : 'Copy Apply Link'}
                          </button>
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => void handleOpenRole(r.id)}
                          >
                            <span>Applicants</span>
                            <span className="arrow-nudge" aria-hidden="true">
                              →
                            </span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : interviews.length === 0 ? (
                <div className="empty-card enter-up" style={{ '--stagger': 5 } as CSSProperties}>
                  <div className="empty-card-copy">
                    <h2 className="empty-card-title">No screens completed yet.</h2>
                    <p className="empty-card-desc">
                      Create a reusable Role link or send a single candidate invite to start
                      collecting voice dossiers.
                    </p>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setRecruiterTab('new_role')}
                    >
                      <span>Create role</span>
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
                          onClick={() =>
                            void handleCopyUrl(getInviteUrl(item.id), `iv-${item.id}`)
                          }
                        >
                          {copiedKey === `iv-${item.id}` ? 'Copied' : 'Copy Link'}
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
              onCreated={handleCreatedScreen}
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
