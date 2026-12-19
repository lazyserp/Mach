import { useState, type CSSProperties } from 'react';
import { login, register } from '../lib/api';
import type { User } from '../types/interview';
import SegmentedControl from './SegmentedControl';

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
}

const PREVIEW_BARS = [10, 18, 12, 24, 15, 28, 19, 13, 24, 16, 11];

const AUTH_MODE_OPTIONS = [
  { value: 'signin' as const, label: 'Sign In' },
  { value: 'register' as const, label: 'Create Account' },
];

export default function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isRegister = mode === 'register';

  function handleModeChange(nextMode: 'signin' | 'register') {
    setMode(nextMode);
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
          role: 'candidate',
          company_name: '',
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
  else if (isRegister) buttonText = 'Create account';

  return (
    <div className="auth-split">
      {/* Left Grainient Hero Panel (Obsidian -> Plum -> Crimson -> Rose -> White) */}
      <aside className="auth-hero grainient-hero">
        <div className="auth-hero-top enter-up" style={{ '--stagger': 0 } as CSSProperties}>
          <div className="brand brand-light">
            Mach<span className="brand-dot">.</span>
          </div>
        </div>

        <div className="auth-hero-bottom">
          <h2 className="auth-hero-title enter-up" style={{ '--stagger': 1 } as CSSProperties}>
            Interviews that
            <br />
            probe real
            <br />
            judgment.
          </h2>

          <div
            className="auth-preview-card enter-up"
            style={{ '--stagger': 2 } as CSSProperties}
            aria-hidden="true"
          >
     
            <p className="auth-preview-question">
              Walk me through a hard call you made with incomplete data. What did you weigh, and
              what would you do differently?
            </p>
            <div className="auth-preview-wave">
              <div className="mini-bars">
                {PREVIEW_BARS.map((height, idx) => (
                  <span
                    key={idx}
                    className="mini-bar"
                    style={{
                      height: `${height}px`,
                      animationDelay: `${idx * 0.1}s`,
                    }}
                  />
                ))}
              </div>
              <span className="auth-preview-status">Listening</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Clean Alabaster Auth Form Panel */}
      <main className="auth-panel">
        <div className="auth-form-wrap enter-up" style={{ '--stagger': 1 } as CSSProperties}>
          {/* Staging: headline & subtitle cross-fade smoothly when switching modes */}
          <div key={mode} className="auth-form-header stage-swap">
            <h1>{isRegister ? 'Let\u2019s get you hired.' : 'Welcome back.'}</h1>
            <p className="subtitle">
              {isRegister ? 'Create your account.' : 'Sign in to continue.'}
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <SegmentedControl
              options={AUTH_MODE_OPTIONS}
              value={mode}
              onChange={handleModeChange}
              variant="light"
              fullWidth
              ariaLabel="Authentication mode"
            />

            {/* Smooth accordion reveal for Full Name on registration */}
            <div
              className={isRegister ? 'collapse-wrap open' : 'collapse-wrap'}
              aria-hidden={!isRegister}
            >
              <div className="collapse-inner">
                <div className="field">
                  <label htmlFor="full-name">Full Name</label>
                  <input
                    id="full-name"
                    type="text"
                    required={isRegister}
                    tabIndex={isRegister ? 0 : -1}
                    placeholder="Enter your name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                required
                placeholder="Enter your email"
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

            <button
              type="submit"
              className="btn-primary full-width"
              style={{ marginTop: 8 }}
              disabled={loading}
            >
              <span>{buttonText}</span>
              {!loading && (
                <span className="arrow-nudge" aria-hidden="true">
                  →
                </span>
              )}
            </button>
          </form>

          <p className="auth-recruiter-note">
            <span>Hiring?</span>
            <a href="mailto:aman@mach.ai?subject=Mach%20Recruiter%20Access">
              Request recruiter access →
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
