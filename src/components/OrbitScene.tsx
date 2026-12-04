import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
import { MathUtils } from 'three';
import type { Group, Mesh } from 'three';
import { AREA_COLORS, LIFE_AREAS } from '../store';
import type { LifeArea } from '../store';

export type OrbitSceneProps = {
  /** 0–100 per life area; drives the size and brightness of each orbiting node. */
  scores: Record<LifeArea, number | null>;
  /** 'always' while visible; 'demand' draws a still frame; 'never' pauses (off-screen / hidden tab). */
  frameloop: 'always' | 'demand' | 'never';
  lowPower?: boolean;
};

const TILTS: [number, number, number][] = [[1.2, 0.1, 0.2], [0.55, -0.6, 0.4], [1.45, 0.5, -0.3], [0.9, 0.9, 0.9], [1.65, -0.25, 1.2]];

function DimensionOrbit({ area, index, score }: { area: LifeArea; index: number; score: number | null }) {
  const group = useRef<Group>(null);
  const radius = 1.18 + index * 0.24;
  const speed = 0.16 - index * 0.018;
  const strength = (score ?? 20) / 100;
  const color = AREA_COLORS[area];
  useFrame((_, delta) => { if (group.current) group.current.rotation.z += delta * speed * (index % 2 ? -1 : 1); });
  return (
    <group rotation={TILTS[index]}>
      <group ref={group} rotation={[0, 0, (index / LIFE_AREAS.length) * Math.PI * 2]}>
        <mesh>
          <torusGeometry args={[radius, 0.0065 + strength * 0.006, 8, 160]} />
          <meshBasicMaterial color={color} transparent opacity={0.18 + strength * 0.42} />
        </mesh>
        <mesh position={[radius, 0, 0]}>
          <sphereGeometry args={[0.04 + strength * 0.05, 18, 18]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6 + strength * 1.6} />
        </mesh>
      </group>
    </group>
  );
}

function Core({ scores, lowPower }: Pick<OrbitSceneProps, 'scores' | 'lowPower'>) {
  const rig = useRef<Group>(null);
  const core = useRef<Mesh>(null);
  useFrame((state, delta) => {
    if (core.current) {
      core.current.rotation.y += delta * 0.18;
      core.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.22) * 0.12;
    }
    // Gentle pointer parallax: the system leans toward the cursor.
    if (rig.current) {
      rig.current.rotation.y = MathUtils.damp(rig.current.rotation.y, state.pointer.x * 0.35, 3, delta);
      rig.current.rotation.x = MathUtils.damp(rig.current.rotation.x, -state.pointer.y * 0.22, 3, delta);
    }
  });
  return (
    <group ref={rig}>
      <Float speed={1.15} rotationIntensity={0.12} floatIntensity={0.35}>
        <mesh ref={core}>
          <icosahedronGeometry args={[0.62, lowPower ? 2 : 4]} />
          <meshPhysicalMaterial color="#d6ae62" metalness={0.72} roughness={0.22} clearcoat={1} />
        </mesh>
        <mesh scale={0.82}>
          <sphereGeometry args={[1, 32, 32]} />
          <meshBasicMaterial color="#f5dba5" transparent opacity={0.05} />
        </mesh>
      </Float>
      {LIFE_AREAS.map((area, i) => <DimensionOrbit key={area} area={area} index={i} score={scores[area]} />)}
      {!lowPower && <Sparkles count={70} scale={5.7} size={1.7} speed={0.22} opacity={0.6} color="#d8c18f" />}
    </group>
  );
}

export default function OrbitScene({ scores, frameloop, lowPower }: OrbitSceneProps) {
  return (
    <Canvas frameloop={frameloop} camera={{ position: [0, 0, 6.6], fov: 38 }} dpr={lowPower ? 1 : [1, 1.5]} gl={{ alpha: true, antialias: !lowPower }}>
      <ambientLight intensity={0.65} />
      <pointLight position={[4, 4, 4]} intensity={32} color="#f0d5a0" />
      <pointLight position={[-4, -2, 2]} intensity={18} color="#6ba59a" />
      <Suspense fallback={null}><Core scores={scores} lowPower={lowPower} /></Suspense>
    </Canvas>
  );
}
