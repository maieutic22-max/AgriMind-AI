/**
 * AgriMind AI — Realistic Farmer Character & Animation Controller
 * Fully articulated Indian farmer character with dhoti, kurta, gamcha/pagdi,
 * procedural skeletal animation mixer, and equipped agricultural implements.
 */

import React, { useRef, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { FarmerState } from './farmer/FarmerBehaviourEngine';

interface FarmerCharacterProps {
  farmerState: FarmerState;
  onSelectFarmer?: () => void;
}

export const FarmerCharacter: React.FC<FarmerCharacterProps> = ({
  farmerState,
  onSelectFarmer,
}) => {
  const rootGroupRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);
  const sprayParticlesRef = useRef<THREE.Points>(null);

  const [isHovered, setIsHovered] = useState(false);

  // High quality Indian agricultural clothing materials
  const materials = useMemo(() => {
    // Canvas check pattern for kurta shirt
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f5f5f0';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#2b6cb0'; // Traditional blue check
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillRect(16, 16, 16, 16);
    const shirtTex = new THREE.CanvasTexture(canvas);
    shirtTex.wrapS = shirtTex.wrapT = THREE.RepeatWrapping;
    shirtTex.repeat.set(4, 3);

    return {
      skin: new THREE.MeshStandardMaterial({ color: '#8a5a3a', roughness: 0.8 }),
      kurta: new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.9 }),
      dhoti: new THREE.MeshStandardMaterial({ color: '#f0eee4', roughness: 0.95 }),
      pagdi: new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.85 }), // Saffron gamcha
      sandals: new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 0.9 }),
      black: new THREE.MeshStandardMaterial({ color: '#1a1410', roughness: 0.9 }),
      toolWood: new THREE.MeshStandardMaterial({ color: '#543d2b', roughness: 0.85 }),
      toolMetal: new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.7, roughness: 0.3 }),
      sprayTank: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 }),
      sprayMist: new THREE.PointsMaterial({ color: '#bae6fd', size: 0.05, transparent: true, opacity: 0.7 }),
    };
  }, []);

  // Frame animation loop
  useFrame((state) => {
    if (!rootGroupRef.current) return;

    // If indoors (at night), hide character model
    if (farmerState.isIndoors) {
      rootGroupRef.current.visible = false;
      return;
    }
    rootGroupRef.current.visible = true;

    // Smoothly interpolate root position and heading
    rootGroupRef.current.position.lerp(farmerState.position, 0.2);
    rootGroupRef.current.rotation.y = THREE.MathUtils.lerp(
      rootGroupRef.current.rotation.y,
      farmerState.heading,
      0.15
    );

    const elapsed = state.clock.getElapsedTime();
    const act = farmerState.currentActivity;
    const isWalking = act === 'WALK';

    // 1. Walking Animation Cycle
    if (isWalking) {
      const walkFreq = 7.5;
      const swing = Math.sin(elapsed * walkFreq) * 0.55;
      const bounce = Math.abs(Math.sin(elapsed * walkFreq)) * 0.05;

      // Vertical hip bounce
      rootGroupRef.current.position.y = bounce;

      if (leftLegRef.current && rightLegRef.current) {
        leftLegRef.current.rotation.x = swing;
        rightLegRef.current.rotation.x = -swing;
      }
      if (leftKneeRef.current && rightKneeRef.current) {
        leftKneeRef.current.rotation.x = Math.max(0, -Math.cos(elapsed * walkFreq)) * 0.7;
        rightKneeRef.current.rotation.x = Math.max(0, Math.cos(elapsed * walkFreq)) * 0.7;
      }
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -swing * 0.7;
        rightArmRef.current.rotation.x = swing * 0.7;
      }
      if (torsoRef.current) {
        torsoRef.current.rotation.x = 0.08; // Slight forward walk lean
        torsoRef.current.rotation.z = Math.sin(elapsed * walkFreq) * 0.03;
      }
      if (headRef.current) {
        headRef.current.rotation.x = 0;
      }
    } else {
      // Stationary: reset bounce
      rootGroupRef.current.position.y = 0;

      // 2. Agricultural Task Specific Postures & Keyframes
      let targetTorsoX = 0;
      let targetHeadX = 0;
      let targetArmLX = 0;
      let targetArmRX = 0;
      let targetLegLX = 0;
      let targetLegRX = 0;

      if (act === 'INSPECT') {
        // Leaning forward, examining leaves
        targetTorsoX = 0.65;
        targetHeadX = -0.3;
        targetArmRX = -0.8 + Math.sin(elapsed * 2.0) * 0.15; // Gentle hand reaching
        targetArmLX = -0.3;
      } else if (act === 'WEED') {
        // Rhythmic swinging of kodali / hoe into ground
        const weedSwing = Math.sin(elapsed * 4.0);
        targetTorsoX = 0.8 + weedSwing * 0.2;
        targetArmRX = -1.2 + weedSwing * 0.5;
        targetArmLX = -1.0 + weedSwing * 0.4;
        targetHeadX = -0.4;
      } else if (act === 'OPERATE_VALVE') {
        // Turning rotary pump valve
        targetTorsoX = 0.25;
        targetArmRX = -1.3 + Math.sin(elapsed * 3.5) * 0.2;
        targetArmLX = -1.3 + Math.cos(elapsed * 3.5) * 0.2;
      } else if (act === 'SPRAY') {
        // Sweeping spray lance side to side
        targetTorsoX = 0.1;
        targetArmRX = -1.1 + Math.sin(elapsed * 1.8) * 0.35;
        targetArmLX = -0.4; // Holding strap
      } else if (act === 'HARVEST') {
        // Squatting down to cut stems & collect crops
        targetTorsoX = 1.0;
        targetLegLX = 0.4;
        targetLegRX = 0.4;
        targetArmRX = -1.4 + Math.sin(elapsed * 3.0) * 0.2;
        targetArmLX = -1.1;
      } else if (act === 'REST') {
        // Relaxed resting posture
        targetTorsoX = -0.05;
        targetArmRX = 0.1;
        targetArmLX = 0.1;
      } else {
        // Idle breathing
        targetTorsoX = Math.sin(elapsed * 1.2) * 0.02;
        targetArmRX = 0.05;
        targetArmLX = 0.05;
      }

      // Smoothly blend to posture
      const blend = 0.1;
      if (torsoRef.current) torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, targetTorsoX, blend);
      if (headRef.current) headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, targetHeadX, blend);
      if (rightArmRef.current) rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, targetArmRX, blend);
      if (leftArmRef.current) leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, targetArmLX, blend);
      if (leftLegRef.current) leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, targetLegLX, blend);
      if (rightLegRef.current) rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, targetLegRX, blend);
    }
  });

  const act = farmerState.currentActivity;
  const showHoe = act === 'WEED' || act === 'WALK';
  const showSprayer = act === 'SPRAY';
  const showHarvestCrate = act === 'HARVEST';

  return (
    <group
      ref={rootGroupRef}
      onClick={(e) => {
        e.stopPropagation();
        if (onSelectFarmer) onSelectFarmer();
      }}
      onPointerOver={() => setIsHovered(true)}
      onPointerOut={() => setIsHovered(false)}
    >
      {/* Pelvis & Lower Torso */}
      <group position={[0, 0.95, 0]}>
        {/* Torso Group (Chest, Head, Arms) */}
        <group ref={torsoRef} position={[0, 0, 0]}>
          {/* Kurta Body */}
          <mesh position={[0, 0.32, 0]} castShadow material={materials.kurta}>
            <cylinderGeometry args={[0.2, 0.18, 0.64, 12]} />
          </mesh>
          {/* Neck */}
          <mesh position={[0, 0.68, 0]} material={materials.skin}>
            <cylinderGeometry args={[0.05, 0.055, 0.1, 8]} />
          </mesh>

          {/* Head & Pagdi / Gamcha Group with Indian Farmer Features */}
          <group ref={headRef} position={[0, 0.78, 0]}>
            {/* Cranium */}
            <mesh position={[0, 0.07, 0]} scale={[1, 1.15, 1]} castShadow material={materials.skin}>
              <sphereGeometry args={[0.105, 12, 10]} />
            </mesh>
            {/* Nose */}
            <mesh position={[0, 0.06, 0.1]} material={materials.skin}>
              <sphereGeometry args={[0.02, 8, 8]} />
            </mesh>
            {/* Left & Right Eyes */}
            <mesh position={[0.04, 0.1, 0.095]} material={materials.black}>
              <sphereGeometry args={[0.008, 8, 8]} />
            </mesh>
            <mesh position={[-0.04, 0.1, 0.095]} material={materials.black}>
              <sphereGeometry args={[0.008, 8, 8]} />
            </mesh>
            {/* Traditional Mustache */}
            <mesh position={[0, 0.03, 0.1]} material={materials.black}>
              <boxGeometry args={[0.08, 0.015, 0.02]} />
            </mesh>
            {/* Left & Right Ears */}
            <mesh position={[0.105, 0.07, 0]} material={materials.skin}>
              <sphereGeometry args={[0.025, 8, 8]} />
            </mesh>
            <mesh position={[-0.105, 0.07, 0]} material={materials.skin}>
              <sphereGeometry args={[0.025, 8, 8]} />
            </mesh>
            {/* Pagdi / Turban */}
            <mesh position={[0, 0.15, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.pagdi}>
              <torusGeometry args={[0.105, 0.04, 8, 16]} />
            </mesh>
            <mesh position={[0, 0.1, 0]} material={materials.pagdi}>
              <sphereGeometry args={[0.11, 12, 8, 0, Math.PI * 2, 0, 1.4]} />
            </mesh>
            {/* Trailing Gamcha cloth */}
            <mesh position={[0.04, 0.04, -0.13]} material={materials.pagdi}>
              <boxGeometry args={[0.06, 0.2, 0.02]} />
            </mesh>
          </group>

          {/* Left Arm & Elbow */}
          <group ref={leftArmRef} position={[0.24, 0.58, 0]}>
            <mesh position={[0, -0.15, 0]} castShadow material={materials.kurta}>
              <cylinderGeometry args={[0.055, 0.045, 0.3, 8]} />
            </mesh>
            <group ref={leftElbowRef} position={[0, -0.3, 0]}>
              <mesh position={[0, -0.14, 0]} castShadow material={materials.skin}>
                <cylinderGeometry args={[0.042, 0.035, 0.28, 8]} />
              </mesh>
            </group>
          </group>

          {/* Right Arm & Equipped Tool Hand */}
          <group ref={rightArmRef} position={[-0.24, 0.58, 0]}>
            <mesh position={[0, -0.15, 0]} castShadow material={materials.kurta}>
              <cylinderGeometry args={[0.055, 0.045, 0.3, 8]} />
            </mesh>
            <group ref={rightElbowRef} position={[0, -0.3, 0]}>
              <mesh position={[0, -0.14, 0]} castShadow material={materials.skin}>
                <cylinderGeometry args={[0.042, 0.035, 0.28, 8]} />
              </mesh>

              {/* Equipped Hoe / Kodali */}
              {showHoe && (
                <group position={[0, -0.3, 0]} rotation={[0.4, 0, 0]}>
                  {/* Long Wooden Handle */}
                  <mesh position={[0, -0.3, 0]} material={materials.toolWood}>
                    <cylinderGeometry args={[0.018, 0.018, 1.1, 6]} />
                  </mesh>
                  {/* Metal Blade Head */}
                  <mesh position={[0, -0.85, 0.08]} rotation={[0.3, 0, 0]} material={materials.toolMetal}>
                    <boxGeometry args={[0.16, 0.03, 0.12]} />
                  </mesh>
                </group>
              )}

              {/* Equipped Spray Lance */}
              {showSprayer && (
                <group position={[0, -0.3, 0]} rotation={[1.1, 0, 0]}>
                  <mesh position={[0, -0.4, 0]} material={materials.toolMetal}>
                    <cylinderGeometry args={[0.012, 0.012, 0.9, 6]} />
                  </mesh>
                  {/* Spray Mist Particles */}
                  <points ref={sprayParticlesRef} position={[0, -0.9, 0]}>
                    <bufferGeometry>
                      <bufferAttribute
                        attach="attributes-position"
                        args={[new Float32Array(30 * 3), 3]}
                      />
                    </bufferGeometry>
                    <primitive object={materials.sprayMist} attach="material" />
                  </points>
                </group>
              )}
            </group>
          </group>

          {/* Backpack Sprayer Tank */}
          {showSprayer && (
            <group position={[0, 0.35, -0.16]}>
              <mesh castShadow material={materials.sprayTank}>
                <boxGeometry args={[0.34, 0.48, 0.18]} />
              </mesh>
            </group>
          )}

          {/* Harvested Vegetable / Cotton Crate */}
          {showHarvestCrate && (
            <group position={[0, 0.2, 0.35]}>
              <mesh castShadow material={materials.toolWood}>
                <boxGeometry args={[0.42, 0.25, 0.3]} />
              </mesh>
            </group>
          )}
        </group>

        {/* Draped Dhoti Hips */}
        <mesh position={[0, -0.15, 0]} castShadow material={materials.dhoti}>
          <cylinderGeometry args={[0.2, 0.26, 0.45, 12]} />
        </mesh>

        {/* Left Leg & Knee */}
        <group ref={leftLegRef} position={[0.1, -0.05, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow material={materials.dhoti}>
            <cylinderGeometry args={[0.095, 0.08, 0.45, 8]} />
          </mesh>
          <group ref={leftKneeRef} position={[0, -0.45, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow material={materials.skin}>
              <cylinderGeometry args={[0.07, 0.05, 0.36, 8]} />
            </mesh>
            <mesh position={[0, -0.38, 0.04]} material={materials.sandals}>
              <boxGeometry args={[0.09, 0.05, 0.22]} />
            </mesh>
          </group>
        </group>

        {/* Right Leg & Knee */}
        <group ref={rightLegRef} position={[-0.1, -0.05, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow material={materials.dhoti}>
            <cylinderGeometry args={[0.095, 0.08, 0.45, 8]} />
          </mesh>
          <group ref={rightKneeRef} position={[0, -0.45, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow material={materials.skin}>
              <cylinderGeometry args={[0.07, 0.05, 0.36, 8]} />
            </mesh>
            <mesh position={[0, -0.38, 0.04]} material={materials.sandals}>
              <boxGeometry args={[0.09, 0.05, 0.22]} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Floating 3D Activity Status Pill */}
      <Html
        position={[0, 2.3, 0]}
        center
        distanceFactor={16}
        className="pointer-events-none select-none transition-all"
      >
        <div
          className={`px-2.5 py-1 rounded-xl backdrop-blur-md text-[11px] font-bold shadow-lg border flex items-center gap-1.5 whitespace-nowrap ${
            isHovered
              ? 'bg-emerald-950/95 text-emerald-200 border-emerald-500/60 ring-2 ring-emerald-500/30'
              : 'bg-slate-900/85 text-slate-200 border-white/10'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{farmerState.activityLabel}</span>
        </div>
      </Html>
    </group>
  );
};
