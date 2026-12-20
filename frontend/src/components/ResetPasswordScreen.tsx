import { useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../lib/api';

export default function ResetPasswordScreen() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = (searchParams.get('token') || '').trim();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!token) {
      setError('This reset link is missing a token. Please request a new password reset.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await resetPassword(token, newPassword);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-shell center-screen">
      <div className="frame enter-up" style={{ maxWidth: 440, width: '100%', '--stagger': 0 } as CSSProperties}>
        <div className="brand brand-lg">
          Mach<span className="brand-dot">.</span>
        </div>

        {done ? (
          <>
            <h1 className="headline-sm" style={{ marginTop: 14 }}>
              Password updated.
            </h1>
            <p className="subtitle" style={{ marginTop: 10, marginBottom: 22 }}>
              Your password has been reset. You can now sign in with your new password.
            </p>
            <button
              type="button"
              className="btn-primary full-width"
              onClick={() => navigate('/login', { replace: true })}
            >
              <span>Back to sign in</span>
              <span className="arrow-nudge" aria-hidden="true">
                →
              </span>
            </button>
          </>
        ) : !token ? (
          <>
            <h1 className="headline-sm" style={{ marginTop: 14 }}>
              Invalid reset link.
            </h1>
            <p className="subtitle" style={{ marginTop: 10, marginBottom: 22 }}>
              This password reset link is incomplete or expired. Request a fresh link from the sign-in screen.
            </p>
            <button
              type="button"
              className="btn-primary full-width"
              onClick={() => navigate('/login', { replace: true })}
            >
              Back to sign in
            </button>
          </>
        ) : (
          <>
            <h1 className="headline-sm" style={{ marginTop: 14 }}>
              Set a new password.
            </h1>
            <p className="subtitle" style={{ marginTop: 8, marginBottom: 20 }}>
              Choose a strong password with at least 8 characters.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="new-password">New Password</label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="confirm-password">Confirm Password</label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              {error && <p className="error-text">{error}</p>}

              <button
                type="submit"
                className="btn-primary full-width"
                style={{ marginTop: 8 }}
                disabled={loading}
              >
                <span>{loading ? 'Updating password...' : 'Update password'}</span>
                {!loading && (
                  <span className="arrow-nudge" aria-hidden="true">
                    →
                  </span>
                )}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
