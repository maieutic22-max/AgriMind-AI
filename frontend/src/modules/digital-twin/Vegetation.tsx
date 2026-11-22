import React, { useMemo } from 'react';

interface VegetationProps {
  showVegetation?: boolean;
}

// Tree model 1: Broadleaf Indian Shade Tree (Neem / Mango / Banyan archetype)
const BroadleafTree: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => {
  return (
    <group position={position} scale={scale}>
      {/* Organic Trunk */}
      <mesh position={[0, 1.4, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.35, 2.8, 8]} />
        <meshStandardMaterial color="#451a03" roughness={0.9} />
      </mesh>
      {/* Main Lower Branch Fork */}
      <mesh position={[0.3, 2.4, 0.2]} rotation={[0.4, 0.3, 0.3]} castShadow>
        <cylinderGeometry args={[0.12, 0.18, 1.2, 6]} />
        <meshStandardMaterial color="#451a03" roughness={0.9} />
      </mesh>

      {/* Lush Layered Foliage Canopy Spheres */}
      <mesh position={[0, 3.2, 0]} castShadow>
        <sphereGeometry args={[1.5, 8, 8]} />
        <meshStandardMaterial color="#15803d" roughness={0.8} />
      </mesh>
      <mesh position={[0.7, 3.6, 0.4]} castShadow>
        <sphereGeometry args={[1.1, 7, 7]} />
        <meshStandardMaterial color="#166534" roughness={0.8} />
      </mesh>
      <mesh position={[-0.6, 3.4, -0.4]} castShadow>
        <sphereGeometry args={[1.2, 7, 7]} />
        <meshStandardMaterial color="#14532d" roughness={0.8} />
      </mesh>
      <mesh position={[0, 4.3, 0]} castShadow>
        <sphereGeometry args={[0.9, 6, 6]} />
        <meshStandardMaterial color="#22c55e" roughness={0.8} />
      </mesh>
    </group>
  );
};

// Tree model 2: Coconut / Palmyra Palm Tree
const PalmTree: React.FC<{ position: [number, number, number]; scale?: number; rotationY?: number }> = ({
  position,
  scale = 1,
  rotationY = 0,
}) => {
  return (
    <group position={position} scale={scale} rotation={[0, rotationY, 0]}>
      {/* Tall Slender Segmented Trunk */}
      <mesh position={[0.2, 2.8, 0]} rotation={[0, 0, -0.06]} castShadow>
        <cylinderGeometry args={[0.12, 0.22, 5.6, 7]} />
        <meshStandardMaterial color="#78350f" roughness={0.85} />
      </mesh>

      {/* Palm Fronds Crown */}
      <group position={[0.4, 5.5, 0]}>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => (
          <group key={`frond-${i}`} rotation={[0, (deg * Math.PI) / 180, 0]}>
            <mesh position={[1.2, -0.2, 0]} rotation={[0, 0, -0.45]} castShadow>
              <coneGeometry args={[0.4, 2.2, 4]} />
              <meshStandardMaterial color="#15803d" roughness={0.7} />
            </mesh>
          </group>
        ))}
        {/* Coconut Cluster */}
        <mesh position={[0, -0.15, 0]}>
          <sphereGeometry args={[0.25, 6, 6]} />
          <meshStandardMaterial color="#854d0e" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
};

export const Vegetation: React.FC<VegetationProps> = ({ showVegetation = true }) => {
  // Strategically placed trees along fence perimeter and road edges (outside plot boundaries)
  const treeLocations = useMemo(() => {
    return {
      broadleaf: [
        // Perimeter West & North edges
        { pos: [-18, 0, -18] as [number, number, number], scale: 1.1 },
        { pos: [-16, 0, 14] as [number, number, number], scale: 1.0 },
        { pos: [-17, 0, 3] as [number, number, number], scale: 0.9 },
        { pos: [18, 0, -16] as [number, number, number], scale: 1.15 },
        { pos: [17, 0, 12] as [number, number, number], scale: 0.95 },
        { pos: [6, 0, -18] as [number, number, number], scale: 1.05 },
        // Shade trees near Farmhouse compound
        { pos: [-15.5, 0, 8.5] as [number, number, number], scale: 1.2 },
        { pos: [-8.5, 0, 10.5] as [number, number, number], scale: 0.85 },
      ],
      palms: [
        // Palm row along main irrigation canal & boundary
        { pos: [-18, 0, -2.5] as [number, number, number], scale: 1.1, rot: 0.2 },
        { pos: [-14, 0, -2.5] as [number, number, number], scale: 1.0, rot: 1.1 },
        { pos: [14, 0, -2.5] as [number, number, number], scale: 1.15, rot: 2.3 },
        { pos: [18, 0, -2.5] as [number, number, number], scale: 1.05, rot: 0.7 },
        { pos: [18, 0, 4] as [number, number, number], scale: 1.2, rot: 1.8 },
      ],
      shrubs: [
        [-13, 0, 1.6],
        [-11, 0, 1.8],
        [-1, 0, 1.6],
        [3, 0, 1.6],
        [7, 0, 1.6],
        [11, 0, 1.6],
        [-3.2, 0, -8],
        [-3.2, 0, 8],
      ] as [number, number, number][],
    };
  }, []);

  if (!showVegetation) return null;

  return (
    <group>
      {/* Broadleaf Shade Trees */}
      {treeLocations.broadleaf.map((t, idx) => (
        <BroadleafTree key={`broadleaf-${idx}`} position={t.pos} scale={t.scale} />
      ))}

      {/* Palm Trees */}
      {treeLocations.palms.map((p, idx) => (
        <PalmTree key={`palm-${idx}`} position={p.pos} scale={p.scale} rotationY={p.rot} />
      ))}

      {/* Roadside Shrubs & Hedgerow Clumps */}
      {treeLocations.shrubs.map((pos, idx) => (
        <mesh key={`shrub-${idx}`} position={[pos[0], 0.25, pos[2]]} castShadow>
          <sphereGeometry args={[0.4 + (idx % 3) * 0.12, 6, 6]} />
          <meshStandardMaterial color={idx % 2 === 0 ? '#15803d' : '#166534'} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
};

