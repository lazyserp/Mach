import { useEffect, useState } from 'react';
import AuthScreen from './components/AuthScreen';
import SetupScreen from './components/SetupScreen';
import { getMe, logout } from './lib/api';
import type { User } from './types/interview';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      setUser(null);
    }
  }

  if (checkingAuth) {
    return (
      <div
        className="page-shell"
        style={{ alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}
      >
        Loading Mach...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={setUser} />;
  }

  return (
    <div className="page-shell">
      <header
        className="topbar"
        style={{
          padding: '16px 28px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
        }}
      >
        <div className="topbar-left">
          <div className="brand">
            Mach<span className="brand-dot">.</span>
          </div>
          <div className="topbar-divider" />
          <span className="topbar-role">
            {user.role === 'recruiter'
              ? user.company_name || 'Recruiter Workspace'
              : 'Candidate Practice'}
          </span>
        </div>

        <div className="topbar-right">
          <span className="pill">
            {user.full_name} · {user.role}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            style={{
              background: 'transparent',
              border: '1px solid var(--border)',
              color: 'var(--muted)',
              borderRadius: 999,
              padding: '7px 14px',
              fontSize: '0.84rem',
              cursor: 'pointer',
            }}
          >
            Sign out
          </button>
        </div>
      </header>

      <SetupScreen
        onCreated={(res, candidateName) => {
          console.log('Interview created:', res, candidateName);
          alert(`Interview created! ID: ${res.interview_id}`);
        }}
      />
    </div>
  );
}
