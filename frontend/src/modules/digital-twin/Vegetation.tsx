/**
 * AgriMind AI — Living Vegetation & Native Flora Engine
 * Directly ported from twin/AgriMind_Digital_Twin_V3.html
 * Renders biologically realistic 26-segment Catmull-Rom curved Coconut Palm trees
 * with 13 fronds, tube spines, paired leaflets, coconuts cluster, and tree wind shader (wt),
 * plus 1,100 instanced multi-blade grass tufts with GPU wind sway (wf).
 */

import React, { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  WindUniforms,
  applyTreeWindShader,
  applyCropWindShader,
  seededRandom,
  resetSeed,
} from './shaders/ProceduralTextures';

interface VegetationProps {
  showVegetation?: boolean;
}

// Geometry helper: Arching tapered leaf ribbon with parabolic curve
function createLeafGeometry(L: number, W: number, b: number, S: number = 5): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const p: number[] = [];
  const ix: number[] = [];

  for (let i = 0; i <= S; i++) {
    const t = i / S;
    const y = L * t * (1 - 0.45 * b * t);
    const x = b * L * t * t * 0.6;
    const w = W * Math.sin(Math.PI * Math.pow(t, 0.55)) * (1 - 0.1 * t) + 0.002;
    p.push(x, y, -w, x, y, w);

    if (i < S) {
      const a = i * 2;
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

// Geometry helper: Merges multiple transformed geometries with per-vertex color variation
function mergeParts(parts: [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][]): THREE.BufferGeometry {
  const P: number[] = [];
  const N: number[] = [];
  const C: number[] = [];

  parts.forEach(([geom, mat, col]) => {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    g.applyMatrix4(mat);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;

    for (let i = 0; i < p.length; i++) {
      P.push(p[i]);
      N.push(n[i]);
    }

    const count = p.length / 3;
    for (let i = 0; i < count; i++) {
      const k = 0.88 + seededRandom() * 0.24;
      C.push(col.r * k, col.g * k, col.b * k);
    }
  });

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return merged;
}

// Procedural Coconut Palm Tree Generator (coco)
function buildCoconutPalmGeometry(): THREE.BufferGeometry {
  const B: [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][] = [];
  const c = (hex: string) => new THREE.Color(hex);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const E = (x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number = 1) =>
    new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      V(s, s, s)
    );

  // 26-slice tapered Catmull-Rom trunk with ring flaring
  const cv = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.2, 3, 0.1), V(0.55, 6.5, 0.25), V(0.8, 10, 0.35)]);
  const N = 26;
  const P: number[] = [];
  const I: number[] = [];

  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = cv.getPoint(t);
    const r = (0.42 - 0.2 * t) * (i % 3 === 0 ? 1.1 : 1) * (1 + Math.max(0, 0.6 - t * 6) * 0.6);
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * 6.2831853;
      P.push(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r);
    }
    if (i < N) {
      for (let j = 0; j < 8; j++) {
        const a = i * 8 + j;
        const b = i * 8 + ((j + 1) % 8);
        I.push(a, a + 8, b, b, a + 8, b + 8);
      }
    }
  }

  const tk = new THREE.BufferGeometry();
  tk.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  tk.setIndex(I);
  tk.computeVertexNormals();
  B.push([tk, E(0, 0, 0, 0, 0, 0), c('#8a7656')]);

  // Crown attachment node
  const cr = cv.getPoint(1);
  B.push([new THREE.SphereGeometry(0.28, 8, 6), E(cr.x, cr.y - 0.1, cr.z, 0, 0, 0), c('#6a7a3a')]);

  // 13 arching fronds with tube spines and 18 paired leaflets
  for (let i = 0; i < 13; i++) {
    const yaw = i * 2.4;
    const L = 3.6 + (i % 3) * 0.4;
    const fm = E(cr.x, cr.y + 0.05, cr.z, 0, yaw, 0.65 - (i % 4) * 0.38);
    const ar = (t: number) => V(L * t, L * (0.5 * t - 0.8 * t * t), 0);
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) pts.push(ar(k / 8));

    const rg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.03, 4);
    rg.applyMatrix4(fm);
    B.push([rg, E(0, 0, 0, 0, 0, 0), c('#8a9a4a')]);

    for (let k = 2; k <= 19; k++) {
      const t = k / 20;
      const p = ar(t);
      const ln = 1.15 * Math.sin(Math.PI * (0.08 + 0.9 * t)) + 0.2;
      [1, -1].forEach((s) => {
        B.push([
          createLeafGeometry(ln, 0.045, 0.5),
          fm.clone().multiply(E(p.x, p.y, p.z, s * 2.15, 0, 0)),
          c(k % 2 ? '#3a7a2a' : '#2f6a24'),
        ]);
      });
    }
  }

  // Cluster of 7 coconuts around crown
  for (let i = 0; i < 7; i++) {
    B.push([
      new THREE.SphereGeometry(0.16, 7, 6),
      E(cr.x + Math.cos(i * 0.9) * 0.28, cr.y - 0.35, cr.z + Math.sin(i * 0.9) * 0.28, 0, 0, 0),
      c(i % 2 ? '#6a7a2a' : '#8a6a2a'),
    ]);
  }

  return mergeParts(B);
}

// Procedural 7-Blade Grass Clump Generator
function buildGrassClumpGeometry(): THREE.BufferGeometry {
  const gp: [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][] = [];
  const c = (hex: string) => new THREE.Color(hex);
  const M4 = (x: number, y: number, z: number, ry: number = 0, s: number = 1) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
      new THREE.Vector3(s, s, s)
    );

  for (let i = 0; i < 7; i++) {
    const len = 0.3 + seededRandom() * 0.25;
    gp.push([
      createLeafGeometry(len, 0.02, 0.9),
      M4(0, 0, 0, i * 0.9),
      c(i % 2 ? '#5a8a2a' : '#7a9a3a'),
    ]);
  }

  return mergeParts(gp);
}

export const Vegetation: React.FC<VegetationProps> = ({ showVegetation = true }) => {
  const palmMeshRef = useRef<THREE.InstancedMesh>(null);
  const grassMeshRef = useRef<THREE.InstancedMesh>(null);

  // Reserved Farm Areas: Keeps trees & grass off roads, fields, and buildings
  const reservedZones = useMemo(() => {
    const LANES = [-40, -20, 0, 20, 40];
    const RC: [number, number, number, number][] = [
      [-57, -47, -13, -7], // Farmhouse
      [45, 49, -16, -12], // Pumphouse
      [43, 51, -27, -22], // Water tank
      [43, 51, 11, 17], // Equipment shed
      [40, 48, 4, 9], // Equipment parking bay
      [-70, 55, -2.5, 2.5], // Main E-W road
    ];
    LANES.forEach((x) => RC.push([x - 1.25, x + 1.25, -22, 22]));
    for (let i = 0; i < 8; i++) {
      const cx = -30 + 20 * (i % 4);
      const cz = i < 4 ? -14 : 14;
      RC.push([cx - 8, cx + 8, cz - 7, cz + 7]);
    }
    return RC;
  }, []);

  const isFree = useMemo(() => {
    return (x: number, z: number, margin: number): boolean => {
      return !reservedZones.some(
        (r) => x > r[0] - margin && x < r[1] + margin && z > r[2] - margin && z < r[3] + margin
      );
    };
  }, [reservedZones]);

  // Generate deterministic positions for 18 perimeter coconut palms
  const palmPositions = useMemo(() => {
    resetSeed(42);
    const pos: [number, number, number, number][] = []; // [x, z, rotY, scale]
    const lp = (a: number, b: number, t: number) => a + (b - a) * t;

    for (let k = 0; k < 400 && pos.length < 18; k++) {
      const x = lp(-62, 54, seededRandom());
      const z = lp(-29, 29, seededRandom());
      if (isFree(x, z, 3.2) && Math.abs(x + 62) > 2) {
        pos.push([x, z, seededRandom() * 6.28, 1 + seededRandom() * 0.35]);
      }
    }
    return pos;
  }, [isFree]);

  // Generate deterministic positions for 1,100 instanced grass tufts
  const grassPositions = useMemo(() => {
    resetSeed(99);
    const pos: [number, number, number, number][] = []; // [x, z, rotY, scale]
    const lp = (a: number, b: number, t: number) => a + (b - a) * t;

    for (let k = 0; k < 2500 && pos.length < 1100; k++) {
      const x = lp(-70, 62, seededRandom());
      const z = lp(-36, 36, seededRandom());
      if (isFree(x, z, 1.3)) {
        pos.push([x, z, seededRandom() * 6.28, 0.8 + seededRandom() * 0.8]);
      }
    }
    return pos;
  }, [isFree]);

  // Geometries and materials
  const { palmGeometry, palmMaterial, grassGeometry, grassMaterial } = useMemo(() => {
    resetSeed(101);
    const pGeo = buildCoconutPalmGeometry();
    const gGeo = buildGrassClumpGeometry();

    const pMat = applyTreeWindShader(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        side: THREE.DoubleSide,
      })
    );

    const gMat = applyCropWindShader(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        side: THREE.DoubleSide,
      }),
      0.5
    );

    return {
      palmGeometry: pGeo,
      palmMaterial: pMat,
      grassGeometry: gGeo,
      grassMaterial: gMat,
    };
  }, []);

  // Set instance matrices on mount
  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (palmMeshRef.current) {
      palmPositions.forEach(([x, z, rotY, scale], i) => {
        dummy.position.set(x, 0, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        palmMeshRef.current?.setMatrixAt(i, dummy.matrix);
      });
      palmMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (grassMeshRef.current) {
      grassPositions.forEach(([x, z, rotY, scale], i) => {
        dummy.position.set(x, 0, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();
        grassMeshRef.current?.setMatrixAt(i, dummy.matrix);
      });
      grassMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [palmPositions, grassPositions]);

  // Dynamic wind frame animation
  useFrame((state) => {
    WindUniforms.uT.value = state.clock.getElapsedTime();
  });

  if (!showVegetation) return null;

  return (
    <group>
      {/* 18 Perimeter Coconut Palms with Tree Wind Shader */}
      <instancedMesh
        ref={palmMeshRef}
        args={[palmGeometry, palmMaterial, palmPositions.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* 1,100 Instanced Grass Clumps with Crop Wind Shader */}
      <instancedMesh
        ref={grassMeshRef}
        args={[grassGeometry, grassMaterial, grassPositions.length]}
        receiveShadow
        frustumCulled={false}
      />
    </group>
  );
};
