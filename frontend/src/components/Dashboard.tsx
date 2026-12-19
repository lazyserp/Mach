import { useEffect, useId, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getRoleDetail,
  listMyInterviews,
  listMyRoles,
  updateInterviewReviewStatus,
} from '../lib/api';
import type {
  CreateInterviewResponse,
  InterviewSummary,
  ReviewStatus,
  RoleDetail,
  RoleSummary,
  User,
} from '../types/interview';
import CreateRoleScreen from './CreateRoleScreen';
import SetupScreen from './SetupScreen';

export type RecruiterTab = 'roles' | 'list' | 'new_role' | 'new_invite';

const RECRUITER_TAB_PATHS: Record<RecruiterTab, string> = {
  roles: '/recruiter/roles',
  list: '/recruiter/interviews',
  new_role: '/recruiter/new-role',
  new_invite: '/recruiter/new-interview',
};

interface DashboardProps {
  user: User;
  activeTab: RecruiterTab;
  onStartPractice: (res: CreateInterviewResponse, candidateName: string) => void;
  onOpenReport: (interviewId: string) => void;
  onLogout: () => void;
}

const PAGE_SIZE = 6;

const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  needs_review: 'Needs review',
  reviewed: 'Reviewed',
  shortlisted: 'Shortlisted',
  rejected: 'Rejected',
};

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
        <circle cx="28" cy="28" r={radius} fill="none" stroke="#e8e1e8" strokeWidth="4.5" />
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

function EmptyStateArt() {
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
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves="3"
            stitchTiles="stitch"
          />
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
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase();
}

function formatDifficulty(diff: string): string {
  if (diff === 'bar_raiser') return 'Bar-Raiser';
  if (diff === 'foundational') return 'Foundational';
  return 'Standard';
}

function countWords(count: number, singular: string, plural: string): string {
  const words = [
    'No',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
  ];
  const label = count < words.length ? words[count] : String(count);
  return `${label} ${count === 1 ? singular : plural}`;
}

export default function Dashboard({
  user,
  activeTab,
  onStartPractice,
  onOpenReport,
  onLogout,
}: DashboardProps) {
  const navigate = useNavigate();
  const isRecruiter = user.role === 'recruiter';
  const recruiterTab = activeTab;
  const setRecruiterTab = (next: RecruiterTab) => navigate(RECRUITER_TAB_PATHS[next]);
  const [candidateTab, setCandidateTab] = useState<'practice' | 'reports' | 'new'>('practice');
  const [interviews, setInterviews] = useState<InterviewSummary[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<RoleDetail | null>(null);
  const [loadingRoleDetail, setLoadingRoleDetail] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | ReviewStatus>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [latestLink, setLatestLink] = useState('');

  async function loadRoleDetail(roleId: string) {
    setSelectedRoleId(roleId);
    setPage(1);
    setReviewFilter('all');
    setLoadingRoleDetail(true);
    try {
      const detail = await getRoleDetail(roleId);
      setSelectedRole(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load role candidates');
    } finally {
      setLoadingRoleDetail(false);
    }
  }

  async function refreshAll(preferRoleId?: string) {
    setLoading(true);
    setError('');
    try {
      if (isRecruiter) {
        const [rows, roleRows] = await Promise.all([listMyInterviews(), listMyRoles()]);
        setInterviews(rows);
        setRoles(roleRows);

        const targetRoleId =
          preferRoleId ||
          (selectedRoleId && roleRows.some((r) => r.id === selectedRoleId)
            ? selectedRoleId
            : roleRows[0]?.id || '');

        if (targetRoleId) {
          void loadRoleDetail(targetRoleId);
        } else {
          setSelectedRoleId('');
          setSelectedRole(null);
        }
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

  async function handleReviewStatusChange(interviewId: string, nextStatus: ReviewStatus) {
    // Optimistic UI update inside the current role table
    setSelectedRole((prev) =>
      prev
        ? {
            ...prev,
            applicants: prev.applicants.map((a) =>
              a.id === interviewId ? { ...a, review_status: nextStatus } : a,
            ),
          }
        : prev,
    );
    try {
      await updateInterviewReviewStatus(interviewId, nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update review status');
      if (selectedRoleId) {
        void loadRoleDetail(selectedRoleId);
      }
    }
  }

  function handleCreatedInvite(res: CreateInterviewResponse, candidateName: string) {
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
    setRecruiterTab('roles');
    void refreshAll(role.id);
  }

  const initial = (user.full_name || 'M').trim().charAt(0).toUpperCase();
  const completedRows = interviews.filter((i) => i.status === 'completed');

  // === RECRUITER WORKSPACE (Clean Topbar + 2-Column Recruiting Overview) ===
  if (isRecruiter) {
    const activeNav = recruiterTab === 'new_invite' ? 'list' : recruiterTab;

    // Derived metrics for the selected role
    const roleApplicants = selectedRole?.applicants ?? [];
    const roleCompleted = roleApplicants.filter((a) => a.status === 'completed');
    const completionPct =
      roleApplicants.length > 0
        ? Math.round((roleCompleted.length / roleApplicants.length) * 100)
        : 0;
    const needsReviewCount = roleCompleted.filter(
      (a) => (a.review_status || 'needs_review') === 'needs_review',
    ).length;

    const filteredApplicants = roleApplicants.filter((a) => {
      if (reviewFilter === 'all') return true;
      return (a.review_status || 'needs_review') === reviewFilter;
    });

    const totalPages = Math.max(1, Math.ceil(filteredApplicants.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const pageStart = (safePage - 1) * PAGE_SIZE;
    const pageRows = filteredApplicants.slice(pageStart, pageStart + PAGE_SIZE);

    return (
      <div className="page-shell">
        <header className="recruiter-topbar">
          <div className="recruiter-topbar-inner">
            <div className="recruiter-topbar-left">
              <div className="brand">
                Mach<span className="brand-dot">.</span>
              </div>

              <nav className="recruiter-nav-links" aria-label="Recruiter navigation">
                <button
                  type="button"
                  className={activeNav === 'roles' ? 'recruiter-nav-link active' : 'recruiter-nav-link'}
                  onClick={() => setRecruiterTab('roles')}
                >
                  Roles
                </button>
                <button
                  type="button"
                  className={activeNav === 'list' ? 'recruiter-nav-link active' : 'recruiter-nav-link'}
                  onClick={() => setRecruiterTab('list')}
                >
                  All Interviews
                </button>
                <button
                  type="button"
                  className={activeNav === 'new_role' ? 'recruiter-nav-link active' : 'recruiter-nav-link'}
                  onClick={() => {
                    setLatestLink('');
                    setRecruiterTab('new_role');
                  }}
                >
                  New Role
                </button>
              </nav>
            </div>

            <div className="nav-right">
              <div className="avatar-badge avatar-soft" title={user.full_name}>
                <span>{initial}</span>
              </div>
              <button type="button" className="btn-ghost" onClick={onLogout}>
                Sign out
              </button>
            </div>
          </div>
        </header>

        <main className="container container-recruiter">
          {recruiterTab === 'new_role' ? (
            <div key="recruiter-new-role" className="stage-swap">
              <CreateRoleScreen
                onCreated={handleCreatedRole}
                onCancel={() => setRecruiterTab('roles')}
              />
            </div>
          ) : recruiterTab === 'new_invite' ? (
            <div key="recruiter-new-invite" className="stage-swap">
              <SetupScreen
                role="recruiter"
                onCreated={handleCreatedInvite}
                onCancel={() => setRecruiterTab('list')}
              />
            </div>
          ) : recruiterTab === 'list' ? (
            /* === ALL INTERVIEWS LIST === */
            <div key="recruiter-all-interviews" className="stage-swap">
              <div className="overview-head">
                <div>
                  <h1 className="headline-sm">All interviews</h1>
                  <p className="subtitle" style={{ marginTop: 6 }}>
                    Every candidate interview across all roles and single invites.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setLatestLink('');
                      setRecruiterTab('new_invite');
                    }}
                  >
                    + Single invite
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setLatestLink('');
                      setRecruiterTab('new_role');
                    }}
                  >
                    New role
                  </button>
                </div>
              </div>

              {latestLink && (
                <div className="invite-banner stage-swap">
                  <p className="section-label">Shareable Link Ready</p>
                  <div className="invite-banner-row">
                    <code className="mono invite-url">{latestLink}</code>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void handleCopyUrl(latestLink, 'latest')}
                    >
                      {copiedKey === 'latest' ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                </div>
              )}

              {error && <p className="error-text">{error}</p>}

              {loading ? (
                <p className="subtitle">Loading interviews...</p>
              ) : interviews.length === 0 ? (
                <div className="empty-card">
                  <div className="empty-card-copy">
                    <h2 className="empty-card-title">No interviews yet.</h2>
                    <p className="empty-card-desc">
                      Create a hiring role or send a single invite to begin collecting voice
                      reports.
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
                    <EmptyStateArt />
                  </div>
                </div>
              ) : (
                <div className="session-list">
                  {interviews.map((item, idx) => (
                    <div
                      key={item.id}
                      className="session-card enter-up"
                      style={{ '--stagger': Math.min(idx, 10) } as CSSProperties}
                    >
                      <div className="session-left">
                        <ScoreRing score10={item.overall_score_10} stagger={idx} />
                        <div className="session-info">
                          <div className="session-title">
                            {item.candidate_name || 'Unnamed Candidate'} · {item.role_title}
                          </div>
                          <div className="session-meta">
                            {formatShortDate(item.created_at)} · {item.status}
                          </div>
                        </div>
                      </div>

                      <div className="session-actions">
                        <span className={item.status === 'completed' ? 'pill pill-green' : 'pill'}>
                          {item.status}
                        </span>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() =>
                            void handleCopyUrl(getInviteUrl(item.id), `iv-${item.id}`)
                          }
                        >
                          {copiedKey === `iv-${item.id}` ? 'Copied' : 'Copy link'}
                        </button>
                        {item.status === 'completed' && (
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => onOpenReport(item.id)}
                          >
                            <span>View report</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* === RECRUITING OVERVIEW (2-Column Master-Detail: Open Roles + Candidate Ranking) === */
            <div key="recruiter-overview" className="stage-swap">
              <div className="overview-head">
                <div>
                  <h1 className="headline-sm">Recruiting overview</h1>
                  <p className="subtitle" style={{ marginTop: 6 }}>
                    Track interview activity and review candidates by role.
                  </p>
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setLatestLink('');
                    setRecruiterTab('new_role');
                  }}
                >
                  New role
                </button>
              </div>

              {latestLink && (
                <div className="invite-banner stage-swap">
                  <p className="section-label">Reusable Role Link Ready</p>
                  <div className="invite-banner-row">
                    <code className="mono invite-url">{latestLink}</code>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void handleCopyUrl(latestLink, 'latest')}
                    >
                      {copiedKey === 'latest' ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                </div>
              )}

              {error && <p className="error-text">{error}</p>}

              {loading ? (
                <p className="subtitle">Loading recruiting overview...</p>
              ) : roles.length === 0 ? (
                <div className="empty-card">
                  <div className="empty-card-copy">
                    <h2 className="empty-card-title">Create your first hiring role.</h2>
                    <p className="empty-card-desc">
                      Set the job description, difficulty, and voice once. Share one reusable link
                      with applicants and review ranked candidates here.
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
                    <EmptyStateArt />
                  </div>
                </div>
              ) : (
                <div className="overview-grid">
                  {/* Left Sidebar: Open Roles */}
                  <aside className="open-roles-card">
                    <div className="open-roles-head">
                      <span className="open-roles-title">Open roles</span>
                      <span className="open-roles-count">
                        {roles.length} {roles.length === 1 ? 'role' : 'roles'}
                      </span>
                    </div>

                    <div className="open-roles-list" role="listbox" aria-label="Open roles">
                      {roles.map((r) => {
                        const isSelected = r.id === selectedRoleId;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={isSelected ? 'open-role-item active' : 'open-role-item'}
                            onClick={() => void loadRoleDetail(r.id)}
                          >
                            <div className="open-role-copy">
                              <span className="open-role-name">{r.title}</span>
                              <span className="open-role-sub">
                                {r.completed_count} of {r.applicant_count} completed
                              </span>
                            </div>
                            <span className="open-role-chevron" aria-hidden="true">
                              ›
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="open-roles-foot">Completed interviews / applicants</div>
                  </aside>

                  {/* Right Panel: Selected Role KPIs + Ranked Candidate Table */}
                  <section className="overview-detail">
                    {loadingRoleDetail || !selectedRole ? (
                      <p className="subtitle">Loading role details...</p>
                    ) : (
                      <>
                        <div className="overview-role-head">
                          <div>
                            <h2 className="overview-role-title">{selectedRole.title}</h2>
                            <p className="overview-role-meta">
                              {selectedRole.duration_minutes} mins ·{' '}
                              {formatDifficulty(selectedRole.difficulty)} ·{' '}
                              {selectedRole.interview_type === 'technical'
                                ? 'Technical'
                                : 'Any Role'}
                            </p>
                          </div>

                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() =>
                              void handleCopyUrl(
                                getApplyUrl(selectedRole.token),
                                `copy-role-${selectedRole.id}`,
                              )
                            }
                          >
                            {copiedKey === `copy-role-${selectedRole.id}`
                              ? 'Copied link'
                              : 'Copy role link'}
                          </button>
                        </div>

                        {/* 3 Role KPI Cards */}
                        <div className="overview-kpis">
                          <div className="overview-kpi-card">
                            <div className="overview-kpi-label">Applicants</div>
                            <div className="overview-kpi-val">{roleApplicants.length}</div>
                            <div className="overview-kpi-sub">Applied for this role</div>
                          </div>

                          <div className="overview-kpi-card highlight">
                            <div className="overview-kpi-label">Completed interviews</div>
                            <div className="overview-kpi-val">{roleCompleted.length}</div>
                            <div className="overview-kpi-sub">{completionPct}% of applicants</div>
                          </div>

                          <div className="overview-kpi-card">
                            <div className="overview-kpi-label">Needs review</div>
                            <div className="overview-kpi-val">{needsReviewCount}</div>
                            <div className="overview-kpi-sub">
                              Of {roleCompleted.length} completed interviews
                            </div>
                          </div>
                        </div>

                        {/* Candidate Ranking Table Card */}
                        <div className="ranking-card">
                          <div className="ranking-head">
                            <div>
                              <h3 className="ranking-title">Candidate ranking</h3>
                              <p className="ranking-sub">
                                Completed interviews, highest score first
                              </p>
                            </div>

                            <select
                              aria-label="Filter by review status"
                              className="ranking-filter"
                              value={reviewFilter}
                              onChange={(e) => {
                                setReviewFilter(e.target.value as 'all' | ReviewStatus);
                                setPage(1);
                              }}
                            >
                              <option value="all">All review statuses</option>
                              <option value="needs_review">Needs review</option>
                              <option value="reviewed">Reviewed</option>
                              <option value="shortlisted">Shortlisted</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </div>

                          {filteredApplicants.length === 0 ? (
                            <div className="ranking-empty">
                              {roleApplicants.length === 0
                                ? 'No candidates have applied to this role yet. Share the role link above to begin.'
                                : 'No candidates match the selected review status.'}
                            </div>
                          ) : (
                            <>
                              <div className="ranking-table-wrap">
                                <table className="ranking-table">
                                  <thead>
                                    <tr>
                                      <th>Rank</th>
                                      <th>Candidate</th>
                                      <th>Score / 100 ↓</th>
                                      <th>Interviewed</th>
                                      <th>Review status</th>
                                      <th>Report</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {pageRows.map((cand, idx) => {
                                      const rankNum = String(pageStart + idx + 1).padStart(2, '0');
                                      const score100 =
                                        cand.overall_score_10 !== null
                                          ? Math.round(cand.overall_score_10 * 10)
                                          : null;
                                      const revStatus: ReviewStatus =
                                        cand.review_status || 'needs_review';

                                      return (
                                        <tr key={cand.id}>
                                          <td className="rank-cell mono">{rankNum}</td>
                                          <td>
                                            <div className="rank-cand-name">
                                              {cand.candidate_name || 'Unnamed Applicant'}
                                            </div>
                                            {cand.candidate_email && (
                                              <div className="rank-cand-email">
                                                {cand.candidate_email}
                                              </div>
                                            )}
                                          </td>
                                          <td>
                                            {score100 !== null ? (
                                              <div className="score-bar-cell">
                                                <span className="score-bar-num mono">
                                                  {score100}
                                                </span>
                                                <span className="score-bar-track">
                                                  <span
                                                    className="score-bar-fill"
                                                    style={{ width: `${score100}%` }}
                                                  />
                                                </span>
                                              </div>
                                            ) : (
                                              <span className="rank-muted">In progress</span>
                                            )}
                                          </td>
                                          <td className="rank-date">
                                            {formatDate(cand.created_at)}
                                          </td>
                                          <td>
                                            <select
                                              aria-label={`Review status for ${cand.candidate_name}`}
                                              className={`status-select status-${revStatus}`}
                                              value={revStatus}
                                              onChange={(e) =>
                                                void handleReviewStatusChange(
                                                  cand.id,
                                                  e.target.value as ReviewStatus,
                                                )
                                              }
                                            >
                                              {(
                                                Object.keys(REVIEW_STATUS_LABELS) as ReviewStatus[]
                                              ).map((key) => (
                                                <option key={key} value={key}>
                                                  {REVIEW_STATUS_LABELS[key]}
                                                </option>
                                              ))}
                                            </select>
                                          </td>
                                          <td>
                                            {cand.status === 'completed' ? (
                                              <button
                                                type="button"
                                                className="rank-report-link"
                                                onClick={() => onOpenReport(cand.id)}
                                              >
                                                View report
                                              </button>
                                            ) : (
                                              <span className="rank-muted">Pending</span>
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>

                              <div className="ranking-footer">
                                <span className="ranking-count">
                                  Showing {pageStart + 1}–
                                  {Math.min(pageStart + PAGE_SIZE, filteredApplicants.length)} of{' '}
                                  {filteredApplicants.length}{' '}
                                  {filteredApplicants.length === 1 ? 'candidate' : 'candidates'}
                                </span>

                                <div className="ranking-pager">
                                  <span>
                                    Page {safePage} of {totalPages}
                                  </span>
                                  {safePage > 1 && (
                                    <button
                                      type="button"
                                      className="btn-ghost pager-btn"
                                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    >
                                      Prev
                                    </button>
                                  )}
                                  {safePage < totalPages && (
                                    <button
                                      type="button"
                                      className="btn-ghost pager-btn"
                                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                    >
                                      Next page
                                    </button>
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>

                        <p className="ranking-disclaimer">
                          Interview scores help prioritize review. Open a report to read the
                          interview evidence before making a decision.
                        </p>
                      </>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    );
  }

  // === CANDIDATE PRACTICE WORKSPACE ===
  const visibleCandidateRows = candidateTab === 'reports' ? completedRows : interviews;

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
      <header className="recruiter-topbar">
        <div className="recruiter-topbar-inner">
          <div className="recruiter-topbar-left">
            <div className="brand">
              Mach<span className="brand-dot">.</span>
            </div>

            <nav className="recruiter-nav-links" aria-label="Candidate navigation">
              <button
                type="button"
                className={`recruiter-nav-link${candidateTab === 'practice' ? ' active' : ''}`}
                onClick={() => setCandidateTab('practice')}
              >
                Practice
              </button>
              <button
                type="button"
                className={`recruiter-nav-link${candidateTab === 'reports' ? ' active' : ''}`}
                onClick={() => setCandidateTab('reports')}
              >
                Reports
              </button>
              <button
                type="button"
                className={`recruiter-nav-link${candidateTab === 'new' ? ' active' : ''}`}
                onClick={() => setCandidateTab('new')}
              >
                New Practice
              </button>
            </nav>
          </div>

          <div className="nav-right">
            <div className="avatar-badge avatar-soft" title={user.full_name}>
              <span>{initial}</span>
            </div>
            <button type="button" className="btn-ghost" onClick={onLogout}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="container container-recruiter">
        {candidateTab === 'new' ? (
          <div key="candidate-new" className="stage-swap">
            <SetupScreen
              role="candidate"
              defaultName={user.full_name}
              onCreated={handleCreatedInvite}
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
                className="btn-primary"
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
                      : 'Start your first practice interview.'}
                  </h2>
                  <p className="empty-card-desc">
                    Upload your resume and paste any job description for a live voice interview
                    with Mach.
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
                  <EmptyStateArt />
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
                          {formatShortDate(item.created_at)} · {item.status}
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
