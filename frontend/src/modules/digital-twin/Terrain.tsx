/**
 * AgriMind AI — Agricultural Terrain & Landscape
 * Directly ported and modernized from twin/AgriMind_Digital_Twin_V3.html
 * 1800m vast agricultural ground plane with distant rolling hills,
 * procedural canvas grass texture, textured dirt road grid, 3-wire perimeter fence,
 * and specular rain puddles with dynamic opacity.
 */

import React, { useMemo } from 'react';
import * as THREE from 'three';
import { GlobalTextures, seededRandom } from './shaders/ProceduralTextures';

interface TerrainProps {
  showRoads?: boolean;
  showIrrigation?: boolean;
  showFence?: boolean;
  isWet?: boolean;
}

// Smoothstep mathematical helper
function smoothstep(min: number, max: number, value: number): number {
  const x = Math.min(max, Math.max(min, value));
  const t = (x - min) / (max - min);
  return t * t * (3 - 2 * t);
}

// Heightfield elevation formula ported from reference HTML's hf()
function calculateTerrainHeight(x: number, z: number): number {
  const d = Math.max(Math.abs(x) - 85, Math.abs(z) - 55, 0);
  return (
    smoothstep(0, 260, d) * (Math.sin(x * 0.011 + 1.0) * Math.cos(z * 0.009) * 0.5 + 0.5) * 55.0 +
    smoothstep(0, 80, d) * (Math.sin(x * 0.05) * Math.cos(z * 0.06) * 2.5 + 2.5)
  );
}

export const Terrain: React.FC<TerrainProps> = ({
  showRoads = true,
  showIrrigation: _showIrrigation = true,
  showFence = true,
  isWet = false,
}) => {
  // 1800m x 1800m Terrain with natural rolling perimeter hills
  const terrainGeometry = useMemo(() => {
    const size = 1800;
    const segments = 100;
    const geom = new THREE.PlaneGeometry(size, size, segments, segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const colors: number[] = [];

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = calculateTerrainHeight(x, z);
      pos.setY(i, y);

      // Vertex color grading matching reference HTML:
      // lush green in farm basin, smoothly transitioning to golden-buff hill crests
      const k = Math.min(1.0, Math.max(0.0, y / 40.0));
      const r = 1.0 - 0.25 * k;
      const g = 1.0 - 0.3 * k;
      const b = 1.0 - 0.45 * k;
      colors.push(r, g, b);
    }

    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    return geom;
  }, []);

  // Shared Procedural Materials
  const materials = useMemo(() => {
    const grassTex = GlobalTextures.grass;
    const dirtTex = GlobalTextures.dirtRoad;

    return {
      terrainGrass: new THREE.MeshStandardMaterial({
        map: grassTex,
        vertexColors: true,
        roughness: 1.0,
      }),
      dirtRoad: new THREE.MeshStandardMaterial({
        map: dirtTex,
        roughness: 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      puddle: new THREE.MeshStandardMaterial({
        color: '#4a5a66',
        roughness: 0.05,
        metalness: 0.3,
        transparent: true,
        opacity: isWet ? 0.7 : 0.0,
      }),
      fenceWood: new THREE.MeshStandardMaterial({
        color: '#4a3020',
        roughness: 0.85,
      }),
      fenceWire: new THREE.LineBasicMaterial({
        color: '#777777',
      }),
    };
  }, [isWet]);

  // Road Lanes Configuration ported from reference HTML
  const roadLanes = useMemo(() => {
    return [-40, -20, 0, 20, 40];
  }, []);

  // Road Geometry generator with proportional UV repetition
  const createRoadPlane = (w: number, d: number, rep: number = 6) => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) {
      u.setXY(i, (u.getX(i) * w) / rep, (u.getY(i) * d) / rep);
    }
    return g;
  };

  const mainRoadGeom = useMemo(() => createRoadPlane(108, 5, 6), []);
  const crossLaneGeom = useMemo(() => createRoadPlane(2.5, 43, 6), []);

  // 9 Specular Rain Puddles along dirt roads
  const puddles = useMemo(() => {
    const arr: { x: number; z: number; radius: number }[] = [];
    const lanes = [-40, -20, 0, 20, 40];
    for (let i = 0; i < 9; i++) {
      const radius = 0.8 + (i % 3) * 0.3;
      const x = i < 5 ? lanes[i % 5] + ((i % 2) - 0.5) : -50 + i * 15;
      const z = i < 5 ? (i % 2 === 0 ? -12 : 12) : ((i % 2) - 0.5) * 1.5;
      arr.push({ x, z, radius });
    }
    return arr;
  }, []);

  // Perimeter Fence Posts & 3-Strand Wires
  const fence = useMemo(() => {
    const postPositions: [number, number][] = [];

    // East & West lines
    for (let x = -62; x <= 54; x += 3) {
      postPositions.push([x, -30]);
      postPositions.push([x, 30]);
    }
    // North & South lines (with entrance opening around z = 0)
    for (let z = -27; z <= 27; z += 3) {
      if (Math.abs(z) > 3.5) postPositions.push([-62, z]);
      postPositions.push([54, z]);
    }

    // 3 Horizontal wire lines at y = 0.45, 0.85, 1.25
    const wireCoords: number[] = [];
    [0.45, 0.85, 1.25].forEach((y) => {
      wireCoords.push(
        -62, y, -30, 54, y, -30,
        54, y, -30, 54, y, 30,
        54, y, 30, -62, y, 30,
        -62, y, 30, -62, y, 3.5,
        -62, y, -3.5, -62, y, -30
      );
    });

    const wireGeom = new THREE.BufferGeometry();
    wireGeom.setAttribute('position', new THREE.Float32BufferAttribute(wireCoords, 3));

    return { postPositions, wireGeom };
  }, []);

  return (
    <group>
      {/* 1. Rolling 1800m Terrain with Procedural Grass Texture & Vertex Colors */}
      <mesh
        geometry={terrainGeometry}
        material={materials.terrainGrass}
        receiveShadow
      />

      {/* 2. Structured Loam Dirt Roads & Tractor Cross-Lanes */}
      {showRoads && (
        <group>
          {/* Main East-West Artery Road (108m x 5m) */}
          <mesh
            geometry={mainRoadGeom}
            material={materials.dirtRoad}
            position={[-8, 0.03, 0]}
            receiveShadow
          />

          {/* 5 North-South Access Lanes (2.5m x 43m) */}
          {roadLanes.map((x) => (
            <mesh
              key={`lane-${x}`}
              geometry={crossLaneGeom}
              material={materials.dirtRoad}
              position={[x, 0.032, 0]}
              receiveShadow
            />
          ))}

          {/* Dynamic Rain Puddles with Sky Reflection */}
          {puddles.map((pud, i) => (
            <mesh
              key={`puddle-${i}`}
              position={[pud.x, 0.045, pud.z]}
              rotation={[-Math.PI / 2, 0, seededRandom() * 6.28]}
            >
              <circleGeometry args={[pud.radius, 16]} />
              <primitive object={materials.puddle} attach="material" />
            </mesh>
          ))}
        </group>
      )}

      {/* 3. Perimeter Boundary Fence with Posts, 3-Strand Wires, and Wooden Gate */}
      {showFence && (
        <group>
          {/* Fence Posts */}
          {fence.postPositions.map(([x, z], i) => (
            <mesh
              key={`fence-post-${i}`}
              position={[x, 0.65, z]}
              castShadow
              material={materials.fenceWood}
            >
              <boxGeometry args={[0.12, 1.3, 0.12]} />
            </mesh>
          ))}

          {/* 3-Strand Galvanized Wire Lines */}
          <lineSegments
            geometry={fence.wireGeom}
            material={materials.fenceWire}
          />

          {/* Gate Posts at West Farm Entrance */}
          <mesh
            position={[-62, 0.8, -3.5]}
            material={materials.fenceWood}
            castShadow
          >
            <boxGeometry args={[0.2, 1.6, 0.2]} />
          </mesh>
          <mesh
            position={[-62, 0.8, 3.5]}
            material={materials.fenceWood}
            castShadow
          >
            <boxGeometry args={[0.2, 1.6, 0.2]} />
          </mesh>
        </group>
      )}
    </group>
  );
};
