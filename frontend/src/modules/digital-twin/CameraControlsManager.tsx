/**
 * AgriMind AI — Multi-Mode Camera Controller
 * Supports 8 specialized agricultural inspection camera presets:
 * Overview, Top-Down, Eye-Level, Free Orbit, Farmer Follow, Tractor Follow,
 * Field Inspection, and Crop Close-Up with smooth transitions and target tracking.
 */

import React, { useRef, useEffect } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

export type CameraPreset =
  | 'overview'
  | 'top'
  | 'eye'
  | 'free'
  | 'farmer'
  | 'tractor'
  | 'insp'
  | 'closeup'
  | 'reset';

interface CameraControlsManagerProps {
  preset: CameraPreset;
  focusTarget?: [number, number, number] | null;
  farmerPosition?: THREE.Vector3 | null;
  tractorPosition?: THREE.Vector3 | null;
  onPresetApplied?: () => void;
}

const PRESET_CONFIGS: Record<string, { position: [number, number, number]; target: [number, number, number] }> = {
  overview: { position: [0, 48, 70], target: [0, 0, 0] },
  top: { position: [0, 95, 0.1], target: [0, 0, 0] },
  eye: { position: [-14, 2.0, 16], target: [0, 1.4, 0] },
  free: { position: [25, 25, 30], target: [0, 0, 0] },
  reset: { position: [0, 48, 70], target: [0, 0, 0] },
};

export const CameraControlsManager: React.FC<CameraControlsManagerProps> = ({
  preset,
  focusTarget,
  farmerPosition,
  tractorPosition,
  onPresetApplied,
}) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const targetCamPos = useRef(new THREE.Vector3(0, 48, 70));
  const targetLookAt = useRef(new THREE.Vector3(0, 0, 0));
  const isTransitioning = useRef(false);

  useEffect(() => {
    if (preset === 'insp' && focusTarget) {
      targetLookAt.current.set(focusTarget[0], 0.2, focusTarget[2]);
      targetCamPos.current.set(focusTarget[0] + 6, 8, focusTarget[2] + 9);
      isTransitioning.current = true;
    } else if (preset === 'closeup' && focusTarget) {
      targetLookAt.current.set(focusTarget[0], 0.8, focusTarget[2]);
      targetCamPos.current.set(focusTarget[0] + 1.2, 1.4, focusTarget[2] + 2.0);
      isTransitioning.current = true;
    } else if (preset === 'farmer' && farmerPosition) {
      targetLookAt.current.set(farmerPosition.x, 1.2, farmerPosition.z);
      targetCamPos.current.set(farmerPosition.x, 3.2, farmerPosition.z + 6.5);
      isTransitioning.current = true;
    } else if (preset === 'tractor' && tractorPosition) {
      targetLookAt.current.set(tractorPosition.x, 1.5, tractorPosition.z);
      targetCamPos.current.set(tractorPosition.x, 4.5, tractorPosition.z + 9.0);
      isTransitioning.current = true;
    } else if (PRESET_CONFIGS[preset]) {
      const cfg = PRESET_CONFIGS[preset];
      targetCamPos.current.set(...cfg.position);
      targetLookAt.current.set(...cfg.target);
      isTransitioning.current = true;
    }
  }, [preset, focusTarget, farmerPosition, tractorPosition]);

  // Frame by frame update loop
  useFrame((_, delta) => {
    if (!controlsRef.current) return;

    // Follow Farmer in real-time if preset === 'farmer'
    if (preset === 'farmer' && farmerPosition && !isTransitioning.current) {
      controlsRef.current.target.lerp(
        new THREE.Vector3(farmerPosition.x, 1.2, farmerPosition.z),
        delta * 4.0
      );
      camera.position.lerp(
        new THREE.Vector3(farmerPosition.x, 3.2, farmerPosition.z + 6.5),
        delta * 4.0
      );
      controlsRef.current.update();
      return;
    }

    // Follow Tractor in real-time if preset === 'tractor'
    if (preset === 'tractor' && tractorPosition && !isTransitioning.current) {
      controlsRef.current.target.lerp(
        new THREE.Vector3(tractorPosition.x, 1.5, tractorPosition.z),
        delta * 3.5
      );
      camera.position.lerp(
        new THREE.Vector3(tractorPosition.x, 4.5, tractorPosition.z + 9.0),
        delta * 3.5
      );
      controlsRef.current.update();
      return;
    }

    // Animated lerp transition between presets
    if (isTransitioning.current) {
      const lerpSpeed = Math.min(1, delta * 3.5);
      camera.position.lerp(targetCamPos.current, lerpSpeed);
      controlsRef.current.target.lerp(targetLookAt.current, lerpSpeed);
      controlsRef.current.update();

      if (
        camera.position.distanceTo(targetCamPos.current) < 0.25 &&
        controlsRef.current.target.distanceTo(targetLookAt.current) < 0.25
      ) {
        isTransitioning.current = false;
        if (onPresetApplied) onPresetApplied();
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.06}
      maxPolarAngle={Math.PI / 2 - 0.03} // Prevents camera dipping underground
      minPolarAngle={0.05}
      minDistance={1.5}
      maxDistance={140}
    />
  );
};
