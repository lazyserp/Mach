import { useEffect, useState } from 'react';
import AuthScreen from './components/AuthScreen';
import InterviewRoom, { type InterviewResult } from './components/InterviewRoom';
import SetupScreen from './components/SetupScreen';
import { getMe, logout } from './lib/api';
import type { CreateInterviewResponse, User } from './types/interview';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Tracks which interview is currently live (or just finished)
  const [activeInterview, setActiveInterview] = useState<{
    id: string;
    candidateName: string;
  } | null>(null);
  const [result, setResult] = useState<InterviewResult | null>(null);

  // Runs once when the app opens to check if the user is already logged in
  useEffect(() => {
    async function loadUser() {
      try {
        const loggedInUser = await getMe();
        setUser(loggedInUser);
      } catch {
        setUser(null);
      }
      setLoading(false);
    }

    loadUser();
  }, []);

  async function handleLogout() {
    await logout();
    setUser(null);
    setActiveInterview(null);
    setResult(null);
  }

  function handleInterviewCreated(res: CreateInterviewResponse, candidateName: string) {
    setResult(null);
    setActiveInterview({ id: res.interview_id, candidateName });
  }

  function handleInterviewEnded(interviewResult: InterviewResult) {
    setActiveInterview(null);
    setResult(interviewResult);
  }

  // 1. Show loading while checking the login cookie
  if (loading) {
    return <div className="page-shell center-screen">Loading Mach...</div>;
  }

  // 2. If not logged in, show the Login / Register page
  if (!user) {
    return <AuthScreen onAuthenticated={setUser} />;
  }

  // 3. If an interview is active, show the full-screen Live Interview Room
  if (activeInterview) {
    return (
      <InterviewRoom
        interviewId={activeInterview.id}
        candidateName={activeInterview.candidateName}
        onEnded={handleInterviewEnded}
      />
    );
  }

  // 4. Pick a simple title for the top bar based on account type
  let workspaceTitle = 'Candidate Practice';
  if (user.role === 'recruiter') {
    workspaceTitle = user.company_name || 'Recruiter Workspace';
  }

  // 5. Logged-in view (Setup form, or temporary test result box after ending a call)
  return (
    <div className="page-shell">
      <header className="app-header">
        <div className="topbar-left">
          <div className="brand">
            Mach<span className="brand-dot">.</span>
          </div>
          <div className="topbar-divider" />
          <span className="topbar-role">{workspaceTitle}</span>
        </div>

        <div className="topbar-right">
          <span className="pill">{user.full_name} ({user.role})</span>
          <button type="button" className="btn-ghost" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      {result ? (
        <div className="container">
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Interview Finished</h2>
            {result.closingNote && <p className="subtitle">{result.closingNote}</p>}

            {result.scorecard && (
              <p style={{ marginTop: 16 }}>
                <strong>Score:</strong> {result.scorecard.overall_score_10} / 10 ·{' '}
                <strong>Recommendation:</strong> {result.scorecard.recommendation}
              </p>
            )}

            <p className="subtitle" style={{ marginTop: 12 }}>
              Recorded {result.transcript.length} transcript turns.
            </p>

            <button
              type="button"
              className="btn-primary"
              style={{ marginTop: 20 }}
              onClick={() => setResult(null)}
            >
              Start another interview
            </button>
          </div>
        </div>
      ) : (
        <SetupScreen onCreated={handleInterviewCreated} />
      )}
    </div>
  );
}
