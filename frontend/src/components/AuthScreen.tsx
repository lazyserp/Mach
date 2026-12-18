import { useState } from 'react';
import { login, register } from '../lib/api';
import type { User, UserRole } from '../types/interview';

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
}

export default function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  // Switch between "Sign In" and "Create Account"
  const [isRegister, setIsRegister] = useState(false);

  // Form inputs
  const [role, setRole] = useState<UserRole>('candidate');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // UI status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function switchTab(registerMode: boolean) {
    setIsRegister(registerMode);
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let user: User;

      if (isRegister) {
        user = await register({
          email,
          password,
          full_name: fullName.trim(),
          role,
          company_name: role === 'recruiter' ? companyName.trim() : '',
        });
      } else {
        user = await login({ email, password });
      }

      onAuthenticated(user);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Something went wrong');
      }
    }

    setLoading(false);
  }

  let buttonText = 'Sign in';
  if (loading && isRegister) buttonText = 'Creating account...';
  else if (loading) buttonText = 'Signing in...';
  else if (isRegister) buttonText = `Create ${role} account`;

  return (
    <div className="page-shell">
      <div className="container auth-box">
        <div className="page-intro">
          <div className="brand brand-lg">
            Mach<span className="brand-dot">.</span>
          </div>
          <p className="subtitle">
            {isRegister
              ? 'Create a candidate or recruiter account.'
              : 'Sign in to run or practice AI technical interviews.'}
          </p>
        </div>

        <form className="card" onSubmit={handleSubmit}>
          <div className="auth-tabs">
            <button
              type="button"
              className={!isRegister ? 'auth-tab active' : 'auth-tab'}
              onClick={() => switchTab(false)}
            >
              Sign In
            </button>

            <button
              type="button"
              className={isRegister ? 'auth-tab active' : 'auth-tab'}
              onClick={() => switchTab(true)}
            >
              Create Account
            </button>
          </div>

          {isRegister && (
            <div>
              <div className="field">
                <label>I am a</label>
                <div className="role-grid">
                  <button
                    type="button"
                    className={role === 'candidate' ? 'role-btn selected' : 'role-btn'}
                    onClick={() => setRole('candidate')}
                  >
                    <strong>Candidate</strong>
                    <small>Practice interviews</small>
                  </button>

                  <button
                    type="button"
                    className={role === 'recruiter' ? 'role-btn selected' : 'role-btn'}
                    onClick={() => setRole('recruiter')}
                  >
                    <strong>Recruiter</strong>
                    <small>Screen applicants</small>
                  </button>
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
            </div>
          )}

          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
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
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <p className="error-text">{error}</p>}

          <button type="submit" className="btn-primary full-width" disabled={loading}>
            {buttonText}
          </button>
        </form>
      </div>
    </div>
  );
}
