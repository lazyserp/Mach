import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';

const PRO_TIPS = [
  "If you don't know the answer to a question, simply say I will learn that and get back — honesty beats bluffing.",
  "It's completely fine to pause for a few seconds and think out loud before answering.",
  'Anchor your answers in real projects you built — concrete trade-offs stand out far more than textbook definitions.',
  'You can interrupt Mach naturally if you want to clarify a question or add a detail.',
  'Use headphones if you have them — cleaner audio helps Mach follow your pace effortlessly.',
  "Walk through the 'why' behind your decisions, not just the final solution.",
  'If a question feels ambiguous, ask a quick clarifying question just like you would with a real interviewer.',
];

interface InterviewLoaderProps {
  eyebrow?: string;
  title?: string;
  mode?: 'overlay' | 'inline-dark';
  /** Triggers the expanding center-circle ease-in-out reveal into the live Mach room */
  expanding?: boolean;
  /** Fades the expanded circle away to unveil the live Mach room underneath */
  fadingOut?: boolean;
}

export default function InterviewLoader({
  eyebrow = 'Getting Ready',
  title = 'Preparing your interview...',
  mode = 'overlay',
  expanding = false,
  fadingOut = false,
}: InterviewLoaderProps) {
  const gradId = useId();
  const [tipIndex, setTipIndex] = useState(() => Math.floor(Math.random() * PRO_TIPS.length));

  useEffect(() => {
    const id = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % PRO_TIPS.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  const content = (
    <div
      className={[
        'loader-screen',
        mode === 'overlay' ? 'loader-overlay' : 'loader-inline loader-dark',
        expanding ? 'is-expanding' : '',
        fadingOut ? 'is-fading-out' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      role="status"
      aria-live="polite"
    >
      {/* Expanding dark Spectral circle blooming from the dead center of the screen */}
      {mode === 'overlay' && (
        <div
          className={expanding ? 'loader-iris-circle active' : 'loader-iris-circle'}
          aria-hidden="true"
        />
      )}

      <div className={expanding ? 'loader-inner is-hidden' : 'loader-inner enter-up'}>
        <div className="loader-wheel" aria-hidden="true">
          <svg viewBox="0 0 56 56" width="56" height="56">
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f6eef2" />
                <stop offset="50%" stopColor="#c93769" />
                <stop offset="100%" stopColor="#e38da9" />
              </linearGradient>
            </defs>
            <circle
              cx="28"
              cy="28"
              r="22"
              fill="none"
              stroke="rgba(246, 242, 246, 0.14)"
              strokeWidth="3.5"
            />
            <circle
              className="loader-arc"
              cx="28"
              cy="28"
              r="22"
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray="96 140"
            />
          </svg>
        </div>

        <p className="loader-eyebrow">{eyebrow}</p>
        <h2 className="loader-title">{title}</h2>

        <div className="loader-tip-card">
          <span className="loader-tip-label">Pro Tip</span>
          <p key={tipIndex} className="loader-tip-text stage-swap">
            {PRO_TIPS[tipIndex]}
          </p>
        </div>
      </div>
    </div>
  );

  // Portal full-screen overlay to document.body so parent transforms never trap position:fixed
  if (mode === 'overlay' && typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }

  return content;
}
