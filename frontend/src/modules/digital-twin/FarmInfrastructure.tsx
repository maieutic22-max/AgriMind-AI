import React from 'react';

interface FarmInfrastructureProps {
  showStructures?: boolean;
  showMachinery?: boolean;
}

export const FarmInfrastructure: React.FC<FarmInfrastructureProps> = ({
  showStructures = true,
  showMachinery = true,
}) => {
  return (
    <group>
      {/* 1. Indian Kisan Bhavan / Farmhouse Compound */}
      {showStructures && (
        <group position={[-12.5, 0, 7.5]}>
          {/* Stone Plinth / Raised Foundation */}
          <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.8, 0.3, 3.8]} />
            <meshStandardMaterial color="#78716c" roughness={0.9} />
          </mesh>

          {/* Plastered Brick Walls (Warm Cream / Whitewashed) */}
          <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.2, 1.8, 3.2]} />
            <meshStandardMaterial color="#f5f5f4" roughness={0.85} />
          </mesh>

          {/* Terracotta Tiled Pitched Gable Roof */}
          <mesh position={[0, 2.5, 0]} rotation={[0, 0, 0]} castShadow>
            <coneGeometry args={[3.2, 1.2, 4]} />
            <meshStandardMaterial color="#9a3412" roughness={0.7} />
          </mesh>

          {/* Rooftop Solar PV Panels (Modern Clean Energy Farming) */}
          <mesh position={[0.6, 2.45, 0.8]} rotation={[-0.45, 0, 0]} castShadow>
            <boxGeometry args={[1.6, 0.04, 1.1]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.3} metalness={0.8} />
          </mesh>

          {/* Shaded Front Verandah / Porch */}
          <group position={[0, 0, 1.9]}>
            {/* Verandah Floor */}
            <mesh position={[0, 0.15, 0]} receiveShadow>
              <boxGeometry args={[3.8, 0.28, 1.2]} />
              <meshStandardMaterial color="#a8a29e" roughness={0.85} />
            </mesh>
            {/* Wooden Support Posts */}
            {[-1.6, 0, 1.6].map((x, idx) => (
              <mesh key={`post-${idx}`} position={[x, 0.9, 0.45]} castShadow>
                <cylinderGeometry args={[0.06, 0.06, 1.5, 8]} />
                <meshStandardMaterial color="#78350f" roughness={0.8} />
              </mesh>
            ))}
            {/* Verandah Eaves Overhang */}
            <mesh position={[0, 1.7, 0.25]} rotation={[0.2, 0, 0]} castShadow>
              <boxGeometry args={[4.2, 0.08, 1.4]} />
              <meshStandardMaterial color="#9a3412" roughness={0.7} />
            </mesh>
          </group>

          {/* Wooden Front Door */}
          <mesh position={[0, 0.9, 1.62]} castShadow>
            <boxGeometry args={[0.7, 1.4, 0.05]} />
            <meshStandardMaterial color="#5c2c16" roughness={0.8} />
          </mesh>

          {/* Shuttered Windows */}
          <mesh position={[-1.2, 1.2, 1.62]} castShadow>
            <boxGeometry args={[0.6, 0.65, 0.04]} />
            <meshStandardMaterial color="#451a03" roughness={0.7} />
          </mesh>
          <mesh position={[1.2, 1.2, 1.62]} castShadow>
            <boxGeometry args={[0.6, 0.65, 0.04]} />
            <meshStandardMaterial color="#451a03" roughness={0.7} />
          </mesh>
        </group>
      )}

      {/* 2. Borewell Pump House & Elevated Water Tower */}
      {showStructures && (
        <group position={[-6.5, 0, -2.5]}>
          {/* Small Brick Pump House */}
          <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.8, 1.5, 1.8]} />
            <meshStandardMaterial color="#b45309" roughness={0.85} />
          </mesh>
          {/* Tin Shed Slanted Roof */}
          <mesh position={[0, 1.55, 0]} rotation={[0.1, 0, 0]} castShadow>
            <boxGeometry args={[2.0, 0.06, 2.0]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.6} />
          </mesh>
          {/* Metal Vent Door */}
          <mesh position={[0, 0.6, 0.92]}>
            <boxGeometry args={[0.6, 1.1, 0.04]} />
            <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.7} />
          </mesh>

          {/* Elevated Water Storage Scaffold (Steel Legs) */}
          <group position={[2.4, 0, 0]}>
            {[-0.6, 0.6].map((x) =>
              [-0.6, 0.6].map((z) => (
                <mesh key={`leg-${x}-${z}`} position={[x, 1.4, z]} castShadow>
                  <cylinderGeometry args={[0.04, 0.04, 2.8, 8]} />
                  <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.7} />
                </mesh>
              ))
            )}
            {/* Scaffold Platform */}
            <mesh position={[0, 2.8, 0]} castShadow>
              <boxGeometry args={[1.5, 0.1, 1.5]} />
              <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.6} />
            </mesh>
            {/* Heavy-Duty Blue Water Storage Tank */}
            <mesh position={[0, 3.5, 0]} castShadow>
              <cylinderGeometry args={[0.65, 0.65, 1.3, 16]} />
              <meshStandardMaterial color="#0284c7" roughness={0.4} />
            </mesh>
            {/* Feeder Pipe to Canal */}
            <mesh position={[-0.8, 1.5, 0]} rotation={[0, 0, -0.2]}>
              <cylinderGeometry args={[0.03, 0.03, 3.2, 8]} />
              <meshStandardMaterial color="#0369a1" roughness={0.4} metalness={0.5} />
            </mesh>
          </group>
        </group>
      )}

      {/* 3. Detailed Indian Agricultural Tractor (Mahindra archetype) */}
      {showMachinery && (
        <group position={[-10.5, 0, 4.2]} rotation={[0, 0.45, 0]}>
          {/* Main Tractor Chassis / Engine Hood */}
          <mesh position={[0, 0.82, 0.4]} castShadow>
            <boxGeometry args={[0.85, 0.65, 1.4]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} metalness={0.3} />
          </mesh>

          {/* Front Grille */}
          <mesh position={[0, 0.8, 1.12]} castShadow>
            <boxGeometry args={[0.75, 0.55, 0.08]} />
            <meshStandardMaterial color="#1e293b" roughness={0.7} />
          </mesh>

          {/* Headlights */}
          {[-0.26, 0.26].map((x, i) => (
            <mesh key={`headlight-${i}`} position={[x, 0.95, 1.15]}>
              <cylinderGeometry args={[0.07, 0.07, 0.05, 12]} />
              <meshStandardMaterial color="#fef08a" emissive="#fef08a" emissiveIntensity={0.6} />
            </mesh>
          ))}

          {/* Vertical Exhaust Stack */}
          <mesh position={[0.32, 1.45, 0.8]} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.8, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.8} />
          </mesh>

          {/* Driver Seat & Steering Station */}
          <mesh position={[0, 0.95, -0.35]} castShadow>
            <boxGeometry args={[0.5, 0.5, 0.4]} />
            <meshStandardMaterial color="#18181b" roughness={0.8} />
          </mesh>
          {/* Steering Wheel */}
          <mesh position={[0, 1.25, 0.05]} rotation={[0.6, 0, 0]}>
            <torusGeometry args={[0.15, 0.02, 8, 16]} />
            <meshStandardMaterial color="#09090b" roughness={0.5} />
          </mesh>

          {/* Roll-Over Protection Bar (ROPS) */}
          <mesh position={[0, 1.85, -0.5]} castShadow>
            <boxGeometry args={[0.9, 0.08, 0.08]} />
            <meshStandardMaterial color="#ffffff" roughness={0.4} />
          </mesh>
          {[-0.42, 0.42].map((x, i) => (
            <mesh key={`rops-leg-${i}`} position={[x, 1.4, -0.5]} castShadow>
              <cylinderGeometry args={[0.04, 0.04, 1.1, 8]} />
              <meshStandardMaterial color="#ffffff" roughness={0.4} />
            </mesh>
          ))}

          {/* Large Deep-Tread Rear Drive Wheels */}
          {[-0.58, 0.58].map((x, i) => (
            <group key={`rear-wheel-${i}`} position={[x, 0.65, -0.45]}>
              {/* Outer Rubber Tire */}
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.65, 0.65, 0.35, 16]} />
                <meshStandardMaterial color="#18181b" roughness={0.95} />
              </mesh>
              {/* White Steel Rim */}
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.38, 0.38, 0.36, 16]} />
                <meshStandardMaterial color="#ffffff" roughness={0.4} metalness={0.4} />
              </mesh>
              {/* Yellow Hub Nut */}
              <mesh rotation={[0, 0, Math.PI / 2]} position={[x > 0 ? 0.19 : -0.19, 0, 0]}>
                <cylinderGeometry args={[0.12, 0.12, 0.04, 8]} />
                <meshStandardMaterial color="#eab308" metalness={0.6} />
              </mesh>
            </group>
          ))}

          {/* Small Steerable Front Wheels */}
          {[-0.48, 0.48].map((x, i) => (
            <group key={`front-wheel-${i}`} position={[x, 0.35, 0.95]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.35, 0.35, 0.22, 14]} />
                <meshStandardMaterial color="#18181b" roughness={0.95} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.2, 0.2, 0.23, 12]} />
                <meshStandardMaterial color="#ffffff" roughness={0.4} />
              </mesh>
            </group>
          ))}

          {/* Rear 3-Point Hitch Cultivator / Disc Plow Implement */}
          <group position={[0, 0.35, -1.25]}>
            <mesh castShadow>
              <boxGeometry args={[1.4, 0.1, 0.5]} />
              <meshStandardMaterial color="#1e3a8a" roughness={0.5} metalness={0.6} />
            </mesh>
            {[-0.5, -0.2, 0.1, 0.4].map((discX, i) => (
              <mesh key={`disc-${i}`} position={[discX, -0.15, 0]} rotation={[0, 0.3, 0]} castShadow>
                <cylinderGeometry args={[0.18, 0.18, 0.03, 12]} />
                <meshStandardMaterial color="#64748b" roughness={0.3} metalness={0.8} />
              </mesh>
            ))}
          </group>
        </group>
      )}
    </group>
  );
};

