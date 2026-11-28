import React from 'react';
import { Html } from '@react-three/drei';
import { ActiveEquipmentItem } from '../../types';

interface FarmInfrastructureProps {
  showStructures?: boolean;
  showMachinery?: boolean;
  activeEquipment?: ActiveEquipmentItem[];
  isNight?: boolean;
}

export const FarmInfrastructure: React.FC<FarmInfrastructureProps> = ({
  showStructures = true,
  showMachinery = true,
  activeEquipment = [],
  isNight = false,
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

          {/* Rooftop Solar PV Panels */}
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

          {/* Shuttered Windows (Glowing Warm Yellow at Night) */}
          <mesh position={[-1.2, 1.2, 1.62]} castShadow>
            <boxGeometry args={[0.6, 0.65, 0.04]} />
            <meshStandardMaterial
              color={isNight ? '#fef08a' : '#451a03'}
              emissive={isNight ? '#f59e0b' : '#000000'}
              emissiveIntensity={isNight ? 0.9 : 0}
              roughness={0.7}
            />
          </mesh>
          <mesh position={[1.2, 1.2, 1.62]} castShadow>
            <boxGeometry args={[0.6, 0.65, 0.04]} />
            <meshStandardMaterial
              color={isNight ? '#fef08a' : '#451a03'}
              emissive={isNight ? '#f59e0b' : '#000000'}
              emissiveIntensity={isNight ? 0.9 : 0}
              roughness={0.7}
            />
          </mesh>

          {/* Night Interior Light & Porch Lantern */}
          {isNight && (
            <>
              <pointLight
                position={[0, 1.4, 0.5]}
                color="#f59e0b"
                intensity={3.2}
                distance={9}
                decay={2}
                castShadow
              />
              <pointLight
                position={[0, 1.6, 2.2]}
                color="#fbbf24"
                intensity={1.8}
                distance={6}
                decay={2}
              />
            </>
          )}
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

      {/* 3. Designated Equipment Staging Bay / Implement Shed */}
      {showMachinery && (
        <group position={[-10.5, 0, 3.8]}>
          {/* Gravel Staging Ground Pad */}
          <mesh position={[1.5, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[7.0, 4.2]} />
            <meshStandardMaterial color="#78716c" roughness={0.95} />
          </mesh>
          {/* Boundary Bollards / Marking Posts */}
          {[-1.8, 1.5, 4.8].map((x, idx) => (
            <mesh key={`bollard-${idx}`} position={[x, 0.25, 2.0]} castShadow>
              <cylinderGeometry args={[0.06, 0.06, 0.5, 8]} />
              <meshStandardMaterial color="#eab308" roughness={0.5} />
            </mesh>
          ))}

          {/* Rented Equipment / Farm Machinery Display */}
          {activeEquipment.length > 0 ? (
            activeEquipment.slice(0, 3).map((item, idx) => {
              const posX = idx * 2.6 - 1.2;
              return (
                <group key={item.booking_id} position={[posX, 0, 0]}>
                  {/* Render Machinery Model by Category */}
                  {item.category.toLowerCase().includes('harvester') ? (
                    <CombineHarvesterModel isNight={isNight} />
                  ) : item.category.toLowerCase().includes('sprayer') ? (
                    <BoomSprayerModel isNight={isNight} />
                  ) : item.category.toLowerCase().includes('drill') || item.category.toLowerCase().includes('planter') ? (
                    <SeedDrillModel isNight={isNight} />
                  ) : item.category.toLowerCase().includes('rotavator') || item.category.toLowerCase().includes('tiller') ? (
                    <RotavatorModel isNight={isNight} />
                  ) : (
                    <TractorModel isNight={isNight} />
                  )}

                  {/* 3D Active Rental Pill Callout */}
                  <Html position={[0, 2.3, 0]} center distanceFactor={16} zIndexRange={[100, 0]}>
                    <div className="pointer-events-none select-none whitespace-nowrap px-2 py-1 rounded-lg bg-slate-900/90 backdrop-blur-xs border border-emerald-500/60 text-white shadow-lg flex flex-col text-left">
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span className="text-[10px] font-bold text-white">{item.name}</span>
                        <span className="text-[9px] px-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          RENTED
                        </span>
                      </div>
                      <span className="text-[8px] text-slate-300">
                        {item.category} · Valid until {item.end_date.split('T')[0]}
                      </span>
                    </div>
                  </Html>
                </group>
              );
            })
          ) : (
            // Default Baseline Farm Tractor when no active rental is parked
            <group position={[0, 0, 0]}>
              <TractorModel isNight={isNight} />
              <Html position={[0, 2.3, 0]} center distanceFactor={16} zIndexRange={[100, 0]}>
                <div className="pointer-events-none select-none whitespace-nowrap px-2 py-1 rounded-lg bg-slate-900/80 backdrop-blur-xs border border-white/20 text-white shadow-md flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <span className="text-[10px] font-bold text-slate-200">Mahindra 575 DI</span>
                  <span className="text-[8px] text-slate-400">Farm Tractor</span>
                </div>
              </Html>
            </group>
          )}
        </group>
      )}
    </group>
  );
};

// -------------------------------------------------------------
// Realistic Procedural Machinery Models
// -------------------------------------------------------------
const TractorModel: React.FC<{ isNight: boolean }> = ({ isNight }) => (
  <group rotation={[0, 0.4, 0]}>
    {/* Engine Hood */}
    <mesh position={[0, 0.82, 0.4]} castShadow>
      <boxGeometry args={[0.85, 0.65, 1.4]} />
      <meshStandardMaterial color="#dc2626" roughness={0.4} metalness={0.3} />
    </mesh>
    {/* Front Grille */}
    <mesh position={[0, 0.8, 1.12]} castShadow>
      <boxGeometry args={[0.75, 0.55, 0.08]} />
      <meshStandardMaterial color="#1e293b" roughness={0.7} />
    </mesh>
    {/* Headlights (Glowing at night) */}
    {[-0.26, 0.26].map((x, i) => (
      <mesh key={`headlight-${i}`} position={[x, 0.95, 1.15]}>
        <cylinderGeometry args={[0.07, 0.07, 0.05, 12]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fef08a"
          emissiveIntensity={isNight ? 1.0 : 0.4}
        />
      </mesh>
    ))}
    {/* Vertical Exhaust Stack */}
    <mesh position={[0.32, 1.45, 0.8]} castShadow>
      <cylinderGeometry args={[0.03, 0.03, 0.8, 8]} />
      <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.8} />
    </mesh>
    {/* Driver Station & Seat */}
    <mesh position={[0, 0.95, -0.35]} castShadow>
      <boxGeometry args={[0.5, 0.5, 0.4]} />
      <meshStandardMaterial color="#18181b" roughness={0.8} />
    </mesh>
    {/* ROPS Roll Bar */}
    <mesh position={[0, 1.85, -0.5]} castShadow>
      <boxGeometry args={[0.9, 0.08, 0.08]} />
      <meshStandardMaterial color="#ffffff" roughness={0.4} />
    </mesh>
    {/* Rear Wheels */}
    {[-0.58, 0.58].map((x, i) => (
      <group key={`rear-wheel-${i}`} position={[x, 0.65, -0.45]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.65, 0.65, 0.35, 16]} />
          <meshStandardMaterial color="#18181b" roughness={0.95} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.38, 0.38, 0.36, 16]} />
          <meshStandardMaterial color="#ffffff" roughness={0.4} metalness={0.4} />
        </mesh>
      </group>
    ))}
    {/* Front Wheels */}
    {[-0.48, 0.48].map((x, i) => (
      <group key={`front-wheel-${i}`} position={[x, 0.35, 0.95]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.35, 0.35, 0.22, 14]} />
          <meshStandardMaterial color="#18181b" roughness={0.95} />
        </mesh>
      </group>
    ))}
  </group>
);

const CombineHarvesterModel: React.FC<{ isNight: boolean }> = ({ isNight }) => (
  <group rotation={[0, 0.3, 0]}>
    {/* Main Body (Green John Deere / Claas style) */}
    <mesh position={[0, 1.4, 0]} castShadow>
      <boxGeometry args={[1.5, 1.6, 2.6]} />
      <meshStandardMaterial color="#15803d" roughness={0.4} metalness={0.2} />
    </mesh>
    {/* Front Cab with Glass */}
    <mesh position={[0, 1.9, 0.9]} castShadow>
      <boxGeometry args={[1.2, 0.8, 0.8]} />
      <meshStandardMaterial
        color="#38bdf8"
        transparent
        opacity={0.65}
        emissive={isNight ? '#0284c7' : '#000000'}
        emissiveIntensity={isNight ? 0.5 : 0}
      />
    </mesh>
    {/* Rotating Cutting Header */}
    <group position={[0, 0.45, 1.9]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.35, 0.35, 2.4, 12]} />
        <meshStandardMaterial color="#eab308" roughness={0.5} metalness={0.6} />
      </mesh>
    </group>
    {/* Large Front Drive Wheels */}
    {[-0.88, 0.88].map((x, i) => (
      <mesh key={`harv-wheel-${i}`} position={[x, 0.75, 0.4]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.75, 0.75, 0.45, 16]} />
        <meshStandardMaterial color="#18181b" roughness={0.95} />
      </mesh>
    ))}
  </group>
);

const BoomSprayerModel: React.FC<{ isNight: boolean }> = () => (
  <group rotation={[0, 0.3, 0]}>
    {/* Tractor chassis base */}
    <mesh position={[0, 0.75, 0]} castShadow>
      <boxGeometry args={[0.9, 0.6, 1.6]} />
      <meshStandardMaterial color="#ea580c" roughness={0.5} />
    </mesh>
    {/* Large Chemical Poly Tank */}
    <mesh position={[0, 1.25, -0.2]} castShadow>
      <cylinderGeometry args={[0.55, 0.55, 1.0, 16]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.3} />
    </mesh>
    {/* Horizontal Folded Spray Booms */}
    {[-1.2, 1.2].map((x, i) => (
      <mesh key={`boom-${i}`} position={[x, 1.1, -0.6]} rotation={[0, 0, 0.2 * (x > 0 ? 1 : -1)]} castShadow>
        <boxGeometry args={[1.5, 0.08, 0.08]} />
        <meshStandardMaterial color="#eab308" metalness={0.6} />
      </mesh>
    ))}
    {/* Wheels */}
    {[-0.55, 0.55].map((x, i) => (
      <mesh key={`spray-wheel-${i}`} position={[x, 0.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.5, 0.5, 0.25, 14]} />
        <meshStandardMaterial color="#18181b" roughness={0.9} />
      </mesh>
    ))}
  </group>
);

const SeedDrillModel: React.FC<{ isNight: boolean }> = () => (
  <group rotation={[0, 0.35, 0]}>
    {/* Frame */}
    <mesh position={[0, 0.7, 0]} castShadow>
      <boxGeometry args={[0.9, 0.5, 1.4]} />
      <meshStandardMaterial color="#0284c7" roughness={0.5} />
    </mesh>
    {/* Triangular Seed Hopper Bins */}
    <mesh position={[0, 1.15, -0.2]} castShadow>
      <boxGeometry args={[1.8, 0.5, 0.6]} />
      <meshStandardMaterial color="#facc15" roughness={0.4} />
    </mesh>
    {/* Seed Tube Openers */}
    {[-0.7, -0.35, 0, 0.35, 0.7].map((x, i) => (
      <mesh key={`tube-${i}`} position={[x, 0.3, -0.3]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.4, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.7} />
      </mesh>
    ))}
  </group>
);

const RotavatorModel: React.FC<{ isNight: boolean }> = () => (
  <group rotation={[0, 0.3, 0]}>
    {/* Heavy Duty Orange Shroud */}
    <mesh position={[0, 0.75, -0.2]} castShadow>
      <boxGeometry args={[1.9, 0.45, 0.7]} />
      <meshStandardMaterial color="#ea580c" roughness={0.5} metalness={0.3} />
    </mesh>
    {/* Central Rotor Shaft */}
    <mesh position={[0, 0.35, -0.2]} rotation={[0, 0, Math.PI / 2]} castShadow>
      <cylinderGeometry args={[0.08, 0.08, 1.8, 12]} />
      <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.7} />
    </mesh>
    {/* Helical Tilling Blades (8 flanges) */}
    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const ang = i * 0.785;
      return (
        <mesh
          key={`blade-${i}`}
          position={[0, 0.35 + Math.sin(ang) * 0.28, -0.2 + Math.cos(ang) * 0.28]}
          rotation={[-ang, 0, 0]}
          castShadow
        >
          <boxGeometry args={[1.7, 0.04, 0.1]} />
          <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.8} />
        </mesh>
      );
    })}
    {/* Depth Skid Shoes */}
    {[-0.95, 0.95].map((x, i) => (
      <mesh key={`skid-${i}`} position={[x, 0.2, -0.2]} castShadow>
        <boxGeometry args={[0.08, 0.3, 0.6]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} />
      </mesh>
    ))}
  </group>
);
