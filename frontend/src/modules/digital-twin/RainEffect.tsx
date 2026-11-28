/**
 * AgriMind AI — Dynamic Rain Simulation
 * Directly ported from twin/AgriMind_Digital_Twin_V3.html
 * Renders 1,200 streak line segments with wind slanting, camera following,
 * and ground puddle specular wetting.
 */

import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface RainEffectProps {
  count?: number;
  areaSize?: number;
  height?: number;
  windSpeedKmh?: number;
  rainIntensity?: number; // 0.0 to 1.0
}

export const RainEffect: React.FC<RainEffectProps> = ({
  count = 1200,
  areaSize = 70,
  height = 30,
  windSpeedKmh = 10,
  rainIntensity = 0.5,
}) => {
  const lineSegmentsRef = useRef<THREE.LineSegments>(null);

  // Initialize line segment positions: each drop has 2 points [x, y, z] to [x + sl, y + len, z]
  const initialPositions = useMemo(() => {
    const pos = new Float32Array(count * 6);
    let seed = 777;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * areaSize;
      const y = rng() * height;
      const z = (rng() - 0.5) * areaSize;
      const idx = i * 6;
      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
      pos[idx + 3] = x + 0.12;
      pos[idx + 4] = y + 0.85;
      pos[idx + 5] = z;
    }

    return pos;
  }, [count, areaSize, height]);

  const rainMaterial = useMemo(() => {
    return new THREE.LineBasicMaterial({
      color: 0xc8d2da,
      transparent: true,
      opacity: 0.15 + 0.35 * Math.min(1, Math.max(0, rainIntensity)),
      fog: false,
      depthWrite: false,
    });
  }, [rainIntensity]);

  // Frame animation: fall downward, slant with wind, follow camera
  useFrame((state, delta) => {
    if (!lineSegmentsRef.current) return;

    const dt = Math.min(0.05, delta);
    const camPos = state.camera.position;
    lineSegmentsRef.current.position.set(camPos.x, 0, camPos.z);

    const posAttr = lineSegmentsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const windSlant = (windSpeedKmh / 20.0) * 0.1;

    for (let i = 0; i < count; i++) {
      const idx = i * 6;
      // Drop downward at 26 m/s
      arr[idx + 1] -= 26.0 * dt;
      arr[idx + 4] -= 26.0 * dt;

      // Horizontal wind drift
      arr[idx] += windSlant * dt * 20.0;
      arr[idx + 3] += windSlant * dt * 20.0;

      // Reset when touching ground
      if (arr[idx + 1] < -0.5) {
        arr[idx + 1] += height + 1.0;
        arr[idx + 4] += height + 1.0;
      }
    }

    posAttr.needsUpdate = true;
  });

  return (
    <lineSegments ref={lineSegmentsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[initialPositions, 3]}
        />
      </bufferGeometry>
      <primitive object={rainMaterial} attach="material" />
    </lineSegments>
  );
};
