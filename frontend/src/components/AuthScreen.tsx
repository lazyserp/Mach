import { useState, type FormEvent } from 'react';
import { login, register } from '../lib/api';
import type { User, UserRole } from '../types/interview';

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
}

export default function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<UserRole>('candidate');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        tab === 'login'
          ? await login({ email, password })
          : await register({
              email,
              password,
              full_name: fullName.trim(),
              role,
              company_name: role === 'recruiter' ? companyName.trim() : '',
            });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-shell">
      <div className="container" style={{ maxWidth: 460 }}>
        <div style={{ marginBottom: 24 }}>
          <div className="brand" style={{ fontSize: '1.6rem', marginBottom: 6 }}>
            Mach<span className="brand-dot">.</span>
          </div>
          <p style={{ color: 'var(--muted)', margin: 0, fontSize: '0.92rem' }}>
            {tab === 'login'
              ? 'Sign in to run or practice live AI technical interviews.'
              : 'Create a candidate or recruiter account to get started.'}
          </p>
        </div>

        <form className="card" onSubmit={handleSubmit}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 8,
              marginBottom: 20,
              padding: 4,
              background: '#0a0a0a',
              borderRadius: 12,
              border: '1px solid var(--border)',
            }}
          >
            {(['login', 'register'] as const).map((nextTab) => {
              const active = tab === nextTab;
              return (
                <button
                  key={nextTab}
                  type="button"
                  onClick={() => {
                    setTab(nextTab);
                    setError(null);
                  }}
                  style={{
                    border: 'none',
                    borderRadius: 9,
                    padding: '9px 12px',
                    cursor: 'pointer',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    background: active ? 'var(--surface-2)' : 'transparent',
                    color: active ? 'var(--text)' : 'var(--muted)',
                  }}
                >
                  {nextTab === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              );
            })}
          </div>

          {tab === 'register' && (
            <>
              <div className="field">
                <label>I am a</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {(
                    [
                      { value: 'candidate', label: 'Candidate', hint: 'Practice interviews' },
                      { value: 'recruiter', label: 'Recruiter', hint: 'Screen applicants' },
                    ] as const
                  ).map((opt) => {
                    const selected = role === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setRole(opt.value)}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 10,
                          cursor: 'pointer',
                          border: `1px solid ${selected ? 'var(--gold)' : 'var(--border)'}`,
                          background: selected ? 'rgba(245, 176, 65, 0.08)' : '#0a0a0a',
                          color: 'var(--text)',
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{opt.label}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field">
                <label htmlFor="full-name">Full Name</label>
                <input
                  id="full-name"
                  type="text"
                  required
                  placeholder="e.g. Aman Jha"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              {role === 'recruiter' && (
                <div className="field">
                  <label htmlFor="company-name">Company Name</label>
                  <input
                    id="company-name"
                    type="text"
                    placeholder="e.g. Acme Labs"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>
              )}
            </>
          )}

          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <p style={{ color: 'var(--coral)', fontSize: '0.88rem', marginTop: 0 }}>{error}</p>
          )}

          <button
            type="submit"
            className="btn-primary"
            disabled={loading}
            style={{ width: '100%', marginTop: 4 }}
          >
            {loading
              ? tab === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : tab === 'login'
                ? 'Sign in'
                : `Create ${role} account`}
          </button>
        </form>
      </div>
    </div>
  );
}
