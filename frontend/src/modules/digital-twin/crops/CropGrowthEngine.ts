/**
 * AgriMind AI — Crop Growth Engine
 * Connects scientific backend phenological milestones, GDD models, and sowing dates
 * to continuous biological growth indices (0-7), deterministic plant distributions,
 * and high-performance GPU wind deformation.
 */

import * as THREE from 'three';
import { CropGrowthPrediction, GrowthStage, Plot } from '../../../types';
import { CropGeometryLibrary, CropGeometryResult } from './CropGeometryLibrary';

export interface PlantTransform {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
}

// Stage name mapping
export const BIOLOGICAL_STAGE_NAMES = [
  '1 Sowing & Germination',
  '2 Emergence & Radicle',
  '3 Seedling & Early Leaf',
  '4 Vegetative Canopy Growth',
  '5 Flowering & Tasseling',
  '6 Fruit / Grain Filling',
  '7 Physiological Maturity',
  '8 Harvested Stubble',
];

export class CropGrowthEngine {
  private static geometryCache: Map<string, CropGeometryResult> = new Map();

  /**
   * Derives a continuous biological stage index (0 to 7) from backend CropGrowthPrediction,
   * plot planting date, or manual timeline override.
   */
  static getBiologicalStageIndex(
    plot: Plot,
    prediction?: CropGrowthPrediction | null,
    stageOverride?: GrowthStage | null
  ): number {
    // 1. Manual timeline override
    if (stageOverride) {
      switch (stageOverride) {
        case 'Preparation': return 0;
        case 'Seedling': return 2;
        case 'Vegetative': return 3;
        case 'Flowering': return 4;
        case 'Maturity': return 6;
        case 'Harvested': return 7;
        default: return 3;
      }
    }

    // 2. Real backend phenological milestone prediction
    if (prediction) {
      const stageName = (prediction.current_growth_stage || '').toLowerCase();
      const visualStage = prediction.visual_3d_stage;

      if (stageName.includes('harvest') || visualStage === 'Harvested') return 7;
      if (stageName.includes('maturity') || stageName.includes('ripening') || visualStage === 'Maturity') return 6;
      if (stageName.includes('filling') || stageName.includes('blister') || stageName.includes('dough') || stageName.includes('boll')) return 5;
      if (stageName.includes('flower') || stageName.includes('tassel') || stageName.includes('heading') || stageName.includes('anthesis') || visualStage === 'Flowering') return 4;
      if (stageName.includes('vegetative') || stageName.includes('tillering') || stageName.includes('jointing') || visualStage === 'Vegetative') return 3;
      if (stageName.includes('seedling') || stageName.includes('emergence') || visualStage === 'Seedling') return 2;
      if (stageName.includes('germination') || stageName.includes('nursery') || visualStage === 'Preparation') return 1;
      if (stageName.includes('planting') || stageName.includes('sowing')) return 0;
    }

    // 3. Fallback based on sowing date and elapsed days
    if (plot.planting_date) {
      const sowing = new Date(plot.planting_date);
      const now = new Date();
      const elapsedDays = Math.max(0, (now.getTime() - sowing.getTime()) / (1000 * 3600 * 24));

      if (elapsedDays <= 7) return 0;
      if (elapsedDays <= 18) return 1;
      if (elapsedDays <= 35) return 2;
      if (elapsedDays <= 65) return 3;
      if (elapsedDays <= 85) return 4;
      if (elapsedDays <= 105) return 5;
      if (elapsedDays <= 125) return 6;
      return 7;
    }

    // Default healthy vegetative stage
    return 4;
  }

  /**
   * Retrieves or computes cached crop geometry for specified crop and stage index.
   */
  static getCachedCropGeometry(
    cropType: string,
    stageIndex: number,
    showUnderground: boolean = false
  ): CropGeometryResult {
    const key = `${cropType}:${stageIndex}:${showUnderground ? 'ug' : 'std'}`;
    if (!this.geometryCache.has(key)) {
      const geom = CropGeometryLibrary.generateCropModel(cropType, stageIndex, showUnderground);
      this.geometryCache.set(key, geom);
    }
    return this.geometryCache.get(key)!;
  }

  /**
   * Generates deterministic, row-aligned plant locations for a field polygon.
   * Plant positions are seeded and invariant across stage transitions.
   */
  static generateDeterministicPlantLayout(
    fieldWidth: number,
    fieldDepth: number,
    rowSpacing: number,
    plantSpacing: number,
    seedStr: string = 'plot'
  ): PlantTransform[] {
    // Generate deterministic seed integer from string
    let seed = 0;
    for (let i = 0; i < seedStr.length; i++) {
      seed = (seed * 31 + seedStr.charCodeAt(i)) % 2147483647;
    }
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const plants: PlantTransform[] = [];
    const margin = 0.6;
    const effWidth = Math.max(2, fieldWidth - margin * 2);
    const effDepth = Math.max(2, fieldDepth - margin * 2);

    const numRows = Math.max(2, Math.floor(effDepth / Math.max(0.4, rowSpacing)));
    const plantsPerRow = Math.max(2, Math.floor(effWidth / Math.max(0.3, plantSpacing)));

    const halfW = fieldWidth / 2;
    const halfD = fieldDepth / 2;

    for (let r = 0; r < numRows; r++) {
      const baseZ = -halfD + margin + (r + 0.5) * (effDepth / numRows);
      for (let p = 0; p < plantsPerRow; p++) {
        const baseX = -halfW + margin + (p + 0.5) * (effWidth / plantsPerRow);

        // Small deterministic biological jitter (so plants don't look completely robotic)
        const jitterX = (rng() - 0.5) * (plantSpacing * 0.25);
        const jitterZ = (rng() - 0.5) * 0.1;
        const rotY = rng() * Math.PI * 2;
        const scaleVariation = 0.88 + rng() * 0.24;

        plants.push({
          position: new THREE.Vector3(baseX + jitterX, 0, baseZ + jitterZ),
          rotation: new THREE.Euler(0, rotY, 0),
          scale: new THREE.Vector3(scaleVariation, scaleVariation, scaleVariation),
        });
      }
    }

    return plants;
  }

  /**
   * Injects GPU wind deformation shader uniforms and vertex displacement into a standard material.
   */
  static applyWindShader(material: THREE.MeshStandardMaterial, windStiffness: number = 0.06): THREE.MeshStandardMaterial {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = { value: 0 };
      shader.uniforms.uWindSpeed = { value: 0.4 };

      shader.vertexShader =
        `uniform float uWindTime;\nuniform float uWindSpeed;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
#ifdef USE_INSTANCING
float windPhase = instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.4;
#else
float windPhase = position.x * 0.5 + position.z * 0.3;
#endif
float plantHeight = max(0.0, position.y);
float disp = (sin(uWindTime * 1.8 + windPhase) + 0.4 * sin(uWindTime * 4.5 + windPhase * 2.0)) * uWindSpeed * plantHeight * plantHeight * ${windStiffness};
transformed.x += disp;
transformed.z += cos(uWindTime * 1.3 + windPhase) * uWindSpeed * plantHeight * plantHeight * ${windStiffness * 0.5};`
        );
    };
    return material;
  }
}
