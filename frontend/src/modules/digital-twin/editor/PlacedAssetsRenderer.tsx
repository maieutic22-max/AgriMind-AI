import React, { useMemo } from 'react';
import * as THREE from 'three';
import { PlacedAsset } from '../../../types';
import { GlobalTextures } from '../shaders/ProceduralTextures';

interface PlacedAssetsRendererProps {
  assets: PlacedAsset[];
  selectedAssetId?: string | null;
  onSelectAsset?: (asset: PlacedAsset) => void;
  isEditorMode?: boolean;
  isValidPlacement?: boolean; // green vs red preview
  activeHour?: number;
  isNight?: boolean;
  isEnhancedNight?: boolean;
  brightnessMultiplier?: number;
}

export const PlacedAssetsRenderer: React.FC<PlacedAssetsRendererProps> = ({
  assets,
  selectedAssetId,
  onSelectAsset,
  isEditorMode = false,
  isValidPlacement = true,
  activeHour = 12,
  isNight: propIsNight,
  isEnhancedNight = false,
  brightnessMultiplier = 1.0,
}) => {
  const isNight = propIsNight !== undefined ? propIsNight : (activeHour < 5.5 || activeHour > 19.5);

  // Shared Materials
  const materials = useMemo(() => {
    return {
      wall: new THREE.MeshStandardMaterial({ color: '#d9c7a0', roughness: 0.9 }),
      roof: new THREE.MeshStandardMaterial({
        map: GlobalTextures.roofTile,
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
      metal: new THREE.MeshStandardMaterial({ color: '#7a8288', metalness: 0.6, roughness: 0.4 }),
      wood: new THREE.MeshStandardMaterial({ color: '#543d2b', roughness: 0.85 }),
      concrete: new THREE.MeshStandardMaterial({ color: '#888880', roughness: 0.95 }),
      tankBody: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.2 }),
      windowLit: new THREE.MeshStandardMaterial({
        color: isNight ? '#ffb703' : '#334155',
        emissive: isNight ? '#fb8500' : '#000000',
        emissiveIntensity: isNight ? (isEnhancedNight ? 2.2 : 1.6) * brightnessMultiplier : 0,
        roughness: 0.3,
      }),
      lampWarm: new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: isNight ? 2.5 * brightnessMultiplier : 0.2,
      }),
      lampFlood: new THREE.MeshStandardMaterial({
        color: '#ffedd5',
        emissive: '#fed7aa',
        emissiveIntensity: isNight ? 3.0 * brightnessMultiplier : 0.2,
      }),
      foliageGreen: new THREE.MeshStandardMaterial({ color: '#2d6a4f', roughness: 0.8 }),
      palmFrond: new THREE.MeshStandardMaterial({ color: '#40916c', roughness: 0.75, side: THREE.DoubleSide }),
      trunkBrown: new THREE.MeshStandardMaterial({ color: '#6f4e37', roughness: 0.9 }),
      pipeBlue: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4, metalness: 0.3 }),
      roadDirt: new THREE.MeshStandardMaterial({
        map: GlobalTextures.dirtRoad,
        roughness: 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
      pathGravel: new THREE.MeshStandardMaterial({ color: '#a89f91', roughness: 0.95 }),
      highlightValid: new THREE.MeshBasicMaterial({ color: '#22c55e', wireframe: true }),
      highlightInvalid: new THREE.MeshBasicMaterial({ color: '#ef4444', wireframe: true }),
    };
  }, [isNight, isEnhancedNight, brightnessMultiplier]);

  return (
    <group>
      {/* 1. Placed Infrastructure Assets with Attached Functional Lighting */}
      {assets.map((asset) => {
        const isSelected = selectedAssetId === asset.id;
        const pos: [number, number, number] = [
          asset.position[0] || 0,
          asset.position.length > 2 ? asset.position[1] || 0 : 0,
          asset.position.length > 2 ? asset.position[2] || 0 : asset.position[1] || 0,
        ];

        let rotY = 0;
        if (typeof asset.rotation === 'number') {
          rotY = (asset.rotation * Math.PI) / 180;
        } else if (Array.isArray(asset.rotation) && asset.rotation.length > 1) {
          rotY = asset.rotation[1];
        }

        const scaleVal: [number, number, number] = Array.isArray(asset.scale)
          ? [asset.scale[0] || 1, asset.scale[1] || 1, asset.scale[2] || 1]
          : [Number(asset.scale || 1), Number(asset.scale || 1), Number(asset.scale || 1)];

        const handleClick = (e: { stopPropagation: () => void }) => {
          if (isEditorMode && onSelectAsset) {
            e.stopPropagation();
            onSelectAsset(asset);
          }
        };

        return (
          <group
            key={asset.id}
            position={pos}
            rotation={[0, rotY, 0]}
            scale={scaleVal}
            onClick={handleClick}
          >
            {/* Asset Specific 3D Geometry and Dynamic Light Mounting */}
            {renderAssetMesh(asset.type, materials, isNight, isEnhancedNight, brightnessMultiplier)}

            {/* Selection & Collision Feedback Ring in Editor Mode */}
            {isEditorMode && isSelected && (
              <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[2.5, 2.8, 32]} />
                <primitive
                  object={isValidPlacement ? materials.highlightValid : materials.highlightInvalid}
                  attach="material"
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* 2. Farm Pathway Lamps & Entrance Gate Security Lighting */}
      <FarmPathwayAndSecurityLights
        isNight={isNight}
        isEnhancedNight={isEnhancedNight}
        brightnessMultiplier={brightnessMultiplier}
        mat={materials}
      />
    </group>
  );
};

/**
 * Functional Pathway Lamp Posts along central farm roads and security lights at gates.
 */
const FarmPathwayAndSecurityLights: React.FC<{
  isNight: boolean;
  isEnhancedNight: boolean;
  brightnessMultiplier: number;
  mat: Record<string, THREE.Material>;
}> = ({ isNight, isEnhancedNight, brightnessMultiplier, mat }) => {
  // Road lamp coordinates along main east-west artery
  const roadLampPositions: [number, number][] = [
    [-40, 2.0],
    [-15, 2.0],
    [12, 2.0],
    [38, 2.0],
  ];

  // Perimeter entrance security gate lamp positions
  const gateSecurityPositions: [number, number][] = [
    [-71, 0.5],
    [66, 0.5],
  ];

  const lampIntensity = (isEnhancedNight ? 2.5 : 1.6) * brightnessMultiplier;
  const gateIntensity = (isEnhancedNight ? 3.0 : 2.0) * brightnessMultiplier;

  return (
    <group>
      {/* Central Farm Road Wooden Lantern Posts */}
      {roadLampPositions.map(([x, z], i) => (
        <group key={`road-lamp-${i}`} position={[x, 0, z]}>
          {/* Wooden Lamp Post */}
          <mesh position={[0, 1.1, 0]} castShadow material={mat.wood}>
            <cylinderGeometry args={[0.08, 0.1, 2.2, 8]} />
          </mesh>
          {/* Iron Curved Arm Bracket */}
          <mesh position={[0, 2.2, 0.2]} material={mat.metal}>
            <boxGeometry args={[0.04, 0.04, 0.45]} />
          </mesh>
          {/* Lantern Cap */}
          <mesh position={[0, 2.3, 0.4]} material={mat.metal}>
            <coneGeometry args={[0.22, 0.14, 8]} />
          </mesh>
          {/* Emissive Glass Bulb */}
          <mesh position={[0, 2.18, 0.4]} material={mat.lampWarm}>
            <sphereGeometry args={[0.09, 8, 8]} />
          </mesh>
          {/* Functional Road Light */}
          {isNight && (
            <pointLight
              position={[0, 2.15, 0.4]}
              color="#fde047"
              intensity={lampIntensity}
              distance={18}
              decay={2.0}
            />
          )}
        </group>
      ))}

      {/* Perimeter Gate Security Flood/Pillar Lamps */}
      {gateSecurityPositions.map(([x, z], i) => (
        <group key={`gate-light-${i}`} position={[x, 0, z]}>
          {/* Stone Plinth Pillar */}
          <mesh position={[0, 1.0, 0]} castShadow material={mat.concrete}>
            <boxGeometry args={[0.45, 2.0, 0.45]} />
          </mesh>
          {/* Lantern Top */}
          <mesh position={[0, 2.15, 0]} material={mat.metal}>
            <boxGeometry args={[0.3, 0.25, 0.3]} />
          </mesh>
          {/* Glowing Glass */}
          <mesh position={[0, 2.15, 0]} material={mat.lampFlood}>
            <boxGeometry args={[0.24, 0.2, 0.24]} />
          </mesh>
          {/* Security Gate Light */}
          {isNight && (
            <pointLight
              position={[0, 2.2, 0]}
              color="#fed7aa"
              intensity={gateIntensity}
              distance={24}
              decay={1.8}
            />
          )}
        </group>
      ))}
    </group>
  );
};

function renderAssetMesh(
  type: string,
  mat: Record<string, THREE.Material>,
  isNight: boolean,
  isEnhancedNight: boolean,
  brightnessMultiplier: number
) {
  const t = type.toLowerCase();

  // 1. Farmhouse (Kisan Bhavan) with Porch Lantern and Glowing Windows
  if (t.includes('farmhouse')) {
    const porchIntensity = (isEnhancedNight ? 4.2 : 2.8) * brightnessMultiplier;
    const windowIntensity = (isEnhancedNight ? 2.6 : 1.8) * brightnessMultiplier;

    return (
      <group>
        {/* Main Building Body */}
        <mesh position={[0, 1.5, 0]} castShadow receiveShadow material={mat.wall}>
          <boxGeometry args={[9, 3, 6]} />
        </mesh>
        {/* Pitched Terracotta Roof Left & Right */}
        <mesh position={[0, 3.8, -1.6]} rotation={[0.45, 0, 0]} castShadow material={mat.roof}>
          <boxGeometry args={[10.5, 0.18, 3.8]} />
        </mesh>
        <mesh position={[0, 3.8, 1.6]} rotation={[-0.45, 0, 0]} castShadow material={mat.roof}>
          <boxGeometry args={[10.5, 0.18, 3.8]} />
        </mesh>
        {/* Verandah Porch & Columns */}
        <mesh position={[0, 0.1, 3.8]} receiveShadow material={mat.concrete}>
          <boxGeometry args={[10, 0.2, 1.8]} />
        </mesh>
        <mesh position={[-4, 1.5, 4.4]} castShadow material={mat.wood}>
          <cylinderGeometry args={[0.12, 0.12, 3, 8]} />
        </mesh>
        <mesh position={[4, 1.5, 4.4]} castShadow material={mat.wood}>
          <cylinderGeometry args={[0.12, 0.12, 3, 8]} />
        </mesh>
        <mesh position={[0, 3.0, 3.9]} rotation={[0.15, 0, 0]} castShadow material={mat.roof}>
          <boxGeometry args={[9.8, 0.15, 2.0]} />
        </mesh>
        {/* Front Door */}
        <mesh position={[0, 1.05, 3.02]} material={mat.wood}>
          <boxGeometry args={[1.2, 2.1, 0.08]} />
        </mesh>
        {/* Windows */}
        <mesh position={[-2.8, 1.8, 3.02]} material={mat.windowLit}>
          <boxGeometry args={[1.0, 1.0, 0.08]} />
        </mesh>
        <mesh position={[2.8, 1.8, 3.02]} material={mat.windowLit}>
          <boxGeometry args={[1.0, 1.0, 0.08]} />
        </mesh>

        {/* Verandah Porch Lantern Fixture & Functional Light */}
        <group position={[0, 2.65, 3.8]}>
          <mesh material={mat.metal}>
            <cylinderGeometry args={[0.08, 0.08, 0.18, 8]} />
          </mesh>
          <mesh position={[0, -0.1, 0]} material={mat.lampWarm}>
            <sphereGeometry args={[0.12, 8, 8]} />
          </mesh>
        </group>

        {/* Functional Farmhouse Lights (Move dynamically with the farmhouse) */}
        {isNight && (
          <>
            {/* Porch Light Illuminating Verandah, Courtyard, and Surrounding Pathway */}
            <pointLight
              position={[0, 2.5, 4.0]}
              color="#fbbf24"
              intensity={porchIntensity}
              distance={28}
              decay={1.8}
            />
            {/* Soft Warm Window Light Radiating Outward */}
            <pointLight
              position={[0, 1.8, 1.8]}
              color="#ffb703"
              intensity={windowIntensity}
              distance={18}
              decay={2.0}
            />
          </>
        )}
      </group>
    );
  }

  // 2. Equipment Shed / Machinery Bay with Eave Floodlight
  if (t.includes('shed') || t.includes('parking')) {
    const floodIntensity = (isEnhancedNight ? 4.5 : 3.2) * brightnessMultiplier;

    return (
      <group>
        {/* Concrete Floor Pad */}
        <mesh position={[0, 0.05, 0]} receiveShadow material={mat.concrete}>
          <boxGeometry args={[8.5, 0.1, 6.5]} />
        </mesh>
        {/* 4 Support Pillars */}
        {[[-3.8, -2.8], [3.8, -2.8], [-3.8, 2.8], [3.8, 2.8]].map(([x, z], i) => (
          <mesh key={i} position={[x, 1.6, z]} castShadow material={mat.metal}>
            <cylinderGeometry args={[0.1, 0.1, 3.2, 8]} />
          </mesh>
        ))}
        {/* Corrugated Tin Slanted Roof */}
        <mesh position={[0, 3.3, 0]} rotation={[0, 0, 0.06]} castShadow material={mat.metal}>
          <boxGeometry args={[9.2, 0.1, 7.0]} />
        </mesh>

        {/* Security Floodlight Fixture on Shed Eave */}
        <group position={[0, 3.2, 3.1]}>
          <mesh material={mat.metal}>
            <boxGeometry args={[0.3, 0.15, 0.15]} />
          </mesh>
          <mesh position={[0, -0.05, 0.06]} material={mat.lampFlood}>
            <boxGeometry args={[0.26, 0.1, 0.04]} />
          </mesh>
        </group>

        {/* Functional Floodlight Illuminating Machinery Bay & Courtyard */}
        {isNight && (
          <pointLight
            position={[0, 3.1, 3.3]}
            color="#fed7aa"
            intensity={floodIntensity}
            distance={30}
            decay={1.8}
          />
        )}
      </group>
    );
  }

  // 3. Elevated Water Tank with Maintenance Beacon Light
  if (t.includes('tank')) {
    const tankLightIntensity = (isEnhancedNight ? 2.6 : 1.8) * brightnessMultiplier;

    return (
      <group>
        {/* 4 Stilt Legs */}
        {[[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].map(([x, z], i) => (
          <mesh key={i} position={[x, 2.0, z]} castShadow material={mat.concrete}>
            <boxGeometry args={[0.3, 4.0, 0.3]} />
          </mesh>
        ))}
        {/* Cross Bracing */}
        <mesh position={[0, 2.0, 0]} material={mat.metal}>
          <boxGeometry args={[2.8, 0.1, 2.8]} />
        </mesh>
        {/* Cylindrical Reservoir Tank */}
        <mesh position={[0, 5.0, 0]} castShadow material={mat.tankBody}>
          <cylinderGeometry args={[1.8, 1.8, 2.2, 16]} />
        </mesh>
        {/* Conical Tank Cap */}
        <mesh position={[0, 6.4, 0]} castShadow material={mat.tankBody}>
          <coneGeometry args={[1.9, 0.6, 16]} />
        </mesh>

        {/* Tank Base Beacon Bulb Fixture */}
        <group position={[0, 1.9, 1.5]}>
          <mesh material={mat.metal}>
            <cylinderGeometry args={[0.06, 0.06, 0.15, 8]} />
          </mesh>
          <mesh position={[0, -0.1, 0]} material={mat.lampWarm}>
            <sphereGeometry args={[0.1, 8, 8]} />
          </mesh>
        </group>

        {/* Functional Water Tower Base Light */}
        {isNight && (
          <pointLight
            position={[0, 1.8, 1.7]}
            color="#93c5fd"
            intensity={tankLightIntensity}
            distance={22}
            decay={2.0}
          />
        )}
      </group>
    );
  }

  // 4. Borewell & Pump House with Exterior Utility Lamp
  if (t.includes('borewell') || t.includes('pump')) {
    const pumpLightIntensity = (isEnhancedNight ? 3.4 : 2.2) * brightnessMultiplier;

    return (
      <group>
        {/* Concrete Pumphouse Base */}
        <mesh position={[0, 1.3, 0]} castShadow receiveShadow material={mat.wall}>
          <boxGeometry args={[3.6, 2.6, 3.6]} />
        </mesh>
        <mesh position={[0, 2.7, 0]} castShadow material={mat.roof}>
          <boxGeometry args={[4.0, 0.15, 4.0]} />
        </mesh>
        <mesh position={[0, 1.0, 1.81]} material={mat.wood}>
          <boxGeometry args={[0.9, 1.8, 0.08]} />
        </mesh>
        {/* Submersible Pipe & Electric Motor Head */}
        <mesh position={[2.4, 0.8, -0.6]} castShadow material={mat.metal}>
          <cylinderGeometry args={[0.1, 0.1, 1.6, 10]} />
        </mesh>
        <mesh position={[2.4, 1.65, -0.6]} castShadow material={mat.metal}>
          <sphereGeometry args={[0.22, 10, 8]} />
        </mesh>

        {/* Pumphouse Door Header Lamp Fixture */}
        <group position={[0, 2.35, 1.95]}>
          <mesh material={mat.metal}>
            <boxGeometry args={[0.15, 0.15, 0.15]} />
          </mesh>
          <mesh position={[0, -0.06, 0.06]} material={mat.lampWarm}>
            <sphereGeometry args={[0.08, 8, 8]} />
          </mesh>
        </group>

        {/* Functional Borewell Pump Area Light */}
        {isNight && (
          <pointLight
            position={[0, 2.3, 2.2]}
            color="#fef08a"
            intensity={pumpLightIntensity}
            distance={24}
            decay={1.8}
          />
        )}
      </group>
    );
  }

  // 5. Trees (Coconut, Neem, Mango)
  if (t.includes('tree')) {
    const isCoconut = t.includes('coconut');
    if (isCoconut) {
      return (
        <group>
          {/* Curved Palm Trunk */}
          <mesh position={[0.2, 4.5, 0.1]} rotation={[0.08, 0, 0.05]} castShadow material={mat.trunkBrown}>
            <cylinderGeometry args={[0.22, 0.38, 9.0, 8]} />
          </mesh>
          {/* Canopy Fronds */}
          <group position={[0.5, 8.8, 0.2]}>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => (
              <mesh key={i} rotation={[0.4, (deg * Math.PI) / 180, 0.3]} material={mat.palmFrond}>
                <boxGeometry args={[0.3, 0.04, 3.8]} />
              </mesh>
            ))}
            {/* Coconuts */}
            <mesh position={[0.1, -0.2, 0.1]} material={mat.wood}>
              <sphereGeometry args={[0.2, 8, 6]} />
            </mesh>
          </group>
        </group>
      );
    }

    // Broadleaf Shade Tree (Neem / Mango)
    return (
      <group>
        <mesh position={[0, 2.0, 0]} castShadow material={mat.trunkBrown}>
          <cylinderGeometry args={[0.35, 0.5, 4.0, 8]} />
        </mesh>
        {/* Dense Foliage Canopy */}
        <mesh position={[0, 4.8, 0]} castShadow material={mat.foliageGreen}>
          <sphereGeometry args={[2.5, 8, 8]} />
        </mesh>
        <mesh position={[0.8, 4.2, 0.6]} castShadow material={mat.foliageGreen}>
          <sphereGeometry args={[1.8, 8, 8]} />
        </mesh>
        <mesh position={[-0.8, 4.4, -0.5]} castShadow material={mat.foliageGreen}>
          <sphereGeometry args={[1.9, 8, 8]} />
        </mesh>
      </group>
    );
  }

  // 6. Fence / Gate
  if (t.includes('fence') || t.includes('gate')) {
    return (
      <group>
        <mesh position={[0, 0.7, 0]} castShadow material={mat.wood}>
          <boxGeometry args={[0.15, 1.4, 0.15]} />
        </mesh>
        <mesh position={[0, 0.5, 0]} material={mat.metal}>
          <boxGeometry args={[3.0, 0.05, 0.05]} />
        </mesh>
        <mesh position={[0, 0.9, 0]} material={mat.metal}>
          <boxGeometry args={[3.0, 0.05, 0.05]} />
        </mesh>
      </group>
    );
  }

  // 7. Irrigation Pipeline
  if (t.includes('pipe') || t.includes('pipeline')) {
    return (
      <group>
        <mesh position={[0, 0.1, 0]} rotation={[0, 0, Math.PI / 2]} material={mat.pipeBlue}>
          <cylinderGeometry args={[0.08, 0.08, 6.0, 8]} />
        </mesh>
      </group>
    );
  }

  // 8. Road or Walking Path
  if (t.includes('road') || t.includes('path')) {
    return (
      <mesh
        position={[0, 0.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        material={t.includes('road') ? mat.roadDirt : mat.pathGravel}
      >
        <planeGeometry args={[t.includes('road') ? 4.5 : 2.0, 10.0]} />
      </mesh>
    );
  }

  // Default Storage Godown with Exterior Door Light
  return (
    <group>
      <mesh position={[0, 1.6, 0]} castShadow receiveShadow material={mat.wall}>
        <boxGeometry args={[6.0, 3.2, 5.0]} />
      </mesh>
      <mesh position={[0, 3.4, 0]} castShadow material={mat.roof}>
        <boxGeometry args={[6.6, 0.2, 5.6]} />
      </mesh>
      <mesh position={[0, 1.2, 2.51]} material={mat.wood}>
        <boxGeometry args={[1.8, 2.4, 0.08]} />
      </mesh>
      {isNight && (
        <pointLight
          position={[0, 2.5, 2.8]}
          color="#fed7aa"
          intensity={(isEnhancedNight ? 3.0 : 2.0) * brightnessMultiplier}
          distance={20}
          decay={1.8}
        />
      )}
    </group>
  );
}
