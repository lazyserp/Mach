import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { User } from '../types/interview';
import '../styles/landing.css';

interface LandingPageProps {
  user: User | null;
}

type DemoMode = 'technical' | 'general' | 'leadership';

interface DemoScenario {
  id: DemoMode;
  label: string;
  roleTitle: string;
  barLabel: string;
  verdict: string;
  score: string;
  turns: Array<{ speaker: 'mach' | 'candidate'; name: string; text: string }>;
  rubrics: Array<{ label: string; score: string; ratio: number }>;
}

const DEMO_SCENARIOS: Record<DemoMode, DemoScenario> = {
  technical: {
    id: 'technical',
    label: 'Technical',
    roleTitle: 'Backend Engineer',
    barLabel: '10 min, Bar Raiser',
    verdict: 'Strong Hire (88%)',
    score: '8.4 / 10',
    turns: [
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'You mentioned migrating session lookups to Redis on your resume. What broke first when traffic spiked?',
      },
      {
        speaker: 'candidate',
        name: 'Rohan Mehta',
        text: 'Hot keys saturated a single shard during checkout peaks, so p99 latency jumped from 18ms to 420ms until we added local TTL caching.',
      },
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'Got it. How did you handle stale session invalidation across nodes once you added that local cache?',
      },
    ],
    rubrics: [
      { label: 'System trade off judgment', score: '2.7 / 3', ratio: 0.9 },
      { label: 'Debugging and root cause', score: '2.6 / 3', ratio: 0.87 },
      { label: 'Production ownership', score: '2.5 / 3', ratio: 0.83 },
      { label: 'Clear spoken reasoning', score: '2.4 / 3', ratio: 0.8 },
    ],
  },
  general: {
    id: 'general',
    label: 'Product and Ops',
    roleTitle: 'Product Manager',
    barLabel: '30 min, Standard',
    verdict: 'Hire (82%)',
    score: '7.9 / 10',
    turns: [
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'Walk me through a launch where engineering pushed back on your scope. What did you actually cut?',
      },
      {
        speaker: 'candidate',
        name: 'Ananya Verma',
        text: 'We dropped custom export templates and shipped CSV first so enterprise onboarding went live three weeks earlier.',
      },
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'Interesting. Did any customer churn or stall because custom templates were missing?',
      },
    ],
    rubrics: [
      { label: 'Prioritization clarity', score: '2.6 / 3', ratio: 0.87 },
      { label: 'Stakeholder alignment', score: '2.4 / 3', ratio: 0.8 },
      { label: 'Metric ownership', score: '2.2 / 3', ratio: 0.73 },
      { label: 'Executive communication', score: '2.5 / 3', ratio: 0.83 },
    ],
  },
  leadership: {
    id: 'leadership',
    label: 'Leadership',
    roleTitle: 'Engineering Manager',
    barLabel: '30 min, Bar Raiser',
    verdict: 'Strong Hire (85%)',
    score: '8.2 / 10',
    turns: [
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'Tell me about a time a senior engineer on your team disagreed with your roadmap. How did you resolve it?',
      },
      {
        speaker: 'candidate',
        name: 'Arjun Rawat',
        text: 'We ran a two day prototype comparing both approaches against latency targets, and the benchmark settled the debate cleanly.',
      },
      {
        speaker: 'mach',
        name: 'Mach',
        text: 'Right. What happened to team morale if their approach lost, and how did you follow up afterward?',
      },
    ],
    rubrics: [
      { label: 'Decision clarity under ambiguity', score: '2.6 / 3', ratio: 0.87 },
      { label: 'Team ownership and coaching', score: '2.5 / 3', ratio: 0.83 },
      { label: 'Conflict resolution maturity', score: '2.4 / 3', ratio: 0.8 },
      { label: 'Executive communication', score: '2.5 / 3', ratio: 0.83 },
    ],
  },
};

const TAGLINE_WORDS =
  'Every candidate gets a fair, probing voice conversation. Every hiring team gets verified signal in minutes, not weeks.'.split(
    ' ',
  );

function useRevealRef() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, visible };
}

function RevealBlock({ children }: { children: React.ReactNode }) {
  const { ref, visible } = useRevealRef();
  return <div ref={ref} className={`lp-reveal ${visible ? 'is-visible' : ''}`}>{children}</div>;
}

/* === Hero Isometric Core Diagram (Screen 1 Reference) === */
function HeroIsometricArt() {
  return (
    <svg
      className="lp-hero-svg"
      viewBox="0 0 520 420"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="machPrismTop" x1="150" y1="150" x2="380" y2="280" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f3a8c4" stopOpacity="0.88" />
          <stop offset="55%" stopColor="#c93769" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#4c1135" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="machPrismLeft" x1="140" y1="215" x2="260" y2="335" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7a1640" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#1b0822" stopOpacity="0.96" />
        </linearGradient>
        <linearGradient id="machPrismRight" x1="260" y1="265" x2="390" y2="215" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4c1135" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#9e193d" stopOpacity="0.85" />
        </linearGradient>
        <filter id="machGlow" x="60" y="90" width="400" height="300" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="28" result="blur" />
        </filter>
      </defs>

      {/* Subtle orthogonal isometric guide grid */}
      <path d="M80 265 L260 365 L440 265 L260 165 Z" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
      <path d="M135 295 L315 195" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <path d="M205 195 L385 295" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />

      {/* Soft rose glow behind core prism */}
      <ellipse cx="260" cy="245" rx="135" ry="72" fill="#d65583" opacity="0.38" filter="url(#machGlow)" />

      {/* Base glowing isometric slab */}
      <polygon points="260,170 385,235 260,300 135,235" fill="url(#machPrismTop)" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
      <polygon points="135,235 260,300 260,326 135,261" fill="url(#machPrismLeft)" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
      <polygon points="385,235 260,300 260,326 385,261" fill="url(#machPrismRight)" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />

      {/* Vertical projection lines to upper floating wireframe plane */}
      <line x1="260" y1="88" x2="260" y2="170" stroke="rgba(255,255,255,0.34)" strokeDasharray="3 4" />
      <line x1="168" y1="138" x2="168" y2="218" stroke="rgba(255,255,255,0.28)" strokeDasharray="3 4" />
      <line x1="352" y1="138" x2="352" y2="218" stroke="rgba(255,255,255,0.28)" strokeDasharray="3 4" />

      {/* Floating upper interrogation plane */}
      <polygon
        points="260,88 352,138 260,188 168,138"
        fill="rgba(255,255,255,0.06)"
        stroke="rgba(255,255,255,0.68)"
        strokeWidth="1.2"
      />

      {/* Voice trace wave on floating plane */}
      <path
        d="M210 138 L226 132 L238 144 L254 124 L270 148 L286 134 L304 140"
        stroke="#ffffff"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Orthogonal callout labels */}
      <g>
        <rect x="384" y="138" width="96" height="24" rx="4" fill="rgba(9,4,11,0.45)" stroke="rgba(255,255,255,0.28)" />
        <text x="432" y="154" textAnchor="middle" fill="#ffffff" fontSize="10" fontFamily="Geist Mono, monospace" letterSpacing="0.08em">
          PROCTORING
        </text>
      </g>
      <g>
        <rect x="44" y="294" width="108" height="24" rx="4" fill="rgba(9,4,11,0.45)" stroke="rgba(255,255,255,0.28)" />
        <text x="98" y="310" textAnchor="middle" fill="#ffffff" fontSize="10" fontFamily="Geist Mono, monospace" letterSpacing="0.08em">
          RUBRIC SCORE
        </text>
      </g>
      <text x="260" y="114" textAnchor="middle" fill="rgba(255,255,255,0.85)" fontSize="9.5" fontFamily="Geist Mono, monospace" letterSpacing="0.1em">
        LIVE PROBING
      </text>
      <text x="260" y="242" textAnchor="middle" fill="rgba(255,255,255,0.9)" fontSize="9.5" fontFamily="Geist Mono, monospace" letterSpacing="0.1em">
        VOICE ENGINE
      </text>
    </svg>
  );
}

/* === 4 Isometric Feature Line-Art SVGs (Screen 2 Reference) === */
function IsoStackedLayers() {
  return (
    <svg width="164" height="148" viewBox="0 0 164 148" fill="none" aria-hidden="true">
      {[82, 66, 50, 34].map((y, idx) => (
        <g key={y}>
          <polygon
            points={`82,${y} 138,${y + 28} 82,${y + 56} 26,${y + 28}`}
            fill={idx === 3 ? '#ffffff' : '#f8f5f9'}
            stroke={idx === 3 ? '#110910' : 'rgba(17,9,16,0.34)'}
            strokeWidth="1.2"
          />
        </g>
      ))}
      <ellipse cx="82" cy="62" rx="18" ry="9" fill="rgba(184,34,82,0.14)" stroke="#b82252" strokeWidth="1" />
    </svg>
  );
}

function IsoConnectedNodes() {
  return (
    <svg width="164" height="148" viewBox="0 0 164 148" fill="none" aria-hidden="true">
      <path d="M58 46 L106 70 L58 94 L106 118" stroke="#b82252" strokeWidth="1.4" strokeDasharray="3 3" />
      {[
        { x: 58, y: 26 },
        { x: 106, y: 50 },
        { x: 58, y: 74 },
        { x: 106, y: 98 },
      ].map((n, i) => (
        <polygon
          key={i}
          points={`${n.x},${n.y} ${n.x + 26},${n.y + 13} ${n.x},${n.y + 26} ${n.x - 26},${n.y + 13}`}
          fill="#ffffff"
          stroke={i === 1 || i === 3 ? '#b82252' : 'rgba(17,9,16,0.42)'}
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}

function IsoFunnelPrism() {
  return (
    <svg width="164" height="148" viewBox="0 0 164 148" fill="none" aria-hidden="true">
      {/* Small incoming applicant blocks */}
      {[
        [54, 24], [82, 16], [110, 24],
        [40, 38], [68, 32], [96, 32], [124, 38],
      ].map(([cx, cy], idx) => (
        <polygon
          key={idx}
          points={`${cx},${cy} ${cx + 10},${cy + 5} ${cx},${cy + 10} ${cx - 10},${cy + 5}`}
          fill="#ffffff"
          stroke="rgba(17,9,16,0.36)"
          strokeWidth="1"
        />
      ))}
      {/* Distilled single output slab */}
      <polygon points="82,66 132,91 82,116 32,91" fill="#ffffff" stroke="#110910" strokeWidth="1.2" />
      <polygon points="32,91 82,116 82,130 32,105" fill="#f0e8ef" stroke="rgba(17,9,16,0.35)" strokeWidth="1.1" />
      <polygon points="132,91 82,116 82,130 132,105" fill="#e6d9e5" stroke="rgba(17,9,16,0.35)" strokeWidth="1.1" />
      <ellipse cx="82" cy="91" rx="16" ry="8" fill="rgba(184,34,82,0.16)" stroke="#b82252" strokeWidth="1" />
    </svg>
  );
}

function IsoFeedbackLoop() {
  return (
    <svg width="164" height="148" viewBox="0 0 164 148" fill="none" aria-hidden="true">
      <ellipse cx="82" cy="84" rx="60" ry="30" stroke="rgba(184,34,82,0.32)" strokeWidth="1.2" />
      <polygon points="82,72 126,94 82,116 38,94" fill="#ffffff" stroke="#110910" strokeWidth="1.2" />
      <polygon points="38,94 82,116 82,126 38,104" fill="#f0e8ef" stroke="rgba(17,9,16,0.34)" strokeWidth="1" />
      <polygon points="126,94 82,116 82,126 126,104" fill="#e6d9e5" stroke="rgba(17,9,16,0.34)" strokeWidth="1" />
      <polygon points="82,22 108,35 82,48 56,35" fill="#ffffff" stroke="#b82252" strokeWidth="1.2" />
      <line x1="82" y1="48" x2="82" y2="72" stroke="#b82252" strokeWidth="1.2" strokeDasharray="3 3" />
    </svg>
  );
}

function TaglineRevealSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeCount, setActiveCount] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setActiveCount(TAGLINE_WORDS.length);
      return;
    }

    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.85;
      const end = vh * 0.25;
      const raw = (start - rect.top) / (start - end + rect.height * 0.45);
      const clamped = Math.max(0, Math.min(1, raw));
      setActiveCount(Math.round(clamped * TAGLINE_WORDS.length));
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section ref={sectionRef} className="lp-tagline-band" aria-label="Core promise">
      <div className="lp-container">
        <div className="lp-tagline-wrap">
          <p className="lp-heading-2">
            {TAGLINE_WORDS.map((word, idx) => (
              <span
                key={`${word}-${idx}`}
                className={idx < activeCount ? 'lp-tagline-word active' : 'lp-tagline-word'}
              >
                {word}
              </span>
            ))}
          </p>
        </div>
      </div>
    </section>
  );
}

export default function LandingPage({ user }: LandingPageProps) {
  const [activeDemo, setActiveDemo] = useState<DemoMode>('technical');
  const [menuOpen, setMenuOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const primaryHref = user
    ? user.role === 'recruiter'
      ? '/recruiter/roles'
      : '/candidate'
    : '/login';
  const primaryLabel = user ? 'Go to dashboard' : 'Start free pilot';
  const demo = DEMO_SCENARIOS[activeDemo];

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  return (
    <div className="lp-root">
      <a href="#main-content" className="lp-skip-link">
        Skip to content
      </a>

      {/* === SCREEN 1: DARK GRAINIENT HERO BAND === */}
      <div className="lp-hero-band">
        <header className="lp-header">
          <div className="lp-header-inner">
            <div className="lp-brand-cell">
              <Link to="/" className="lp-brand-link">
                Mach<span className="lp-brand-accent">.</span>
              </Link>
            </div>

            <nav className="lp-nav-cell" aria-label="Primary navigation">
              <a href="#capabilities" className="lp-nav-link lp-title-4">
                Capabilities
              </a>
              <a href="#showcase" className="lp-nav-link lp-title-4">
                Dossiers
              </a>
              <a href="#pilot" className="lp-nav-link lp-title-4">
                Pilot
              </a>
            </nav>

            <div className="lp-actions-cell">
              {!user && (
                <Link to="/login" className="lp-nav-btn-ghost">
                  Sign in
                </Link>
              )}
              <Link to={primaryHref} className="lp-nav-btn-solid">
                {primaryLabel}
              </Link>
            </div>

            <button
              type="button"
              className={menuOpen ? 'lp-menu-toggle open' : 'lp-menu-toggle'}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <span className="lp-menu-toggle-lines" aria-hidden="true">
                <span />
                <span />
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Menu */}
        <div className={menuOpen ? 'lp-mobile-menu open' : 'lp-mobile-menu'} aria-hidden={!menuOpen}>
          {[
            { label: 'Capabilities', href: '#capabilities' },
            { label: 'Dossiers', href: '#showcase' },
            { label: 'Pilot', href: '#pilot' },
          ].map((item, idx) => (
            <a
              key={item.href}
              href={item.href}
              className="lp-mobile-link lp-heading-3"
              style={{ transitionDelay: `${idx * 60}ms` }}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <div className="lp-mobile-link" style={{ transitionDelay: '180ms', marginTop: 12 }}>
            <Link to={primaryHref} className="lp-nav-btn-solid" onClick={() => setMenuOpen(false)}>
              {primaryLabel}
            </Link>
          </div>
        </div>

        <section className="lp-container lp-hero-grid">
          <div className="lp-hero-left">
            <h1 className="lp-heading-1 lp-hero-title">
              <span className="lp-hero-title-muted">Screened before</span>
              <span className="lp-hero-title-bright">you book a call.</span>
            </h1>

            <p className="lp-body-3 lp-hero-sub">
              Live voice interviews that probe every resume claim, verify session integrity, and
              deliver calibrated PDF dossiers before your team steps in.
            </p>

            <Link to={primaryHref} className="lp-split-cta">
              <span className="lp-split-cta-text">{primaryLabel}</span>
              <span className="lp-split-cta-arrow" aria-hidden="true">
                →
              </span>
            </Link>

            <p className="lp-caption-4 lp-hero-meta">
              Free pilot for early teams. No credit card required.
            </p>
          </div>

          <div className="lp-hero-diagram-wrap">
            <HeroIsometricArt />
          </div>
        </section>
      </div>

      <main id="main-content">
        {/* === SCREEN 2: LIGHT 4-COLUMN ISOMETRIC CAPABILITY GRID === */}
        <section id="capabilities" className="lp-light-band">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <h2 className="lp-heading-2">
                  Built for the signal
                  <span className="lp-two-tone-accent">that actually matters</span>
                </h2>
                <p className="lp-body-3" style={{ color: 'var(--lp-ink-soft)' }}>
                  Mach clears resume noise so your founders and engineers only meet verified builders.
                </p>
              </div>

              <div className="lp-iso-grid">
                <article className="lp-iso-cell">
                  <span className="lp-caption-4 lp-mono lp-iso-index">01 / VOICE</span>
                  <div className="lp-iso-art">
                    <IsoStackedLayers />
                  </div>
                  <div className="lp-iso-copy">
                    <h3 className="lp-title-3">Natural live voice calls</h3>
                    <p className="lp-body-6 lp-iso-desc">
                      Candidates speak, pause to think, and interrupt naturally over 10 or 30 minute
                      voice conversations instead of static forms.
                    </p>
                  </div>
                </article>

                <article className="lp-iso-cell">
                  <span className="lp-caption-4 lp-mono lp-iso-index">02 / PROBING</span>
                  <div className="lp-iso-art">
                    <IsoConnectedNodes />
                  </div>
                  <div className="lp-iso-copy">
                    <h3 className="lp-title-3">Probes, not just scripts</h3>
                    <p className="lp-body-6 lp-iso-desc">
                      Mach reads the JD and resume, matches your bar from Foundational to Bar Raiser,
                      and drills deeper whenever an answer stays vague.
                    </p>
                  </div>
                </article>

                <article className="lp-iso-cell">
                  <span className="lp-caption-4 lp-mono lp-iso-index">03 / SCALE</span>
                  <div className="lp-iso-art">
                    <IsoFunnelPrism />
                  </div>
                  <div className="lp-iso-copy">
                    <h3 className="lp-title-3">From hundreds down to five</h3>
                    <p className="lp-body-6 lp-iso-desc">
                      Share one reusable apply link per role. Every applicant interviews on their own
                      time so your panel only meets top contenders.
                    </p>
                  </div>
                </article>

                <article className="lp-iso-cell">
                  <span className="lp-caption-4 lp-mono lp-iso-index">04 / PROCTORING</span>
                  <div className="lp-iso-art">
                    <IsoFeedbackLoop />
                  </div>
                  <div className="lp-iso-copy">
                    <h3 className="lp-title-3">Verified from start to finish</h3>
                    <p className="lp-body-6 lp-iso-desc">
                      Live camera, gaze, multiple face, and tab switch detection with calm verbal
                      callouts and timestamped snapshots for human review.
                    </p>
                  </div>
                </article>
              </div>

              <Link to={primaryHref} className="lp-inline-link">
                <span>Try a live role link</span>
                <span aria-hidden="true">→</span>
              </Link>
            </RevealBlock>
          </div>
        </section>

        {/* === SCREEN 3: LAYERED LIGHT PRODUCT SHOWCASE === */}
        <section id="showcase" className="lp-showcase-band">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <h2 className="lp-heading-2">
                  Your team already knows
                  <span className="lp-two-tone-accent">who can actually build</span>
                </h2>
                <p className="lp-body-3" style={{ color: 'var(--lp-ink-soft)' }}>
                  Mach turns every completed voice screen into an evidence backed PDF dossier automatically.
                </p>
              </div>

              <div className="lp-showcase-stage">
                {/* Back-Left Interactive Dossier Console */}
                <div className="lp-ui-card">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div className="lp-ui-tabs" role="tablist" aria-label="Role preview">
                      {(Object.keys(DEMO_SCENARIOS) as DemoMode[]).map((modeKey) => (
                        <button
                          key={modeKey}
                          type="button"
                          role="tab"
                          aria-selected={activeDemo === modeKey}
                          className={activeDemo === modeKey ? 'lp-ui-tab active' : 'lp-ui-tab'}
                          onClick={() => setActiveDemo(modeKey)}
                        >
                          {DEMO_SCENARIOS[modeKey].label}
                        </button>
                      ))}
                    </div>
                    <span className="lp-caption-4 lp-mono" style={{ color: 'var(--lp-ink-muted)' }}>
                      {demo.barLabel}
                    </span>
                  </div>

                  <div className="lp-ui-split">
                    <div className="lp-transcript-box">
                      <p className="lp-caption-3" style={{ color: 'var(--lp-ink-muted)' }}>
                        VERBATIM PROBING
                      </p>
                      {demo.turns.map((turn, idx) => (
                        <div key={idx} className="lp-turn">
                          <span
                            className={
                              turn.speaker === 'mach'
                                ? 'lp-turn-label lp-caption-3 mach'
                                : 'lp-turn-label lp-caption-3'
                            }
                          >
                            {turn.name}
                          </span>
                          <p className="lp-body-6" style={{ color: 'var(--lp-ink-soft)' }}>
                            {turn.text}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="lp-score-col">
                      <div>
                        <p className="lp-caption-3" style={{ color: 'var(--lp-ink-muted)' }}>
                          CALIBRATED SCORE
                        </p>
                        <div className="lp-score-big lp-mono">{demo.score}</div>
                        <p className="lp-caption-3" style={{ color: 'var(--lp-accent)', marginTop: 4 }}>
                          {demo.verdict}
                        </p>
                      </div>

                      <div className="lp-rubric-list">
                        {demo.rubrics.map((item) => (
                          <div key={item.label} className="lp-rubric-item">
                            <div className="lp-rubric-head lp-caption-4">
                              <span>{item.label}</span>
                              <span className="lp-mono">{item.score}</span>
                            </div>
                            <div className="lp-bar-track" aria-hidden="true">
                              <div
                                className="lp-bar-fill"
                                style={{ transform: `scaleX(${item.ratio})` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Overlapping Right Digest Card (Screen 3 Reference) */}
                <aside className="lp-ui-card lp-ui-card-floating" aria-label="Screened candidate digest">
                  <div className="lp-digest-head">
                    <div>
                      <h3 className="lp-title-3">Candidate Dossiers</h3>
                      <p className="lp-caption-4" style={{ color: 'var(--lp-ink-muted)' }}>
                        Completed first round screens
                      </p>
                    </div>
                    <span className="lp-caption-4 lp-mono lp-digest-date">PDF Ready</span>
                  </div>

                  <div className="lp-digest-list">
                    <div className="lp-digest-row">
                      <div className="lp-digest-row-top">
                        <span className="lp-title-4">Rohan Mehta, Backend</span>
                        <span className="lp-caption-3 lp-tag-strong">Strong Hire</span>
                      </div>
                      <p className="lp-body-6" style={{ color: 'var(--lp-ink-soft)' }}>
                        Explained Redis hot key mitigation and cache invalidation with exact p99 metrics.
                      </p>
                      <span className="lp-caption-4 lp-mono" style={{ color: 'var(--lp-ink-muted)' }}>
                        8.4 / 10 · 0 integrity flags
                      </span>
                    </div>

                    <div className="lp-digest-row">
                      <div className="lp-digest-row-top">
                        <span className="lp-title-4">Ananya Verma, Product</span>
                        <span className="lp-caption-3 lp-tag-hire">Hire</span>
                      </div>
                      <p className="lp-body-6" style={{ color: 'var(--lp-ink-soft)' }}>
                        Clear scope trade offs on enterprise onboarding launch; strong stakeholder clarity.
                      </p>
                      <span className="lp-caption-4 lp-mono" style={{ color: 'var(--lp-ink-muted)' }}>
                        7.9 / 10 · 0 integrity flags
                      </span>
                    </div>

                    <div className="lp-digest-row">
                      <div className="lp-digest-row-top">
                        <span className="lp-title-4">Kabir Nair, Full Stack</span>
                        <span className="lp-caption-3 lp-tag-review">Needs Review</span>
                      </div>
                      <p className="lp-body-6" style={{ color: 'var(--lp-ink-soft)' }}>
                        Resume claimed Kubernetes ownership but answers stayed high level on probing.
                      </p>
                      <span className="lp-caption-4 lp-mono" style={{ color: 'var(--lp-ink-muted)' }}>
                        5.2 / 10 · 2 tab switches logged
                      </span>
                    </div>
                  </div>
                </aside>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* === MANDATORY B11 WORD-BY-WORD SCROLL TAGLINE REVEAL === */}
        <TaglineRevealSection />

        {/* === FINAL DARK GRAINIENT CTA === */}
        <section id="pilot" className="lp-cta-band">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-cta-card">
                <div style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <h2 className="lp-heading-3" style={{ color: '#ffffff' }}>
                    Hear how candidates think before you book the panel
                  </h2>
                  <p className="lp-body-3" style={{ color: 'rgba(250, 246, 249, 0.8)' }}>
                    Join the free pilot program for your next open role. No credit card required.
                  </p>
                </div>

                <Link to={primaryHref} className="lp-split-cta">
                  <span className="lp-split-cta-text">{primaryLabel}</span>
                  <span className="lp-split-cta-arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
              </div>
            </RevealBlock>
          </div>
        </section>
      </main>

      {/* === FOOTER === */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <Link to="/" className="lp-brand-link" style={{ color: 'var(--lp-ink)' }}>
            Mach<span className="lp-brand-accent">.</span>
          </Link>

          <div className="lp-footer-links">
            <button type="button" className="lp-footer-btn" onClick={() => setLegalModal('privacy')}>
              Privacy policy
            </button>
            <button type="button" className="lp-footer-btn" onClick={() => setLegalModal('terms')}>
              Terms of use
            </button>
            <a href="mailto:aman@trymach.dev?subject=Mach%20Pilot%20Access" className="lp-footer-btn">
              Contact
            </a>
          </div>
        </div>
      </footer>

      {legalModal && (
        <div
          className="snapshot-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="lp-ui-card"
            style={{ maxWidth: 500, width: '92%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="lp-heading-5">
              {legalModal === 'privacy' ? 'Privacy policy' : 'Terms of use'}
            </h3>
            <p className="lp-body-6" style={{ color: 'var(--lp-ink-soft)' }}>
              {legalModal === 'privacy'
                ? 'Mach stores account profiles, interview transcripts, resume data, and proctoring telemetry strictly to generate interview reports and recruiter dossiers. Camera verification is disclosed upfront before every recruiter session.'
                : 'Mach provides AI assisted interview evaluation to support human hiring judgment. Teams should always combine automated dossiers with human review before making employment decisions.'}
            </p>
            <div>
              <button
                type="button"
                className="lp-nav-btn-solid"
                style={{ background: '#110910', color: '#ffffff', borderColor: '#110910' }}
                onClick={() => setLegalModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
