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
  proctorNote: string;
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
    proctorNote: 'Single face verified across 8 frames. Zero tab switches. Natural spoken cadence.',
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
    proctorNote: 'Fullscreen maintained throughout session. Resume claims verified against examples.',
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
    proctorNote: 'Leadership claims verified with concrete metrics and zero integrity flags.',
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

/* === 4 Crisp Monochrome Isometric Line-Art SVGs === */
function IsoStackedLayers() {
  return (
    <svg width="150" height="132" viewBox="0 0 150 132" fill="none" aria-hidden="true">
      {[74, 58, 42, 26].map((y, idx) => (
        <polygon
          key={y}
          points={`75,${y} 127,${y + 26} 75,${y + 52} 23,${y + 26}`}
          fill={idx === 3 ? '#272727' : '#181818'}
          stroke={idx === 3 ? '#ffffff' : 'rgba(255,255,255,0.28)'}
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}

function IsoConnectedNodes() {
  return (
    <svg width="150" height="132" viewBox="0 0 150 132" fill="none" aria-hidden="true">
      <path d="M52 40 L98 62 L52 84 L98 106" stroke="rgba(255,255,255,0.55)" strokeWidth="1.3" strokeDasharray="3 3" />
      {[
        { x: 52, y: 22 },
        { x: 98, y: 44 },
        { x: 52, y: 66 },
        { x: 98, y: 88 },
      ].map((n, i) => (
        <polygon
          key={i}
          points={`${n.x},${n.y} ${n.x + 24},${n.y + 12} ${n.x},${n.y + 24} ${n.x - 24},${n.y + 12}`}
          fill={i === 1 || i === 3 ? '#272727' : '#181818'}
          stroke={i === 1 || i === 3 ? '#ffffff' : 'rgba(255,255,255,0.34)'}
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}

function IsoFunnelPrism() {
  return (
    <svg width="150" height="132" viewBox="0 0 150 132" fill="none" aria-hidden="true">
      {[
        [48, 20], [75, 14], [102, 20],
        [36, 34], [62, 28], [88, 28], [114, 34],
      ].map(([cx, cy], idx) => (
        <polygon
          key={idx}
          points={`${cx},${cy} ${cx + 9},${cy + 4.5} ${cx},${cy + 9} ${cx - 9},${cy + 4.5}`}
          fill="#181818"
          stroke="rgba(255,255,255,0.34)"
          strokeWidth="1"
        />
      ))}
      <polygon points="75,60 122,84 75,108 28,84" fill="#272727" stroke="#ffffff" strokeWidth="1.2" />
      <polygon points="28,84 75,108 75,120 28,96" fill="#181818" stroke="rgba(255,255,255,0.3)" strokeWidth="1.1" />
      <polygon points="122,84 75,108 75,120 122,96" fill="#1f1f1f" stroke="rgba(255,255,255,0.3)" strokeWidth="1.1" />
    </svg>
  );
}

function IsoProctorShield() {
  return (
    <svg width="150" height="132" viewBox="0 0 150 132" fill="none" aria-hidden="true">
      <ellipse cx="75" cy="76" rx="54" ry="27" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
      <polygon points="75,64 116,84 75,104 34,84" fill="#272727" stroke="#ffffff" strokeWidth="1.2" />
      <polygon points="75,18 99,30 75,42 51,30" fill="#181818" stroke="#ffffff" strokeWidth="1.2" />
      <line x1="75" y1="42" x2="75" y2="64" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" strokeDasharray="3 3" />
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
    <section ref={sectionRef} className="lp-tagline-section" aria-label="Core promise">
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

  const dashboardHref = user
    ? user.role === 'recruiter'
      ? '/recruiter/roles'
      : '/candidate'
    : '/login';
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

      {/* === TOP HAIRLINE NAV === */}
      <header className="lp-header">
        <div className="lp-header-inner">
          <div className="lp-brand-cell">
            <Link to="/" className="lp-brand-link">
              Mach<span className="lp-brand-accent">.</span>
            </Link>
          </div>

          <nav className="lp-nav-cell" aria-label="Primary navigation">
            <a href="#features" className="lp-nav-link lp-title-4">
              Features
            </a>
            <a href="#dossiers" className="lp-nav-link lp-title-4">
              Dossiers
            </a>
            <a href="#workflow" className="lp-nav-link lp-title-4">
              How it works
            </a>
          </nav>

          <div className="lp-actions-cell">
            <Link to={dashboardHref} className="lp-btn-ghost">
              {user ? 'Go to dashboard' : 'Sign in'}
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
          { label: 'Features', href: '#features' },
          { label: 'Dossiers', href: '#dossiers' },
          { label: 'How it works', href: '#workflow' },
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
          <Link to={dashboardHref} className="lp-btn-primary" onClick={() => setMenuOpen(false)}>
            {user ? 'Go to dashboard' : 'Sign in'}
          </Link>
        </div>
      </div>

      <main id="main-content">
        {/* === HERO SECTION (Solid #000000 + Request Pilot CTA + Interactive Console) === */}
        <section className="lp-hero">
          <div className="lp-container">
            <div className="lp-hero-top">
              <h1 className="lp-heading-1">
                <span className="lp-hero-title-muted">Voice interviews that</span>
                <br />
                probe real judgment.
              </h1>

              <p className="lp-body-3 lp-hero-sub">
                Mach conducts natural 10 or 30 minute spoken interviews grounded in each candidate
                resume, monitors session integrity live, and outputs a calibrated PDF dossier as
                soon as the call ends.
              </p>

              <div className="lp-hero-actions">
                <a
                  href="mailto:aman@trymach.dev?subject=Request%20Mach%20Pilot"
                  className="lp-btn-primary"
                >
                  Request pilot
                </a>
                <Link to={dashboardHref} className="lp-btn-ghost">
                  {user ? 'Open dashboard' : 'Sign in'}
                </Link>
              </div>
            </div>

            {/* Interactive Live Product Console */}
            <div className="lp-console" aria-label="Interactive Mach interview preview">
              <div className="lp-console-bar">
                <div className="lp-tabs" role="tablist" aria-label="Interview role preview">
                  {(Object.keys(DEMO_SCENARIOS) as DemoMode[]).map((modeKey) => (
                    <button
                      key={modeKey}
                      type="button"
                      role="tab"
                      aria-selected={activeDemo === modeKey}
                      className={activeDemo === modeKey ? 'lp-tab active' : 'lp-tab'}
                      onClick={() => setActiveDemo(modeKey)}
                    >
                      {DEMO_SCENARIOS[modeKey].label}
                    </button>
                  ))}
                </div>

                <div className="lp-console-meta lp-caption-4 lp-mono">
                  <span>{demo.roleTitle}</span>
                  <span>{demo.barLabel}</span>
                </div>
              </div>

              <div className="lp-console-body">
                {/* Left: Verbatim Probing */}
                <div className="lp-console-col">
                  <p className="lp-caption-4" style={{ color: 'var(--lp-text-muted)' }}>
                    Live voice transcript
                  </p>
                  {demo.turns.map((turn, idx) => (
                    <div key={idx} className="lp-turn">
                      <span
                        className={
                          turn.speaker === 'mach'
                            ? 'lp-turn-speaker lp-caption-3 mach'
                            : 'lp-turn-speaker lp-caption-3'
                        }
                      >
                        {turn.name}
                      </span>
                      <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                        {turn.text}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Right: Calibrated Rubric + Integrity */}
                <div className="lp-console-col">
                  <div className="lp-score-row">
                    <div>
                      <p className="lp-caption-4" style={{ color: 'var(--lp-text-muted)' }}>
                        Calibrated score
                      </p>
                      <div className="lp-score-num lp-mono">{demo.score}</div>
                    </div>
                    <span className="lp-verdict-box lp-caption-3">{demo.verdict}</span>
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

                  <div className="lp-proctor-strip lp-caption-4">{demo.proctorNote}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* === 4-COLUMN ARCHITECTURAL FEATURE MATRIX === */}
        <section id="features" className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <h2 className="lp-heading-2">Built for signal, not scripted Q and A</h2>
                <p className="lp-body-3" style={{ color: 'var(--lp-text-soft)' }}>
                  Every part of Mach is designed to verify real capability before your engineers or
                  hiring managers spend time on a call.
                </p>
              </div>

              <div className="lp-matrix">
                <article className="lp-matrix-cell">
                  <div className="lp-iso-art">
                    <IsoStackedLayers />
                  </div>
                  <h3 className="lp-title-3">Natural live voice calls</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Real 10 or 30 minute spoken conversations where candidates talk, pause to think,
                    and interrupt naturally.
                  </p>
                </article>

                <article className="lp-matrix-cell">
                  <div className="lp-iso-art">
                    <IsoConnectedNodes />
                  </div>
                  <h3 className="lp-title-3">Resume grounded probing</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Reads the JD and resume, calibrates to Foundational, Standard, or Bar Raiser,
                    and drills deeper on vague answers.
                  </p>
                </article>

                <article className="lp-matrix-cell">
                  <div className="lp-iso-art">
                    <IsoFunnelPrism />
                  </div>
                  <h3 className="lp-title-3">One link per open role</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Share a single reusable apply link. Candidates interview on their schedule so
                    your team only meets top contenders.
                  </p>
                </article>

                <article className="lp-matrix-cell">
                  <div className="lp-iso-art">
                    <IsoProctorShield />
                  </div>
                  <h3 className="lp-title-3">Live AI proctoring</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Detects tab switches, multiple faces, and gaze shifts in real time, calling them
                    out live and logging snapshots.
                  </p>
                </article>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* === EVIDENCE DOSSIERS SHOWCASE === */}
        <section id="dossiers" className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <h2 className="lp-heading-2">Every interview ends with a verifiable dossier</h2>
                <p className="lp-body-3" style={{ color: 'var(--lp-text-soft)' }}>
                  Compare applicants side by side with calibrated rubric scores, verbatim quotes,
                  resume consistency checks, and downloadable PDF reports.
                </p>
              </div>

              <div className="lp-split-grid">
                <article className="lp-card">
                  <h3 className="lp-heading-5">What every recruiter dossier includes</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Scoring runs in parallel the instant a call finishes so hiring managers never
                    wait on manual writeups.
                  </p>
                  <div className="lp-digest-row">
                    <span className="lp-title-4">Calibrated rubric scores</span>
                    <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                      Probabilistic scoring across four to five role specific criteria with clear
                      confidence levels.
                    </p>
                  </div>
                  <div className="lp-digest-row">
                    <span className="lp-title-4">Resume consistency verification</span>
                    <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                      Cross checks claims from the candidate resume against verbatim quotes from the
                      transcript.
                    </p>
                  </div>
                  <div className="lp-digest-row">
                    <span className="lp-title-4">Four pillar integrity telemetry</span>
                    <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                      Timestamped camera frames, focus logs, and scripted answer signals built for
                      human review.
                    </p>
                  </div>
                </article>

                <article className="lp-card">
                  <h3 className="lp-heading-5">Recent screened candidates</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Every candidate report exports as a clean PDF ready to share with your panel.
                  </p>

                  <div className="lp-digest-row">
                    <div className="lp-digest-top">
                      <span className="lp-title-4">Rohan Mehta, Backend Engineer</span>
                      <span className="lp-caption-3 lp-tag">Strong Hire</span>
                    </div>
                    <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                      Explained Redis hot key mitigation and cache invalidation with exact latency
                      numbers.
                    </p>
                    <span className="lp-caption-4 lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                      8.4 / 10 | 0 integrity flags
                    </span>
                  </div>

                  <div className="lp-digest-row">
                    <div className="lp-digest-top">
                      <span className="lp-title-4">Ananya Verma, Product Manager</span>
                      <span className="lp-caption-3 lp-tag">Hire</span>
                    </div>
                    <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                      Clear scope trade offs on enterprise onboarding launch and stakeholder
                      alignment.
                    </p>
                    <span className="lp-caption-4 lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                      7.9 / 10 | 0 integrity flags
                    </span>
                  </div>

                  <div className="lp-digest-row">
                    <div className="lp-digest-top">
                      <span className="lp-title-4">Kabir Nair, Full Stack Engineer</span>
                      <span className="lp-caption-3 lp-tag">Needs Review</span>
                    </div>
                    <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                      Resume claimed Kubernetes ownership but answers stayed surface level under
                      probing.
                    </p>
                    <span className="lp-caption-4 lp-mono" style={{ color: 'var(--lp-text-muted)' }}>
                      5.2 / 10 | 2 tab switches logged
                    </span>
                  </div>
                </article>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* === MANDATORY B11 TAGLINE REVEAL === */}
        <TaglineRevealSection />

        {/* === HOW IT WORKS === */}
        <section id="workflow" className="lp-section">
          <div className="lp-container">
            <RevealBlock>
              <div className="lp-section-head">
                <h2 className="lp-heading-2">Three steps from role link to shortlist</h2>
              </div>

              <div className="lp-steps-grid">
                <article className="lp-step-card">
                  <span className="lp-caption-4" style={{ color: 'var(--lp-text-muted)' }}>
                    Step 1
                  </span>
                  <h3 className="lp-title-2">Configure your role once</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Paste the job description, choose 10 or 30 minutes, select the difficulty bar,
                    and generate one reusable apply link.
                  </p>
                </article>

                <article className="lp-step-card">
                  <span className="lp-caption-4" style={{ color: 'var(--lp-text-muted)' }}>
                    Step 2
                  </span>
                  <h3 className="lp-title-2">Candidates complete live voice screens</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Applicants upload their resume, verify camera and mic, and speak directly with
                    Mach in fullscreen mode.
                  </p>
                </article>

                <article className="lp-step-card">
                  <span className="lp-caption-4" style={{ color: 'var(--lp-text-muted)' }}>
                    Step 3
                  </span>
                  <h3 className="lp-title-2">Review dossiers and shortlist</h3>
                  <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
                    Inspect calibrated scores, verbatim quotes, and integrity signals, then download
                    the PDF dossier for your panel.
                  </p>
                </article>
              </div>
            </RevealBlock>
          </div>
        </section>
      </main>

      {/* === FOOTER === */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <Link to="/" className="lp-brand-link">
            Mach<span className="lp-brand-accent">.</span>
          </Link>

          <div className="lp-footer-links">
            <button type="button" className="lp-footer-btn" onClick={() => setLegalModal('privacy')}>
              Privacy policy
            </button>
            <button type="button" className="lp-footer-btn" onClick={() => setLegalModal('terms')}>
              Terms of use
            </button>
            <a href="mailto:aman@trymach.dev?subject=Mach%20Inquiry" className="lp-footer-btn">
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
            className="lp-card"
            style={{ maxWidth: 500, width: '92%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="lp-heading-5">
              {legalModal === 'privacy' ? 'Privacy policy' : 'Terms of use'}
            </h3>
            <p className="lp-body-6" style={{ color: 'var(--lp-text-soft)' }}>
              {legalModal === 'privacy'
                ? 'Mach stores account profiles, interview transcripts, resume data, and proctoring telemetry strictly to generate interview reports and recruiter dossiers. Camera verification is disclosed upfront before every recruiter session.'
                : 'Mach provides AI assisted interview evaluation to support human hiring judgment. Teams should always combine automated dossiers with human review before making employment decisions.'}
            </p>
            <div>
              <button
                type="button"
                className="lp-btn-primary"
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
