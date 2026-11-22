import React, { useMemo } from 'react';
import * as THREE from 'three';

interface TerrainProps {
  showRoads?: boolean;
  showIrrigation?: boolean;
  showFence?: boolean;
}

export const Terrain: React.FC<TerrainProps> = ({
  showRoads = true,
  showIrrigation = true,
  showFence = true,
}) => {
  // Generate gently rolling procedural agricultural terrain
  const terrainGeometry = useMemo(() => {
    const size = 90;
    const segments = 45;
    const geom = new THREE.PlaneGeometry(size, size, segments, segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);

      // Subtle undulating elevation for natural terrain (keeps center relatively flat for plots)
      const distFromCenter = Math.sqrt(x * x + z * z);
      const centerDampener = Math.min(1, Math.max(0, (distFromCenter - 14) / 25));

      // Gentle natural rolling hills at perimeter
      const elevation =
        (Math.sin(x * 0.07) * Math.cos(z * 0.07) * 0.8 +
          Math.sin(x * 0.15 + 1.2) * 0.4 +
          Math.cos(z * 0.12) * 0.3) *
        centerDampener;

      pos.setY(i, elevation - 0.08);
    }

    geom.computeVertexNormals();
    return geom;
  }, []);

  // Perimeter boundary fence posts positions
  const fencePosts = useMemo(() => {
    const posts: [number, number, number][] = [];
    const radius = 22;
    const spacing = 4;
    for (let x = -radius; x <= radius; x += spacing) {
      posts.push([x, 0.4, -radius]);
      posts.push([x, 0.4, radius]);
    }
    for (let z = -radius + spacing; z < radius; z += spacing) {
      posts.push([-radius, 0.4, z]);
      posts.push([radius, 0.4, z]);
    }
    return posts;
  }, []);

  return (
    <group>
      {/* Main Agricultural Ground Surface with subtle natural contours */}
      <mesh geometry={terrainGeometry} receiveShadow>
        <meshStandardMaterial
          color="#526344"
          roughness={0.92}
          metalness={0.04}
          flatShading={false}
        />
      </mesh>

      {/* Surrounding Farmland Buffer (Distant golden-green fields) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 0]} receiveShadow>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color="#3b4831" roughness={0.95} />
      </mesh>

      {/* Farm Roads & Access Tracks */}
      {showRoads && (
        <group position={[0, 0.02, 0]}>
          {/* Main East-West Farm Road */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
            <planeGeometry args={[46, 2.8]} />
            <meshStandardMaterial color="#c2a27a" roughness={0.95} />
          </mesh>

          {/* North-South Field Service Track */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2, 0.015, 0]} receiveShadow>
            <planeGeometry args={[2.4, 44]} />
            <meshStandardMaterial color="#b89569" roughness={0.95} />
          </mesh>

          {/* Tractor Turnaround Area near Farmhouse */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-12, 0.012, 7]} receiveShadow>
            <circleGeometry args={[5.5, 32]} />
            <meshStandardMaterial color="#ba976c" roughness={0.96} />
          </mesh>
        </group>
      )}

      {/* Open Irrigation Canal System ("Paat") */}
      {showIrrigation && (
        <group position={[0, 0.03, 0]}>
          {/* Concrete / Earthen Canal Bed */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, -2.1]} receiveShadow>
            <planeGeometry args={[44, 0.9]} />
            <meshStandardMaterial color="#78716c" roughness={0.9} />
          </mesh>

          {/* Translucent Sunlight-Reflecting Water Surface */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, -2.1]}>
            <planeGeometry args={[43.8, 0.72]} />
            <meshStandardMaterial
              color="#38bdf8"
              roughness={0.12}
              metalness={0.2}
              transparent
              opacity={0.88}
            />
          </mesh>

          {/* Sluice Gate Outlets feeding into fields */}
          {[-12, -4, 4, 12].map((xPos) => (
            <group key={`sluice-${xPos}`} position={[xPos, 0.15, -2.1]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.3, 0.35, 1.1]} />
                <meshStandardMaterial color="#a8a29e" roughness={0.8} />
              </mesh>
              {/* Feeder Channel to plot */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, -1.2]}>
                <planeGeometry args={[0.35, 1.4]} />
                <meshStandardMaterial color="#38bdf8" roughness={0.15} transparent opacity={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Property Boundary Fence & Posts */}
      {showFence && (
        <group>
          {fencePosts.map((pos, idx) => (
            <mesh key={`post-${idx}`} position={pos} castShadow receiveShadow>
              <cylinderGeometry args={[0.07, 0.08, 0.85, 8]} />
              <meshStandardMaterial color="#713f12" roughness={0.85} />
            </mesh>
          ))}

          {/* Perimeter Guide Bund */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <ringGeometry args={[21.8, 22.3, 48]} />
            <meshStandardMaterial color="#647455" roughness={0.9} />
          </mesh>
        </group>
      )}
    </group>
  );
};

