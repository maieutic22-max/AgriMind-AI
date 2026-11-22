import React, { useState, useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { Plot, CropType, GrowthStage, CropGrowthPrediction } from '../../types';

interface CropFieldProps {
  plot: Plot;
  index: number;
  isSelected: boolean;
  onSelect: (plot: Plot) => void;
  showCrops?: boolean;
  showLabels?: boolean;
  timelineStageOverride?: GrowthStage | null;
  cropPrediction?: CropGrowthPrediction | null;
  isWetSoil?: boolean;
}

// Soil color palettes based on actual soil classification
const SOIL_PALETTE: Record<string, { base: string; furrow: string; roughness: number }> = {
  'Medium Black Clay Loam': { base: '#2d251e', furrow: '#1f1914', roughness: 0.95 },
  'Deep Black Cotton Soil': { base: '#1a1816', furrow: '#11100f', roughness: 0.98 },
  'Red Sandy Loam': { base: '#6b2d1c', furrow: '#4d1c10', roughness: 0.9 },
  'Alluvial Silt Loam': { base: '#634f3b', furrow: '#483827', roughness: 0.92 },
  'Laterite Clay': { base: '#7c3a27', furrow: '#542417', roughness: 0.94 },
};

// Default crop assignment if plot doesn't have an explicit crop
const DEFAULT_CROPS: CropType[] = [
  'Maize',
  'Soybean',
  'Rice',
  'Wheat',
  'Sugarcane',
  'Cotton',
  'Groundnut',
  'Vegetables',
];

export const CropField: React.FC<CropFieldProps> = ({
  plot,
  index,
  isSelected,
  onSelect,
  showCrops = true,
  showLabels = true,
  timelineStageOverride = null,
  cropPrediction = null,
  isWetSoil = false,
}) => {
  const [isHovered, setHovered] = useState(false);
  const instancedMeshRef = useRef<THREE.InstancedMesh>(null);

  // Derive agricultural attributes
  const cropType: CropType = (plot.crop_type as CropType) || DEFAULT_CROPS[index % DEFAULT_CROPS.length];
  const effectiveGrowthStage: GrowthStage =
    timelineStageOverride ||
    (cropPrediction?.visual_3d_stage as GrowthStage) ||
    (plot.growth_stage as GrowthStage) ||
    'Vegetative';

  const rawSoil = SOIL_PALETTE[plot.soil_type || ''] || SOIL_PALETTE['Medium Black Clay Loam'];
  // If raining / wet soil, darken soil base color and give it a glossy damp sheen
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

  // Calculate field dimensions and centroid
  const { width, depth, center } = useMemo(() => {
    const rawCoords = plot.polygon_coords;

    // Check if custom 2D polygon vertices exist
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

      const w = Math.max(4, maxX - minX);
      const d = Math.max(3.5, maxZ - minZ);
      return {
        width: w,
        depth: d,
        center: [cx / pts.length, cz / pts.length] as [number, number],
      };
    }

    // Default arranged layout for farms
    const w = Math.max(4.5, Math.sqrt(plot.area_acres * 12));
    const d = Math.max(4.0, (plot.area_acres * 12) / w);
    const col = index % 3;
    const row = Math.floor(index / 3);
    const offsetX = col * 8.5 - 8.5;
    const offsetZ = row * 8.0 - 4.0;

    return {
      width: w,
      depth: d,
      center: [offsetX, offsetZ] as [number, number],
    };
  }, [plot, index]);

  // Create crop plant geometry and material specific to crop variety and developmental stage
  const { cropGeometry, cropMaterial, rowSpacing, plantSpacing } = useMemo(() => {
    let geom: THREE.BufferGeometry;
    let color = '#22c55e';
    let rSpacing = 0.9;
    let pSpacing = 0.7;

    switch (cropType) {
      case 'Maize':
        // Maize: slender stalk with stage-dependent reproductive features
        if (effectiveGrowthStage === 'Flowering') {
          // Tall stalk with pale yellow tassel
          geom = new THREE.ConeGeometry(0.08, 1.45, 6);
          color = '#eab308';
        } else if (effectiveGrowthStage === 'Maturity') {
          // Heavy golden stalk with golden ears
          geom = new THREE.CylinderGeometry(0.05, 0.07, 1.4, 6);
          color = '#ca8a04';
        } else if (effectiveGrowthStage === 'Seedling') {
          // Tender green shoot
          geom = new THREE.ConeGeometry(0.04, 0.45, 4);
          color = '#4ade80';
        } else {
          // Vigorous green vegetative stalk
          geom = new THREE.CylinderGeometry(0.04, 0.06, 1.35, 6);
          color = '#15803d';
        }
        rSpacing = 1.1;
        pSpacing = 0.8;
        break;

      case 'Soybean':
        // Bushy legume crop with trifoliate clusters
        if (effectiveGrowthStage === 'Flowering') {
          geom = new THREE.DodecahedronGeometry(0.32, 1);
          color = '#22c55e';
        } else if (effectiveGrowthStage === 'Maturity') {
          // Senescent golden brown pods
          geom = new THREE.DodecahedronGeometry(0.3, 1);
          color = '#a16207';
        } else if (effectiveGrowthStage === 'Seedling') {
          geom = new THREE.SphereGeometry(0.12, 5, 5);
          color = '#86efac';
        } else {
          geom = new THREE.DodecahedronGeometry(0.3, 1);
          color = '#16a34a';
        }
        rSpacing = 0.85;
        pSpacing = 0.65;
        break;

      case 'Rice':
        // Paddy rice: fine tillers transitioning to golden arching panicles
        if (effectiveGrowthStage === 'Flowering') {
          geom = new THREE.ConeGeometry(0.19, 0.95, 5);
          color = '#a3e635';
        } else if (effectiveGrowthStage === 'Maturity') {
          geom = new THREE.ConeGeometry(0.22, 1.0, 5);
          color = '#eab308';
        } else if (effectiveGrowthStage === 'Seedling') {
          geom = new THREE.ConeGeometry(0.08, 0.35, 4);
          color = '#84cc16';
        } else {
          geom = new THREE.ConeGeometry(0.16, 0.9, 5);
          color = '#16a34a';
        }
        rSpacing = 0.65;
        pSpacing = 0.55;
        break;

      case 'Wheat':
        // Wheat: slender tillers with golden awned heads
        if (effectiveGrowthStage === 'Flowering') {
          geom = new THREE.CylinderGeometry(0.025, 0.035, 1.15, 5);
          color = '#bef264';
        } else if (effectiveGrowthStage === 'Maturity' || effectiveGrowthStage === 'Harvested') {
          geom = new THREE.CylinderGeometry(0.03, 0.04, 1.1, 5);
          color = '#d97706'; // Golden amber ripe wheat
        } else if (effectiveGrowthStage === 'Seedling') {
          geom = new THREE.CylinderGeometry(0.015, 0.02, 0.4, 4);
          color = '#4ade80';
        } else {
          geom = new THREE.CylinderGeometry(0.025, 0.03, 1.05, 5);
          color = '#22c55e';
        }
        rSpacing = 0.55;
        pSpacing = 0.45;
        break;

      case 'Sugarcane':
        // Tall dense thick stalks
        geom = new THREE.CylinderGeometry(0.07, 0.08, 2.2, 6);
        color = effectiveGrowthStage === 'Maturity' ? '#3f6212' : '#14532d';
        rSpacing = 1.2;
        pSpacing = 0.75;
        break;

      case 'Cotton':
        // Bushy canopy: bursting white fluffy cotton bolls in maturity
        if (effectiveGrowthStage === 'Maturity') {
          geom = new THREE.DodecahedronGeometry(0.38, 1);
          color = '#f8fafc'; // Distinct white opened cotton bolls
        } else if (effectiveGrowthStage === 'Flowering') {
          geom = new THREE.DodecahedronGeometry(0.34, 1);
          color = '#fef08a'; // Creamy blossoms
        } else if (effectiveGrowthStage === 'Seedling') {
          geom = new THREE.SphereGeometry(0.12, 5, 5);
          color = '#86efac';
        } else {
          geom = new THREE.DodecahedronGeometry(0.35, 1);
          color = '#166534';
        }
        rSpacing = 1.0;
        pSpacing = 0.85;
        break;

      case 'Groundnut':
        // Low spreading ground cover
        geom = new THREE.ConeGeometry(0.28, 0.35, 6);
        color = effectiveGrowthStage === 'Maturity' ? '#ca8a04' : '#15803d';
        rSpacing = 0.75;
        pSpacing = 0.6;
        break;

      case 'Vegetables':
      default:
        geom = new THREE.SphereGeometry(0.25, 6, 6);
        color = effectiveGrowthStage === 'Maturity' ? '#16a34a' : '#4ade80';
        rSpacing = 0.85;
        pSpacing = 0.65;
        break;
    }

    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.75,
      metalness: 0.05,
    });

    return { cropGeometry: geom, cropMaterial: mat, rowSpacing: rSpacing, plantSpacing: pSpacing };
  }, [cropType, effectiveGrowthStage]);

  // Compute stage-dependent scale
  const stageScale = useMemo(() => {
    switch (effectiveGrowthStage) {
      case 'Preparation':
        return 0; // Plowed furrows only, no crops
      case 'Seedling':
        return 0.3;
      case 'Vegetative':
        return 0.7;
      case 'Flowering':
        return 0.9;
      case 'Maturity':
        return 1.0;
      case 'Harvested':
        return 0.2; // Dry stubble
    }
  }, [effectiveGrowthStage]);

  // Populate InstancedMesh transform matrices for crops across the field
  const { instanceCount, matrices } = useMemo(() => {
    if (!showCrops || stageScale === 0) {
      return { instanceCount: 0, matrices: [] };
    }

    const matList: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    const halfW = width / 2 - 0.4;
    const halfD = depth / 2 - 0.4;

    for (let x = -halfW; x <= halfW; x += rowSpacing) {
      for (let z = -halfD; z <= halfD; z += plantSpacing) {
        // Subtle natural jitter to avoid robotic alignment
        const jitterX = (Math.random() - 0.5) * 0.12;
        const jitterZ = (Math.random() - 0.5) * 0.12;
        const plantHeightScale = stageScale * (0.85 + Math.random() * 0.3);

        const basePlantHeight =
          cropType === 'Sugarcane' ? 2.2 : cropType === 'Maize' ? 1.4 : cropType === 'Wheat' ? 1.1 : 0.8;

        dummy.position.set(x + jitterX, basePlantHeight * plantHeightScale * 0.5 + 0.08, z + jitterZ);
        dummy.scale.set(plantHeightScale, plantHeightScale, plantHeightScale);
        dummy.rotation.y = (Math.random() - 0.5) * 0.8;
        dummy.updateMatrix();

        matList.push(dummy.matrix.clone());
      }
    }

    return { instanceCount: matList.length, matrices: matList };
  }, [showCrops, stageScale, width, depth, rowSpacing, plantSpacing, cropType]);

  // Apply matrices to the InstancedMesh
  useEffect(() => {
    if (!instancedMeshRef.current || matrices.length === 0) return;
    matrices.forEach((mat, i) => {
      instancedMeshRef.current?.setMatrixAt(i, mat);
    });
    instancedMeshRef.current.instanceMatrix.needsUpdate = true;
  }, [matrices]);

  // Agricultural soil furrows
  const furrowLines = useMemo(() => {
    const lines: number[] = [];
    const halfW = width / 2;
    for (let x = -halfW + 0.3; x < halfW; x += rowSpacing) {
      lines.push(x);
    }
    return lines;
  }, [width, rowSpacing]);

  return (
    <group position={[center[0], 0, center[1]]}>
      {/* 1. Base Agricultural Soil Bed (Damp/Wet reflective if raining) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.04, 0]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect(plot);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
        }}
      >
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color={soilInfo.base}
          roughness={soilInfo.roughness}
          metalness={soilInfo.metalness}
          emissive={isSelected ? '#15803d' : isHovered ? '#047857' : '#000000'}
          emissiveIntensity={isSelected ? 0.35 : isHovered ? 0.2 : 0}
        />
      </mesh>

      {/* 2. Linear Plowed Furrow Ridges */}
      {furrowLines.map((xPos, idx) => (
        <mesh
          key={`furrow-${idx}`}
          position={[xPos, 0.05, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[0.08, depth - 0.2]} />
          <meshStandardMaterial color={soilInfo.furrow} roughness={soilInfo.roughness} />
        </mesh>
      ))}

      {/* 3. Raised Earthen Boundary Bund ("Medh") encircling plot */}
      <group position={[0, 0.06, 0]}>
        {/* North Bund */}
        <mesh position={[0, 0, -depth / 2]} receiveShadow>
          <boxGeometry args={[width + 0.3, 0.12, 0.28]} />
          <meshStandardMaterial color={isWetSoil ? '#382a20' : '#544332'} roughness={0.92} />
        </mesh>
        {/* South Bund */}
        <mesh position={[0, 0, depth / 2]} receiveShadow>
          <boxGeometry args={[width + 0.3, 0.12, 0.28]} />
          <meshStandardMaterial color={isWetSoil ? '#382a20' : '#544332'} roughness={0.92} />
        </mesh>
        {/* West Bund */}
        <mesh position={[-width / 2, 0, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.12, depth + 0.3]} />
          <meshStandardMaterial color={isWetSoil ? '#382a20' : '#544332'} roughness={0.92} />
        </mesh>
        {/* East Bund */}
        <mesh position={[width / 2, 0, 0]} receiveShadow>
          <boxGeometry args={[0.28, 0.12, depth + 0.3]} />
          <meshStandardMaterial color={isWetSoil ? '#382a20' : '#544332'} roughness={0.92} />
        </mesh>
      </group>

      {/* 4. Instanced Crop Rows (High Performance WebGL) */}
      {showCrops && instanceCount > 0 && (
        <instancedMesh
          ref={instancedMeshRef}
          args={[cropGeometry, cropMaterial, instanceCount]}
          castShadow
          receiveShadow
        />
      )}

      {/* 5. Selected Plot Highlight Ring */}
      {isSelected && (
        <group position={[0, 0.15, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[Math.min(width, depth) * 0.45, Math.min(width, depth) * 0.45 + 0.12, 32]} />
            <meshBasicMaterial color="#22c55e" transparent opacity={0.8} />
          </mesh>
        </group>
      )}

      {/* 6. Clean Interactive 3D Label / Tooltip */}
      {showLabels && (
        <Html
          position={[0, 1.2, 0]}
          center
          distanceFactor={18}
          zIndexRange={[100, 0]}
        >
          <div
            onClick={(e) => {
              e.stopPropagation();
              onSelect(plot);
            }}
            className={`cursor-pointer transition-all duration-200 select-none whitespace-nowrap px-2.5 py-1.5 rounded-xl border shadow-md flex items-center gap-1.5 ${
              isSelected
                ? 'bg-emerald-950/90 text-white border-emerald-400 ring-2 ring-emerald-500/50 scale-110'
                : isHovered
                ? 'bg-white/95 text-slate-900 border-emerald-500 scale-105'
                : 'bg-white/85 backdrop-blur-xs text-slate-800 border-slate-300/80 hover:bg-white'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                effectiveGrowthStage === 'Preparation'
                  ? 'bg-amber-600'
                  : effectiveGrowthStage === 'Harvested'
                  ? 'bg-stone-400'
                  : 'bg-emerald-500'
              }`}
            />
            <div className="flex flex-col text-left">
              <span className="text-[11px] font-bold leading-tight">{plot.name}</span>
              <span className="text-[9px] text-slate-500 leading-tight">
                {cropType} · {effectiveGrowthStage} {cropPrediction ? `(${cropPrediction.growth_progress_pct}%)` : `· ${plot.area_acres} ac`}
              </span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};
