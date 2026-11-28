import React, { useState, useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Plot, CropType, GrowthStage, CropGrowthPrediction, FieldIrrigationRecommendation } from '../../types';
import { CropGrowthEngine } from './crops/CropGrowthEngine';
import { GlobalTextures } from './shaders/ProceduralTextures';

interface CropFieldProps {
  plot: Plot;
  index: number;
  isSelected: boolean;
  onSelect: (plot: Plot) => void;
  showCrops?: boolean;
  showLabels?: boolean;
  showIrrigationPipes?: boolean;
  timelineStageOverride?: GrowthStage | null;
  cropPrediction?: CropGrowthPrediction | null;
  irrigationRecommendation?: FieldIrrigationRecommendation | null;
  isWetSoil?: boolean;
  showUndergroundPods?: boolean;
}

// Soil color palettes based on actual soil classification
const SOIL_PALETTE: Record<string, { base: string; furrow: string; roughness: number }> = {
  'Medium Black Clay Loam': { base: '#2d251e', furrow: '#1f1914', roughness: 0.95 },
  'Deep Black Cotton Soil': { base: '#1a1816', furrow: '#11100f', roughness: 0.98 },
  'Red Sandy Loam': { base: '#6b2d1c', furrow: '#4d1c10', roughness: 0.9 },
  'Alluvial Silt Loam': { base: '#634f3b', furrow: '#483827', roughness: 0.92 },
  'Laterite Clay': { base: '#7c3a27', furrow: '#542417', roughness: 0.94 },
};

const DEFAULT_CROPS: CropType[] = [
  'Maize',
  'Rice',
  'Wheat',
  'Cotton',
  'Sugarcane',
  'Groundnut',
  'Soybean',
  'Tomato',
];

export const CropField: React.FC<CropFieldProps> = ({
  plot,
  index,
  isSelected,
  onSelect,
  showCrops = true,
  showLabels = true,
  showIrrigationPipes = true,
  timelineStageOverride = null,
  cropPrediction = null,
  irrigationRecommendation = null,
  isWetSoil = false,
  showUndergroundPods = false,
}) => {
  const [isHovered, setHovered] = useState(false);
  const bodyInstancedRef = useRef<THREE.InstancedMesh>(null);
  const fruitInstancedRef = useRef<THREE.InstancedMesh>(null);
  const sprinklerPointsRef = useRef<THREE.Points>(null);

  // Derive crop variety
  const cropType: string = (plot.crop_type as string) || DEFAULT_CROPS[index % DEFAULT_CROPS.length];

  // Derive biological stage index (0 to 7)
  const stageIndex = useMemo(() => {
    return CropGrowthEngine.getBiologicalStageIndex(plot, cropPrediction, timelineStageOverride);
  }, [plot, cropPrediction, timelineStageOverride]);

  // Retrieve cached biological geometry
  const cropModel = useMemo(() => {
    return CropGrowthEngine.getCachedCropGeometry(cropType, stageIndex, showUndergroundPods);
  }, [cropType, stageIndex, showUndergroundPods]);

  // Soil appearance
  const rawSoil = SOIL_PALETTE[plot.soil_type || ''] || SOIL_PALETTE['Medium Black Clay Loam'];
  const soilInfo = useMemo(() => {
    if (isWetSoil) {
      return {
        base: '#1a1410',
        furrow: '#0f0c0a',
        roughness: 0.55,
        metalness: 0.15,
      };
    }
    return {
      base: rawSoil.base,
      furrow: rawSoil.furrow,
      roughness: rawSoil.roughness,
      metalness: 0.05,
    };
  }, [isWetSoil, rawSoil]);

  // Calculate field dimensions, rotation, and centroid
  const { width, depth, center, rotationRad } = useMemo(() => {
    const rawCoords = plot.polygon_coords;
    const rotDeg = Number(plot.rotation_deg || 0);
    const rotRad = (rotDeg * Math.PI) / 180;

    if (Array.isArray(rawCoords) && rawCoords.length >= 3 && Array.isArray(rawCoords[0])) {
      const pts = rawCoords as number[][];
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let cx = 0;
      let cz = 0;

      pts.forEach((p) => {
        minX = Math.min(minX, p[0]);
        maxX = Math.max(maxX, p[0]);
        minZ = Math.min(minZ, p[1]);
        maxZ = Math.max(maxZ, p[1]);
        cx += p[0];
        cz += p[1];
      });

      const w = Math.max(4.0, maxX - minX);
      const d = Math.max(3.5, maxZ - minZ);
      return {
        width: w,
        depth: d,
        center: [cx / pts.length, cz / pts.length] as [number, number],
        rotationRad: rotRad,
      };
    }

    if (typeof rawCoords === 'object' && rawCoords !== null) {
      const obj = rawCoords as Record<string, unknown>;
      if (Array.isArray(obj.center) && typeof obj.width === 'number' && typeof obj.depth === 'number') {
        return {
          width: Math.max(4.0, Number(obj.width)),
          depth: Math.max(3.5, Number(obj.depth)),
          center: [Number(obj.center[0]), Number(obj.center[1])] as [number, number],
          rotationRad: rotRad,
        };
      }
    }

    // Default layout placement
    const w = Math.max(4.5, Math.sqrt((plot.area_acres || 1) * 12));
    const d = Math.max(4.0, ((plot.area_acres || 1) * 12) / w);
    const col = index % 3;
    const row = Math.floor(index / 3);
    const offsetX = col * 8.5 - 8.5;
    const offsetZ = row * 8.0 - 4.0;

    return {
      width: w,
      depth: d,
      center: [offsetX, offsetZ] as [number, number],
      rotationRad: rotRad,
    };
  }, [plot, index]);

  // Deterministic plant positions
  const plantTransforms = useMemo(() => {
    return CropGrowthEngine.generateDeterministicPlantLayout(
      width,
      depth,
      cropModel.rowSpacing,
      cropModel.plantSpacing,
      plot.id
    );
  }, [width, depth, cropModel, plot.id]);

  // GPU Wind Materials
  const { bodyMaterial, fruitMaterial } = useMemo(() => {
    const bMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    const fMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });

    CropGrowthEngine.applyWindShader(bMat, 0.05);
    CropGrowthEngine.applyWindShader(fMat, 0.06);

    return { bodyMaterial: bMat, fruitMaterial: fMat };
  }, []);

  // Update InstancedMesh matrices
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const count = plantTransforms.length;

    if (bodyInstancedRef.current) {
      for (let i = 0; i < count; i++) {
        const pt = plantTransforms[i];
        dummy.position.copy(pt.position);
        dummy.rotation.copy(pt.rotation);
        dummy.scale.copy(pt.scale);
        dummy.updateMatrix();
        bodyInstancedRef.current.setMatrixAt(i, dummy.matrix);
      }
      bodyInstancedRef.current.instanceMatrix.needsUpdate = true;
    }

    if (fruitInstancedRef.current) {
      for (let i = 0; i < count; i++) {
        const pt = plantTransforms[i];
        dummy.position.copy(pt.position);
        dummy.rotation.copy(pt.rotation);
        dummy.scale.copy(pt.scale);
        dummy.updateMatrix();
        fruitInstancedRef.current.setMatrixAt(i, dummy.matrix);
      }
      fruitInstancedRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [plantTransforms, cropModel]);

  // Dynamic frame loop for wind animation & rotating sprinkler particles
  useFrame((state) => {
    const elapsed = state.clock.getElapsedTime();

    // Update wind uniform on materials
    const u = (bodyMaterial as unknown as { uniforms?: Record<string, { value: number }> }).uniforms;
    if (u?.uWindTime) u.uWindTime.value = elapsed;

    // Sprinkler droplet rotation animation
    if (sprinklerPointsRef.current && sprinklerPointsRef.current.visible) {
      const posAttr = sprinklerPointsRef.current.geometry.attributes.position;
      const arr = posAttr.array as Float32Array;
      const numDroplets = 80;
      for (let j = 0; j < numDroplets; j++) {
        const u = (elapsed * 0.9 + j / numDroplets) % 1;
        const ang = elapsed * 2.0 + j * 0.15;
        const rad = 3.5 * u;
        const idx = j * 3;
        arr[idx] = Math.cos(ang) * rad;
        arr[idx + 1] = 0.8 + 2.5 * u - 4.5 * u * u; // Parabolic spray arc
        arr[idx + 2] = Math.sin(ang) * rad;
      }
      posAttr.needsUpdate = true;
    }
  });

  // Irrigation system selection
  const isDrip = /drip/i.test(plot.irrigation_type || 'Drip Irrigation');
  const isSprinkler = /sprinkler/i.test(plot.irrigation_type || '');
  const needsIrrigation =
    irrigationRecommendation &&
    (irrigationRecommendation.urgency === 'CRITICAL' ||
      irrigationRecommendation.urgency === 'MODERATE');

  // Cultivated soil procedural texture
  const soilTexture = useMemo(() => {
    const t = GlobalTextures.farmSoil;
    t.repeat.set(Math.max(1, width / 2.5), Math.max(1, depth / 2.5));
    return t;
  }, [width, depth]);

  // Drip lines geometry
  const dripLinesGeometry = useMemo(() => {
    const points: number[] = [];
    const numRows = Math.max(2, Math.floor(depth / cropModel.rowSpacing));
    const halfW = width / 2;
    const halfD = depth / 2;

    for (let r = 0; r < numRows; r++) {
      const z = -halfD + (r + 0.5) * (depth / numRows);
      points.push(-halfW, 0.08, z, halfW, 0.08, z);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return geom;
  }, [width, depth, cropModel.rowSpacing]);

  return (
    <group
      position={[center[0], 0, center[1]]}
      rotation={[0, rotationRad, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(plot);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* 1. Cultivated Soil Bed (Base Plane with Furrows) */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          map={soilTexture}
          color={soilInfo.base}
          roughness={soilInfo.roughness}
          metalness={soilInfo.metalness}
        />
      </mesh>

      {/* 2. Raised Soil Bund Perimeter */}
      <group position={[0, 0.1, 0]}>
        {/* North Bund */}
        <mesh position={[0, 0, -depth / 2]} castShadow receiveShadow>
          <boxGeometry args={[width + 0.3, 0.2, 0.35]} />
          <meshStandardMaterial color={soilInfo.furrow} roughness={0.98} />
        </mesh>
        {/* South Bund */}
        <mesh position={[0, 0, depth / 2]} castShadow receiveShadow>
          <boxGeometry args={[width + 0.3, 0.2, 0.35]} />
          <meshStandardMaterial color={soilInfo.furrow} roughness={0.98} />
        </mesh>
        {/* West Bund */}
        <mesh position={[-width / 2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.35, 0.2, depth + 0.3]} />
          <meshStandardMaterial color={soilInfo.furrow} roughness={0.98} />
        </mesh>
        {/* East Bund */}
        <mesh position={[width / 2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.35, 0.2, depth + 0.3]} />
          <meshStandardMaterial color={soilInfo.furrow} roughness={0.98} />
        </mesh>
      </group>

      {/* 3. Selection & Hover Highlight Boundary Wire */}
      {(isSelected || isHovered) && (
        <lineSegments position={[0, 0.15, 0]}>
          <edgesGeometry args={[new THREE.BoxGeometry(width + 0.4, 0.25, depth + 0.4)]} />
          <lineBasicMaterial
            color={isSelected ? '#10b981' : '#38bdf8'}
            linewidth={2}
          />
        </lineSegments>
      )}

      {/* 4. Biological Crop Foliage & Stems (InstancedMesh) */}
      {showCrops && stageIndex > 0 && (
        <>
          <instancedMesh
            ref={bodyInstancedRef}
            args={[cropModel.bodyGeometry, bodyMaterial, plantTransforms.length]}
            castShadow
            receiveShadow
          />

          {/* Fruit / Inflorescence / Ear / Boll / Cob InstancedMesh (Visible at stages 4, 5, 6) */}
          {stageIndex >= 4 && stageIndex < 7 && (
            <instancedMesh
              ref={fruitInstancedRef}
              args={[cropModel.fruitGeometry, fruitMaterial, plantTransforms.length]}
              castShadow
            />
          )}
        </>
      )}

      {/* 5. Irrigation Infrastructure Visualizers */}
      {showIrrigationPipes && (
        <>
          {/* Lateral Drip Irrigation Lines */}
          {isDrip && (
            <lineSegments geometry={dripLinesGeometry}>
              <lineBasicMaterial color={isWetSoil ? '#38bdf8' : '#1e293b'} linewidth={1.5} />
            </lineSegments>
          )}

          {/* Rotating Sprinkler Risers & Water Spray */}
          {isSprinkler && (
            <group position={[0, 0, 0]}>
              <mesh position={[0, 0.75, 0]} castShadow>
                <cylinderGeometry args={[0.03, 0.03, 1.5, 8]} />
                <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.3} />
              </mesh>
              {/* Droplet Particle Arcs */}
              <points ref={sprinklerPointsRef} visible={Boolean(isWetSoil || needsIrrigation)}>
                <bufferGeometry>
                  <bufferAttribute
                    attach="attributes-position"
                    args={[new Float32Array(80 * 3), 3]}
                  />
                </bufferGeometry>
                <pointsMaterial
                  color="#7dd3fc"
                  size={0.08}
                  transparent
                  opacity={0.85}
                  depthWrite={false}
                />
              </points>
            </group>
          )}
        </>
      )}

      {/* 6. Floating 3D Field Label & Irrigation Badges */}
      {showLabels && (
        <Html
          position={[0, cropModel.height + 0.6, 0]}
          center
          distanceFactor={18}
          className="pointer-events-none select-none transition-all"
        >
          <div
            className={`px-2.5 py-1 rounded-lg backdrop-blur-md text-[11px] font-bold shadow-lg border flex items-center gap-1.5 whitespace-nowrap ${
              isSelected
                ? 'bg-emerald-950/90 text-emerald-200 border-emerald-500/50 ring-2 ring-emerald-500/30'
                : 'bg-slate-900/85 text-slate-200 border-white/10'
            }`}
          >
            <span>{plot.name}</span>
            <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/10 text-emerald-300 font-normal">
              {cropType}
            </span>
            {needsIrrigation && (
              <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                Irrigate
              </span>
            )}
          </div>
        </Html>
      )}
    </group>
  );
};
