import { Component, lazy, Suspense, useRef } from 'react';
import type { ReactNode } from 'react';
import { useInView, useMediaQuery, usePageVisible, supportsWebGL } from '../lib/hooks';
import { AREA_COLORS, LIFE_AREAS } from '../store';
import type { LifeArea } from '../store';

// Three.js is ~600 kB: it is only downloaded when the hero actually renders with WebGL available.
const OrbitScene = lazy(() => import('./OrbitScene'));

/** Light 2D version of the orbit — used without WebGL, with reduced data, or while the 3D scene loads. */
export function StaticOrbit({ scores }: { scores: Record<LifeArea, number | null> }) {
  return (
    <svg className="static-orbit" viewBox="-160 -160 320 320" aria-hidden="true">
      <defs><radialGradient id="core-grad" cx="40%" cy="35%"><stop offset="0%" stopColor="#f5dba5" /><stop offset="100%" stopColor="#9b7233" /></radialGradient></defs>
      {LIFE_AREAS.map((area, i) => {
        const r = 62 + i * 16;
        const s = (scores[area] ?? 20) / 100;
        const a = (i / LIFE_AREAS.length) * Math.PI * 2 - Math.PI / 2;
        return (
          <g key={area} transform={`rotate(${i * 24 - 30}) scale(1 ${0.42 + i * 0.07})`}>
            <circle r={r} fill="none" stroke={AREA_COLORS[area]} strokeOpacity={0.2 + s * 0.45} strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <circle cx={Math.cos(a) * r} cy={Math.sin(a) * r} r={3 + s * 3} fill={AREA_COLORS[area]} />
          </g>
        );
      })}
      <circle r="34" fill="url(#core-grad)" opacity="0.9" />
    </svg>
  );
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.warn('3D scene disabled after an error:', error); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export default function HeroVisual({ scores }: { scores: Record<LifeArea, number | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const inView = useInView(ref, '80px');
  const pageVisible = usePageVisible();
  const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4 || window.innerWidth < 620;
  const frameloop = !inView || !pageVisible ? 'never' : reduced ? 'demand' : 'always';
  const fallback = <StaticOrbit scores={scores} />;
  return (
    <div ref={ref} className="orbit-canvas" role="img" aria-label="Orbit of progress: five life areas sized by your recent consistency">
      {supportsWebGL() ? (
        <SceneBoundary fallback={fallback}>
          <Suspense fallback={fallback}><OrbitScene scores={scores} frameloop={frameloop} lowPower={lowPower} /></Suspense>
        </SceneBoundary>
      ) : fallback}
    </div>
  );
}
