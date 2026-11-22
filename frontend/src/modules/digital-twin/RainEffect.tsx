import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface RainEffectProps {
  count?: number;
  areaSize?: number;
  height?: number;
  windSpeedKmh?: number;
}

export const RainEffect: React.FC<RainEffectProps> = ({
  count = 1200,
  areaSize = 50,
  height = 24,
  windSpeedKmh = 10,
}) => {
  const pointsRef = useRef<THREE.Points>(null);

  // Initialize random particle positions
  const [positions, velocities] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * areaSize; // X
      pos[i * 3 + 1] = Math.random() * height; // Y
      pos[i * 3 + 2] = (Math.random() - 0.5) * areaSize; // Z

      vel[i] = 16 + Math.random() * 8; // fall speed (m/s)
    }

    return [pos, vel];
  }, [count, areaSize, height]);

  // Animate raindrops falling vertically with subtle wind drift
  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    const posAttr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const array = posAttr.array as Float32Array;
    const windDrift = (windSpeedKmh / 35.0) * delta * 2.5;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      // Fall down
      array[idx + 1] -= velocities[i] * delta;
      // Drift horizontally with wind
      array[idx] += windDrift;

      // Recycle raindrop once it touches ground level
      if (array[idx + 1] < 0.05) {
        array[idx + 1] = height;
        array[idx] = (Math.random() - 0.5) * areaSize;
        array[idx + 2] = (Math.random() - 0.5) * areaSize;
      }
    }

    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        color="#a5f3fc"
        size={0.12}
        transparent
        opacity={0.7}
        depthWrite={false}
      />
    </points>
  );
};
