import { useEffect, useLayoutEffect, useRef } from 'react';

export interface SegOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: 'light' | 'dark';
  fullWidth?: boolean;
  ariaLabel?: string;
}

interface SpringState {
  x1: number;
  x2: number;
  v1: number;
  v2: number;
  targetX1: number;
  targetX2: number;
  k1: number;
  c1: number;
  k2: number;
  c2: number;
  initialized: boolean;
}

// Coupled dual-edge spring constants:
// Leading edge (zeta ~ 0.79): fluid glide with soft cushioned settle (~350ms)
// Trailing edge (zeta ~ 0.89): velvety catch-up (~540ms), creating ~35% organic stretch mid-flight
const LEAD_STIFFNESS = 130;
const LEAD_DAMPING = 18;
const TRAIL_STIFFNESS = 58;
const TRAIL_DAMPING = 13.5;

/**
 * Fluid physics-driven segmented pill control.
 * Simulates two coupled springs (left edge & right edge) in requestAnimationFrame
 * so both edges start smoothly at t=0 with asymmetric stiffnesses—stretching
 * the pill mid-flight with volume-conserving vertical squash, then compressing
 * smoothly into its resting slot. Fully interruptible mid-swipe.
 */
export default function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  variant = 'light',
  fullWidth = false,
  ariaLabel,
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const lastTrackWidthRef = useRef<number>(0);

  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const springRef = useRef<SpringState>({
    x1: 4,
    x2: 4,
    v1: 0,
    v2: 0,
    targetX1: 4,
    targetX2: 4,
    k1: LEAD_STIFFNESS,
    c1: LEAD_DAMPING,
    k2: LEAD_STIFFNESS,
    c2: LEAD_DAMPING,
    initialized: false,
  });

  function applyThumbVisual(left: number, width: number, scaleY: number) {
    const thumb = thumbRef.current;
    if (!thumb) return;
    thumb.style.opacity = '1';
    thumb.style.width = `${width.toFixed(2)}px`;
    thumb.style.transform = `translate3d(${left.toFixed(2)}px, 0, 0) scaleY(${scaleY.toFixed(4)})`;
  }

  function startSpringLoop() {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const s = springRef.current;
      // Clamp frame delta and substep for consistent physics across 60Hz–240Hz displays
      const frameDt = Math.min((now - lastTimeRef.current) / 1000, 0.04);
      lastTimeRef.current = now;

      const substeps = frameDt > 0.012 ? 2 : 1;
      const dt = frameDt / substeps;

      for (let i = 0; i < substeps; i++) {
        const a1 = -s.k1 * (s.x1 - s.targetX1) - s.c1 * s.v1;
        s.v1 += a1 * dt;
        s.x1 += s.v1 * dt;

        const a2 = -s.k2 * (s.x2 - s.targetX2) - s.c2 * s.v2;
        s.v2 += a2 * dt;
        s.x2 += s.v2 * dt;
      }

      const left = Math.min(s.x1, s.x2);
      const width = Math.max(24, Math.abs(s.x2 - s.x1));
      const targetWidth = Math.max(24, s.targetX2 - s.targetX1);
      const stretchRatio = Math.max(0.84, Math.min(1.55, width / targetWidth));
      // Volume-conserving vertical squash synchronized with horizontal elongation
      const scaleY = 1 / Math.pow(stretchRatio, 0.34);

      applyThumbVisual(left, width, scaleY);

      const settled =
        Math.abs(s.x1 - s.targetX1) < 0.08 &&
        Math.abs(s.x2 - s.targetX2) < 0.08 &&
        Math.abs(s.v1) < 0.5 &&
        Math.abs(s.v2) < 0.5;

      if (settled) {
        s.x1 = s.targetX1;
        s.x2 = s.targetX2;
        s.v1 = 0;
        s.v2 = 0;
        applyThumbVisual(s.targetX1, s.targetX2 - s.targetX1, 1);
        rafRef.current = null;
        return;
      }

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }

  // Trigger coupled spring whenever activeIndex changes
  useLayoutEffect(() => {
    const track = trackRef.current;
    const btn = btnRefs.current[activeIndex];
    if (!track || !btn) return;

    const nextX1 = btn.offsetLeft;
    const nextX2 = btn.offsetLeft + btn.offsetWidth;
    const s = springRef.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    lastTrackWidthRef.current = track.clientWidth;

    if (!s.initialized || reducedMotion) {
      s.x1 = nextX1;
      s.x2 = nextX2;
      s.v1 = 0;
      s.v2 = 0;
      s.targetX1 = nextX1;
      s.targetX2 = nextX2;
      s.initialized = true;
      applyThumbVisual(nextX1, nextX2 - nextX1, 1);
      return;
    }

    const movingRight = nextX1 > s.targetX1;
    const movingLeft = nextX1 < s.targetX1;

    if (movingRight) {
      // Right edge leads fast, left edge trails softly -> smooth stretch & settle
      s.k2 = LEAD_STIFFNESS;
      s.c2 = LEAD_DAMPING;
      s.k1 = TRAIL_STIFFNESS;
      s.c1 = TRAIL_DAMPING;
    } else if (movingLeft) {
      // Left edge leads fast, right edge trails softly
      s.k1 = LEAD_STIFFNESS;
      s.c1 = LEAD_DAMPING;
      s.k2 = TRAIL_STIFFNESS;
      s.c2 = TRAIL_DAMPING;
    } else {
      s.k1 = LEAD_STIFFNESS;
      s.c1 = LEAD_DAMPING;
      s.k2 = LEAD_STIFFNESS;
      s.c2 = LEAD_DAMPING;
    }

    s.targetX1 = nextX1;
    s.targetX2 = nextX2;
    startSpringLoop();
  }, [activeIndex, options.length]);

  // Separate ResizeObserver mounted once; only repositions if track width actually changes
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const observer = new ResizeObserver(() => {
      const currentWidth = track.clientWidth;
      if (currentWidth === lastTrackWidthRef.current) return;
      lastTrackWidthRef.current = currentWidth;

      const btn = btnRefs.current[activeIndexRef.current];
      if (!btn) return;

      const nextX1 = btn.offsetLeft;
      const nextX2 = btn.offsetLeft + btn.offsetWidth;
      const s = springRef.current;
      s.x1 = nextX1;
      s.x2 = nextX2;
      s.v1 = 0;
      s.v2 = 0;
      s.targetX1 = nextX1;
      s.targetX2 = nextX2;
      applyThumbVisual(nextX1, nextX2 - nextX1, 1);
    });

    observer.observe(track);
    return () => {
      observer.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return (
    <div
      ref={trackRef}
      className={fullWidth ? 'seg-control full' : 'seg-control'}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        className={
          variant === 'dark' ? 'seg-thumb seg-thumb-dark' : 'seg-thumb seg-thumb-light'
        }
      />

      {options.map((opt, idx) => {
        const isActive = opt.value === value;
        const activeClass =
          variant === 'dark' ? 'seg-btn is-active-dark' : 'seg-btn is-active-light';

        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={isActive ? activeClass : 'seg-btn'}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
