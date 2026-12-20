import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import ApplyRoleScreen from './components/ApplyRoleScreen';
import AuthScreen from './components/AuthScreen';
import CandidateDashboard from './components/CandidateDashboard';
import Dashboard from './components/Dashboard';
import InterviewRoom, { type InterviewResult } from './components/InterviewRoom';
import LandingPage from './components/LandingPage';
import ReportScreen from './components/ReportScreen';
import ResetPasswordScreen from './components/ResetPasswordScreen';
import { getInterview, getMe, getRecruiterInterview, logout } from './lib/api';
import type { CreateInterviewResponse, InterviewDetail, User } from './types/interview';

// Public reusable role application link: /apply/:roleToken
function ApplyRoute() {
  const { roleToken } = useParams<{ roleToken: string }>();
  if (!roleToken) return <Navigate to="/login" replace />;
  return <ApplyRoleScreen roleToken={roleToken} />;
}

// Public direct recruiter invite link: /interview/:interviewId
function InviteRoute() {
  const { interviewId } = useParams<{ interviewId: string }>();
  const [inviteInfo, setInviteInfo] = useState<InterviewDetail | null>(null);
  const [inviteLoading, setInviteLoading] = useState(true);
  const [inviteError, setInviteError] = useState('');
  const [inviteStage, setInviteStage] = useState<'prejoin' | 'live' | 'done'>('prejoin');

  useEffect(() => {
    if (!interviewId) return;
    let active = true;
    async function loadInvite() {
      try {
        const detail = await getInterview(interviewId!);
        if (active) setInviteInfo(detail);
      } catch (err) {
        if (active) {
          setInviteError(err instanceof Error ? err.message : 'Invalid interview link');
        }
      } finally {
        if (active) setInviteLoading(false);
      }
    }
    void loadInvite();
    return () => {
      active = false;
    };
  }, [interviewId]);

  if (inviteLoading) {
    return <div className="page-shell center-screen">Loading interview invite...</div>;
  }

  if (inviteError || !inviteInfo) {
    return (
      <div className="page-shell center-screen">
        <div className="frame" style={{ maxWidth: 420, textAlign: 'center' }}>
          <p className="section-label">Invalid Link</p>
          <p className="subtitle">{inviteError || 'This interview link could not be found.'}</p>
        </div>
      </div>
    );
  }

  if (inviteStage === 'live') {
    return (
      <InterviewRoom
        interviewId={inviteInfo.id}
        candidateName={inviteInfo.candidate_name || 'Candidate'}
        onEnded={() => setInviteStage('done')}
      />
    );
  }

  if (inviteStage === 'done' || inviteInfo.status === 'completed') {
    const firstName = inviteInfo.candidate_name?.trim().split(/\s+/)[0] || '';
    return (
      <div className="page-shell center-screen">
        <div className="frame enter-up" style={{ maxWidth: 460 }}>
          <div className="brand brand-lg">
            Mach<span className="brand-dot">.</span>
          </div>
          <h1 className="headline-sm">
            {firstName ? `Thanks, ${firstName}.` : 'Thanks!'}{' '}
            <span className="headline-muted-inline">Good luck!</span>
          </h1>
          <p className="subtitle" style={{ marginTop: 12 }}>
            Your interview for <strong>{inviteInfo.role_title}</strong> is complete. You can safely
            close this tab.
          </p>
        </div>
      </div>
    );
  }

  const firstName = inviteInfo.candidate_name?.trim().split(/\s+/)[0] || '';

  return (
    <div className="page-shell invite-page">
      <header className="invite-topbar">
        <div className="brand">
          Mach<span className="brand-dot">.</span>
        </div>
        <span className="invite-portal-tag">Candidate Portal</span>
      </header>

      <main className="invite-stage">
        <div className="invite-grid">
          <div className="invite-left">
            <p className="invite-eyebrow enter-up" style={{ '--stagger': 0 } as React.CSSProperties}>
              Interview Invitation
            </p>

            <h1 className="invite-title enter-up" style={{ '--stagger': 1 } as React.CSSProperties}>
              {inviteInfo.role_title}
            </h1>

            <p className="invite-greeting enter-up" style={{ '--stagger': 2 } as React.CSSProperties}>
              {firstName
                ? `Hi ${firstName}, you\u2019re invited to an interview.`
                : 'You\u2019re invited to an interview.'}
            </p>

            <div
              className="invite-divider enter-up"
              style={{ '--stagger': 3 } as React.CSSProperties}
            />

            <div
              className="invite-meta-grid enter-up"
              style={{ '--stagger': 4 } as React.CSSProperties}
            >
              <div>
                <div className="invite-meta-label">Duration</div>
                <div className="invite-meta-val">
                  {inviteInfo.duration_minutes ?? 10} minutes
                </div>
              </div>

              <div>
                <div className="invite-meta-label">Format</div>
                <div className="invite-meta-val">Voice interview</div>
              </div>
            </div>

            <div
              className="invite-cta-wrap enter-up"
              style={{ '--stagger': 5 } as React.CSSProperties}
            >
              <button
                type="button"
                className="btn-accent invite-start-btn"
                onClick={() => setInviteStage('live')}
              >
                <span>Start interview</span>
                <span className="arrow-nudge" aria-hidden="true">
                  →
                </span>
              </button>
            </div>
          </div>

          <aside
            className="invite-setup-card enter-up"
            style={{ '--stagger': 3 } as React.CSSProperties}
          >
            <p className="invite-eyebrow">Quick Setup</p>
            <h2 className="invite-setup-title">Before you begin</h2>

            <div className="invite-setup-list">
              <div className="invite-setup-item">
                <span className="invite-step-num">01</span>
                <div>
                  <div className="invite-step-title">Find a quiet spot</div>
                  <p className="invite-step-desc">
                    Choose a place where you can speak without interruptions.
                  </p>
                </div>
              </div>

              <div className="invite-setup-item">
                <span className="invite-step-num">02</span>
                <div>
                  <div className="invite-step-title">Use headphones if you can</div>
                  <p className="invite-step-desc">
                    They can help you hear the interviewer clearly.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>

      <footer className="invite-footer">
        <div className="invite-footer-inner">
          <span className="invite-disclosure-label">Interview Disclosure</span>
          <span className="invite-disclosure-text">
            An AI interviewer conducts this interview. Your camera stays on for integrity
            verification, and your transcript, periodic snapshots, and focus telemetry are shared
            with the hiring team for human review.
          </span>
        </div>
      </footer>
    </div>
  );
}

// Authenticated practice interview room: /candidate/interview/:interviewId
function PracticeInterviewRoute({ user }: { user: User }) {
  const { interviewId } = useParams<{ interviewId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as { roleTitle?: string; candidateName?: string } | null) ?? {};

  const [doneResult, setDoneResult] = useState<InterviewResult | null>(null);
  const [loadingResults, setLoadingResults] = useState(false);

  if (!interviewId) return <Navigate to="/candidate" replace />;

  const candidateName = state.candidateName || user.full_name || 'Candidate';
  const roleTitle = state.roleTitle || 'Practice Interview';

  async function handleViewResults() {
    setLoadingResults(true);
    let preloadedDetail: InterviewDetail | null = null;
    try {
      // Single long-wait request (server awaits background scoring via asyncio.Event — zero polling spam)
      let detail = await getInterview(interviewId!, { wait: true });
      if (!detail.scorecard && detail.scoring_status === 'scoring') {
        detail = await getInterview(interviewId!, { wait: true });
      }
      preloadedDetail = detail;
    } catch {
      // Proceed to report page anyway
    } finally {
      setLoadingResults(false);
      navigate(`/reports/${interviewId}`, {
        state: preloadedDetail ? { preloadedDetail } : undefined,
      });
    }
  }

  if (doneResult) {
    const firstName = candidateName.trim().split(/\s+/)[0] || '';
    return (
      <div className="page-shell center-screen">
        <div className="frame enter-up" style={{ maxWidth: 460, width: '100%' }}>
          <div className="brand brand-lg">
            Mach<span className="brand-dot">.</span>
          </div>
          <h1 className="headline-sm">
            {firstName ? `Thanks, ${firstName}.` : 'Thanks!'}{' '}
            <span className="headline-muted-inline">Good luck!</span>
          </h1>
          <p className="subtitle" style={{ marginTop: 12, marginBottom: 24 }}>
            Your practice interview for <strong>{roleTitle}</strong> is complete.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-accent"
              disabled={loadingResults}
              onClick={handleViewResults}
            >
              <span>{loadingResults ? 'Loading results...' : 'See your results'}</span>
              {!loadingResults && (
                <span className="arrow-nudge" aria-hidden="true">
                  →
                </span>
              )}
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={loadingResults}
              onClick={() => navigate('/candidate')}
            >
              Back to dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <InterviewRoom
      interviewId={interviewId}
      candidateName={candidateName}
      onEnded={(result) => setDoneResult(result)}
    />
  );
}

// Report route (works on direct link & refresh): /reports/:interviewId
function ReportRoute({ user }: { user: User }) {
  const { interviewId } = useParams<{ interviewId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const preloaded =
    (location.state as { preloadedDetail?: InterviewDetail } | null)?.preloadedDetail ?? null;
  const hasMatchingPreload = Boolean(preloaded && preloaded.id === interviewId);

  const [detail, setDetail] = useState<InterviewDetail | null>(
    hasMatchingPreload ? preloaded : null,
  );
  const [loading, setLoading] = useState(!hasMatchingPreload);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!interviewId || hasMatchingPreload) return;
    let active = true;
    async function loadReport() {
      try {
        const data =
          user.role === 'recruiter'
            ? await getRecruiterInterview(interviewId!)
            : await getInterview(interviewId!, { wait: true });
        if (active) setDetail(data);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not load report');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadReport();
    return () => {
      active = false;
    };
  }, [interviewId, user.role, hasMatchingPreload]);

  const fallbackHome = user.role === 'recruiter' ? '/recruiter/roles' : '/candidate/reports';

  if (loading) {
    return <div className="page-shell center-screen">Loading interview report...</div>;
  }

  if (error || !detail) {
    return (
      <div className="page-shell center-screen">
        <div className="frame" style={{ maxWidth: 420, textAlign: 'center' }}>
          <p className="section-label">Report Unavailable</p>
          <p className="subtitle" style={{ marginBottom: 18 }}>
            {error || 'This report could not be loaded.'}
          </p>
          <button type="button" className="btn-primary" onClick={() => navigate(fallbackHome)}>
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <ReportScreen
      roleTitle={detail.role_title}
      candidateName={detail.candidate_name || 'Candidate'}
      isRecruiter={user.role === 'recruiter'}
      interviewType={detail.interview_type ?? 'general'}
      scorecard={detail.scorecard ?? null}
      transcript={detail.transcript ?? []}
      answerNotes={detail.answer_notes ?? []}
      integrityEvents={detail.integrity_events ?? []}
      proctorSnapshots={detail.proctor_snapshots ?? []}
      proctorReport={detail.proctor_report ?? detail.scorecard?.proctor_report ?? null}
      onBack={() => navigate(fallbackHome)}
    />
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const isPublicPath =
    location.pathname.startsWith('/interview/') ||
    location.pathname.startsWith('/apply/') ||
    location.pathname.startsWith('/reset-password');

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(!isPublicPath);

  useEffect(() => {
    if (isPublicPath) {
      setAuthLoading(false);
      return;
    }

    let active = true;
    async function checkAuth() {
      try {
        const me = await getMe();
        if (active) setUser(me);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    }
    void checkAuth();
    return () => {
      active = false;
    };
  }, [isPublicPath]);

  const homePath = user ? (user.role === 'recruiter' ? '/recruiter/roles' : '/candidate') : '/login';

  async function handleLogout() {
    await logout();
    setUser(null);
    navigate('/login', { replace: true });
  }

  function handleAuthenticated(nextUser: User) {
    setUser(nextUser);
    navigate(nextUser.role === 'recruiter' ? '/recruiter/roles' : '/candidate', { replace: true });
  }

  function handleStartPractice(res: CreateInterviewResponse, candidateName: string) {
    navigate(`/candidate/interview/${res.interview_id}`, {
      state: {
        roleTitle: res.role_title || 'Practice Interview',
        candidateName,
      },
    });
  }

  function handleOpenReport(interviewId: string) {
    navigate(`/reports/${interviewId}`);
  }

  return (
    <Routes>
      {/* Public landing page */}
      <Route path="/" element={<LandingPage user={user} />} />

      {/* Public shareable candidate links & password reset (work without auth) */}
      <Route path="/apply/:roleToken" element={<ApplyRoute />} />
      <Route path="/interview/:interviewId" element={<InviteRoute />} />
      <Route path="/reset-password" element={<ResetPasswordScreen />} />

      {/* Auth route */}
      <Route
        path="/login"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : user ? (
            <Navigate to={homePath} replace />
          ) : (
            <AuthScreen onAuthenticated={handleAuthenticated} />
          )
        }
      />

      {/* Candidate routes */}
      <Route
        path="/candidate"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'candidate' ? (
            <Navigate to="/recruiter/roles" replace />
          ) : (
            <CandidateDashboard
              user={user}
              activeTab="practice"
              onStartPractice={handleStartPractice}
              onOpenReport={handleOpenReport}
              onLogout={handleLogout}
            />
          )
        }
      />
      <Route
        path="/candidate/reports"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'candidate' ? (
            <Navigate to="/recruiter/roles" replace />
          ) : (
            <CandidateDashboard
              user={user}
              activeTab="reports"
              onStartPractice={handleStartPractice}
              onOpenReport={handleOpenReport}
              onLogout={handleLogout}
            />
          )
        }
      />
      <Route
        path="/candidate/new"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'candidate' ? (
            <Navigate to="/recruiter/roles" replace />
          ) : (
            <CandidateDashboard
              user={user}
              activeTab="new"
              onStartPractice={handleStartPractice}
              onOpenReport={handleOpenReport}
              onLogout={handleLogout}
            />
          )
        }
      />
      <Route
        path="/candidate/interview/:interviewId"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : (
            <PracticeInterviewRoute user={user} />
          )
        }
      />

      {/* Recruiter routes */}
      <Route path="/recruiter" element={<Navigate to="/recruiter/roles" replace />} />
      <Route
        path="/recruiter/roles"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'recruiter' ? (
            <Navigate to="/candidate" replace />
          ) : (
            <Dashboard
              user={user}
              activeTab="roles"
              onStartPractice={handleStartPractice}
              onOpenReport={handleOpenReport}
              onLogout={handleLogout}
            />
          )
        }
      />
      <Route
        path="/recruiter/interviews"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'recruiter' ? (
            <Navigate to="/candidate" replace />
          ) : (
            <Dashboard
              user={user}
              activeTab="list"
              onStartPractice={handleStartPractice}
              onOpenReport={handleOpenReport}
              onLogout={handleLogout}
            />
          )
        }
      />
      <Route
        path="/recruiter/new-role"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'recruiter' ? (
            <Navigate to="/candidate" replace />
          ) : (
            <Dashboard
              user={user}
              activeTab="new_role"
              onStartPractice={handleStartPractice}
              onOpenReport={handleOpenReport}
              onLogout={handleLogout}
            />
          )
        }
      />
      <Route
        path="/recruiter/new-interview"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : user.role !== 'recruiter' ? (
            <Navigate to="/candidate" replace />
          ) : (
            <Dashboard
              user={user}
              activeTab="new_invite"
              onStartPractice={handleStartPractice}
              onOpenReport={handleOpenReport}
              onLogout={handleLogout}
            />
          )
        }
      />

      {/* Shared Report route (supports direct URL & refresh) */}
      <Route
        path="/reports/:interviewId"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : !user ? (
            <Navigate to="/login" replace />
          ) : (
            <ReportRoute user={user} />
          )
        }
      />

      {/* Default & catch-all */}
      <Route
        path="*"
        element={
          authLoading ? (
            <div className="page-shell center-screen">Loading Mach...</div>
          ) : (
            <Navigate to={homePath} replace />
          )
        }
      />
    </Routes>
  );
}
