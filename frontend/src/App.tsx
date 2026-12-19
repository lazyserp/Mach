import { useEffect, useState } from 'react';
import ApplyRoleScreen from './components/ApplyRoleScreen';
import AuthScreen from './components/AuthScreen';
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
    roleTitle: string;
    candidateName: string;
    isRecruiter: boolean;
    scorecard: InterviewDetail['scorecard'];
    transcript: NonNullable<InterviewDetail['transcript']>;
    closingNote?: string | null;
  } | null>(null);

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
      return (
        <div className="page-shell center-screen">
          <div className="frame" style={{ maxWidth: 460 }}>
            <div className="brand brand-lg">
              Mach<span className="brand-dot">.</span>
            </div>
            <h1 className="headline-sm">
              Interview submitted.{' '}
              <span className="headline-muted-inline">Thank you for your time.</span>
            </h1>
            <p className="subtitle" style={{ marginTop: 12 }}>
              Your responses for <strong>{inviteInfo.role_title}</strong> have been saved and sent
              to the hiring team. You can safely close this tab.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="page-shell">
        <div className="container auth-box">
          <div className="page-intro">
            <div className="brand brand-lg">
              Mach<span className="brand-dot">.</span>
            </div>
            <p className="section-label">Invited Technical Screen</p>
            <h1 className="headline-sm">
              {inviteInfo.role_title}.{' '}
              <span className="headline-muted-inline">
                {inviteInfo.candidate_name ? `Welcome, ${inviteInfo.candidate_name}.` : 'Ready to begin.'}
              </span>
            </h1>
          </div>

          <div className="frame">
            <div className="meta-row">
              <span className="meta-label">Interviewer</span>
              <span className="meta-dots" />
              <span className="meta-value">Mach AI (Voice)</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Planned Questions</span>
              <span className="meta-dots" />
              <span className="meta-value">{inviteInfo.total_questions ?? 6}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Duration</span>
              <span className="meta-dots" />
              <span className="meta-value">{inviteInfo.duration_minutes ?? 10} mins</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Audio Tip</span>
              <span className="meta-dots" />
              <span className="meta-value">Headphones recommended</span>
            </div>

            <p className="report-caveat" style={{ marginTop: 18 }}>
              You will speak with an AI interviewer. Your transcript and basic browser focus signals
              are shared with the hiring team for human review.
            </p>

            <button
              type="button"
              className="btn-accent full-width"
              onClick={() => setInviteStage('live')}
            >
              <span>Enter Interview Room</span>
              <span>→</span>
            </button>
          </div>
        </div>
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
      roleTitle: finished?.roleTitle || 'Practice Interview',
      candidateName: finished?.candidateName || user?.full_name || 'Candidate',
      isRecruiter: false,
      scorecard: result.scorecard,
      transcript: result.transcript,
      closingNote: result.closingNote,
    });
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
    return (
      <div className="page-shell center-screen">
        <div className="frame enter-up" style={{ maxWidth: 460, width: '100%' }}>
          <div className="brand brand-lg">
            Mach<span className="brand-dot">.</span>
          </div>
          <p className="section-label">Session Complete</p>
          <h1 className="headline-sm">
            Interview ended.{' '}
            <span className="headline-muted-inline">Click below to see your results.</span>
          </h1>
          <p className="subtitle" style={{ marginTop: 12, marginBottom: 24 }}>
            Your transcript and practice scorecard for <strong>{pendingPracticeReport.roleTitle}</strong>{' '}
            are ready.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-accent"
              onClick={() => {
                setOpenReport(pendingPracticeReport);
                setPendingPracticeReport(null);
              }}
            >
              <span>See your results</span>
              <span className="arrow-nudge" aria-hidden="true">
                →
              </span>
            </button>
            <button
              type="button"
              className="btn-ghost"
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

  return (
    <Dashboard
      user={user}
      onStartPractice={handleStartPractice}
      onOpenReport={handleOpenReport}
      onLogout={handleLogout}
    />
  );
}
