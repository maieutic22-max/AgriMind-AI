import React, { useRef, useEffect } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

export type CameraPreset = 'overview' | 'top' | 'eye' | 'focus' | 'reset';

interface CameraControlsManagerProps {
  preset: CameraPreset;
  focusTarget?: [number, number, number] | null;
  onPresetApplied?: () => void;
}

const PRESETS: Record<CameraPreset, { position: [number, number, number]; target: [number, number, number] }> = {
  overview: { position: [18, 18, 22], target: [0, 0, 0] },
  top: { position: [0, 36, 0.1], target: [0, 0, 0] },
  eye: { position: [-12, 2.5, 18], target: [0, 1.2, 0] },
  focus: { position: [0, 10, 12], target: [0, 0, 0] },
  reset: { position: [18, 18, 22], target: [0, 0, 0] },
};

export const CameraControlsManager: React.FC<CameraControlsManagerProps> = ({
  preset,
  focusTarget,
  onPresetApplied,
}) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  // Desired animated targets
  const targetCamPos = useRef(new THREE.Vector3(...PRESETS.overview.position));
  const targetLookAt = useRef(new THREE.Vector3(0, 0, 0));
  const isTransitioning = useRef(false);

  useEffect(() => {
    if (preset === 'focus' && focusTarget) {
      targetLookAt.current.set(focusTarget[0], 0, focusTarget[2]);
      targetCamPos.current.set(focusTarget[0] + 6, 8, focusTarget[2] + 9);
      isTransitioning.current = true;
    } else if (PRESETS[preset]) {
      const cfg = PRESETS[preset];
      targetCamPos.current.set(...cfg.position);
      targetLookAt.current.set(...cfg.target);
      isTransitioning.current = true;
    }
  }, [preset, focusTarget]);

  // Smooth frame-by-frame interpolation to target position
  useFrame((_, delta) => {
    if (!isTransitioning.current || !controlsRef.current) return;

    const lerpSpeed = Math.min(1, delta * 3.5);
    camera.position.lerp(targetCamPos.current, lerpSpeed);
    controlsRef.current.target.lerp(targetLookAt.current, lerpSpeed);
    controlsRef.current.update();

    // Check if close enough to conclude transition
    if (
      camera.position.distanceTo(targetCamPos.current) < 0.15 &&
      controlsRef.current.target.distanceTo(targetLookAt.current) < 0.15
    ) {
      isTransitioning.current = false;
      if (onPresetApplied) onPresetApplied();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.06}
      maxPolarAngle={Math.PI / 2 - 0.04} // Strictly prevents underground clipping
      minPolarAngle={0.08}
      minDistance={4}
      maxDistance={65}
      target={[0, 0, 0]}
    />
  );
};

