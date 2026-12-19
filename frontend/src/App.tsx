import { useEffect, useState } from 'react';
import ApplyRoleScreen from './components/ApplyRoleScreen';
import AuthScreen from './components/AuthScreen';
import CandidateDashboard from './components/CandidateDashboard';
import Dashboard from './components/Dashboard';
import InterviewRoom, { type InterviewResult } from './components/InterviewRoom';
import ReportScreen from './components/ReportScreen';
import { getInterview, getMe, getRecruiterInterview, logout } from './lib/api';
import type { CreateInterviewResponse, InterviewDetail, User } from './types/interview';

// Checks if the browser URL is a direct recruiter invite link: /interview/<id>
function getInviteIdFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/interview\/([^/]+)$/);
  return match ? match[1] : null;
}

// Checks if the browser URL is a reusable role application link: /apply/<role_token>
function getApplyTokenFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/apply\/([^/]+)$/);
  return match ? match[1] : null;
}

export default function App() {
  const applyToken = getApplyTokenFromUrl();
  const inviteId = getInviteIdFromUrl();

  // Direct Invite Link state (account-free candidate flow)
  const [inviteInfo, setInviteInfo] = useState<InterviewDetail | null>(null);
  const [inviteLoading, setInviteLoading] = useState(Boolean(inviteId));
  const [inviteError, setInviteError] = useState('');
  const [inviteStage, setInviteStage] = useState<'prejoin' | 'live' | 'done'>('prejoin');

  // Authenticated app state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(!inviteId && !applyToken);
  const [activeInterview, setActiveInterview] = useState<{
    id: string;
    roleTitle: string;
    candidateName: string;
  } | null>(null);
  const [openReport, setOpenReport] = useState<{
    roleTitle: string;
    candidateName: string;
    isRecruiter: boolean;
    scorecard: InterviewDetail['scorecard'];
    transcript: NonNullable<InterviewDetail['transcript']>;
    answerNotes?: InterviewDetail['answer_notes'];
    integrityEvents?: InterviewDetail['integrity_events'];
    closingNote?: string | null;
  } | null>(null);
  const [pendingPracticeReport, setPendingPracticeReport] = useState<{
    interviewId?: string;
    roleTitle: string;
    candidateName: string;
    isRecruiter: boolean;
    scorecard: InterviewDetail['scorecard'];
    transcript: NonNullable<InterviewDetail['transcript']>;
    closingNote?: string | null;
  } | null>(null);
  const [loadingPracticeResults, setLoadingPracticeResults] = useState(false);

  // 1. Load direct invite info if opened via /interview/<id>
  useEffect(() => {
    if (!inviteId) return;

    async function loadInvite() {
      try {
        const detail = await getInterview(inviteId!);
        setInviteInfo(detail);
      } catch (err) {
        setInviteError(err instanceof Error ? err.message : 'Interview link not found');
      }
      setInviteLoading(false);
    }

    loadInvite();
  }, [inviteId]);

  // 2. Otherwise check if the user already has a login cookie
  useEffect(() => {
    if (inviteId || applyToken) return;

    async function loadUser() {
      try {
        const loggedInUser = await getMe();
        setUser(loggedInUser);
      } catch {
        setUser(null);
      }
      setAuthLoading(false);
    }

    loadUser();
  }, [inviteId]);

  // === REUSABLE ROLE APPLY LINK FLOW (/apply/:role_token — no login required) ===
  if (applyToken) {
    return <ApplyRoleScreen roleToken={applyToken} />;
  }

  // === DIRECT INVITE LINK FLOW (/interview/:id — no login required) ===
  if (inviteId) {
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
              Your interview for <strong>{inviteInfo.role_title}</strong> is complete. You can
              safely close this tab.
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
              <p
                className="invite-eyebrow enter-up"
                style={{ '--stagger': 0 } as React.CSSProperties}
              >
                Interview Invitation
              </p>

              <h1
                className="invite-title enter-up"
                style={{ '--stagger': 1 } as React.CSSProperties}
              >
                {inviteInfo.role_title}
              </h1>

              <p
                className="invite-greeting enter-up"
                style={{ '--stagger': 2 } as React.CSSProperties}
              >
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
              An AI interviewer conducts this interview. Your transcript and tab focus are shared
              with the hiring team.
            </span>
          </div>
        </footer>
      </div>
    );
  }

  // === AUTHENTICATED APP FLOW ===
  async function handleLogout() {
    await logout();
    setUser(null);
    setActiveInterview(null);
    setPendingPracticeReport(null);
    setOpenReport(null);
  }

  function handleStartPractice(res: CreateInterviewResponse, candidateName: string) {
    setOpenReport(null);
    setPendingPracticeReport(null);
    setActiveInterview({
      id: res.interview_id,
      roleTitle: res.role_title || 'Practice Interview',
      candidateName,
    });
  }

  function handlePracticeEnded(result: InterviewResult) {
    const finished = activeInterview;
    setActiveInterview(null);
    setPendingPracticeReport({
      interviewId: finished?.id,
      roleTitle: finished?.roleTitle || 'Practice Interview',
      candidateName: finished?.candidateName || user?.full_name || 'Candidate',
      isRecruiter: false,
      scorecard: result.scorecard,
      transcript: result.transcript,
      closingNote: result.closingNote,
    });
  }

  async function handleViewPracticeResults() {
    if (!pendingPracticeReport) return;
    if (pendingPracticeReport.scorecard || !pendingPracticeReport.interviewId) {
      setOpenReport(pendingPracticeReport);
      setPendingPracticeReport(null);
      return;
    }

    // Background scoring may still be finishing for a few seconds; poll briefly for scorecard
    setLoadingPracticeResults(true);
    let latest = pendingPracticeReport;
    try {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const detail = await getInterview(pendingPracticeReport.interviewId);
        latest = {
          ...latest,
          scorecard: detail.scorecard ?? latest.scorecard,
          transcript: detail.transcript?.length ? detail.transcript : latest.transcript,
        };
        if (detail.scorecard || !latest.transcript.length) {
          break;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
      }
    } catch {
      // Fall back to whatever transcript/scorecard we already have
    } finally {
      setLoadingPracticeResults(false);
      setOpenReport(latest);
      setPendingPracticeReport(null);
    }
  }

  async function handleOpenReport(interviewId: string) {
    if (!user) return;
    try {
      const detail =
        user.role === 'recruiter'
          ? await getRecruiterInterview(interviewId)
          : await getInterview(interviewId);

      setOpenReport({
        roleTitle: detail.role_title,
        candidateName: detail.candidate_name || 'Candidate',
        isRecruiter: user.role === 'recruiter',
        scorecard: detail.scorecard ?? null,
        transcript: detail.transcript ?? [],
        answerNotes: detail.answer_notes ?? [],
        integrityEvents: detail.integrity_events ?? [],
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not load report');
    }
  }

  if (authLoading) {
    return <div className="page-shell center-screen">Loading Mach...</div>;
  }

  if (!user) {
    return <AuthScreen onAuthenticated={setUser} />;
  }

  if (activeInterview) {
    return (
      <InterviewRoom
        interviewId={activeInterview.id}
        candidateName={activeInterview.candidateName}
        onEnded={handlePracticeEnded}
      />
    );
  }

  if (pendingPracticeReport) {
    const practiceFirstName = pendingPracticeReport.candidateName?.trim().split(/\s+/)[0] || '';
    return (
      <div className="page-shell center-screen">
        <div className="frame enter-up" style={{ maxWidth: 460, width: '100%' }}>
          <div className="brand brand-lg">
            Mach<span className="brand-dot">.</span>
          </div>
          <h1 className="headline-sm">
            {practiceFirstName ? `Thanks, ${practiceFirstName}.` : 'Thanks!'}{' '}
            <span className="headline-muted-inline">Good luck!</span>
          </h1>
          <p className="subtitle" style={{ marginTop: 12, marginBottom: 24 }}>
            Your practice interview for <strong>{pendingPracticeReport.roleTitle}</strong> is
            complete.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-accent"
              disabled={loadingPracticeResults}
              onClick={handleViewPracticeResults}
            >
              <span>{loadingPracticeResults ? 'Loading results...' : 'See your results'}</span>
              {!loadingPracticeResults && (
                <span className="arrow-nudge" aria-hidden="true">
                  →
                </span>
              )}
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={loadingPracticeResults}
              onClick={() => setPendingPracticeReport(null)}
            >
              Back to dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (openReport) {
    return (
      <ReportScreen
        roleTitle={openReport.roleTitle}
        candidateName={openReport.candidateName}
        isRecruiter={openReport.isRecruiter}
        scorecard={openReport.scorecard ?? null}
        transcript={openReport.transcript}
        answerNotes={openReport.answerNotes}
        integrityEvents={openReport.integrityEvents}
        closingNote={openReport.closingNote}
        onBack={() => setOpenReport(null)}
      />
    );
  }

  if (user.role === 'candidate') {
    return (
      <CandidateDashboard
        user={user}
        onStartPractice={handleStartPractice}
        onOpenReport={handleOpenReport}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <Dashboard
      user={user}
      onStartPractice={handleStartPractice}
      onOpenReport={handleOpenReport}
      onLogout={handleLogout}
    />
  );
}
