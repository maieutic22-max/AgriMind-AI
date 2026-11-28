/**
 * AgriMind AI — Crop Geometry Library
 * High-performance, biologically realistic procedural crop models for 8 distinct crops:
 * Maize, Rice, Wheat, Cotton, Sugarcane, Groundnut, Soybean, Tomato.
 * Generates separate body and fruit/inflorescence geometries for InstancedMesh rendering.
 */

import * as THREE from 'three';
import { CropType } from '../../../types';

export interface CropGeometryResult {
  bodyGeometry: THREE.BufferGeometry;
  fruitGeometry: THREE.BufferGeometry;
  height: number;
  rowSpacing: number;
  plantSpacing: number;
  bodyColor: string;
  fruitColor: string;
}

// Simple deterministic PRNG for procedural biological variation
class SeededRandom {
  private seed: number;
  constructor(seed: number = 42) {
    this.seed = seed;
  }
  next(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }
}

/**
 * Creates a procedural curved leaf geometry with width profile and axial curvature.
 */
function createCurvedLeaf(
  length: number,
  width: number,
  bend: number,
  segments: number = 6
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    // Arching parabolic curve along x & y
    const y = length * t * (1 - 0.45 * bend * t);
    const x = bend * length * t * t * 0.6;
    // Leaf width expands then tapers to tip
    const w = width * Math.sin(Math.PI * Math.pow(t, 0.55)) * (1 - 0.1 * t) + 0.002;

    positions.push(x, y, -w, x, y, w);

    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Merges a list of transformed geometries and colors into a single BufferGeometry with vertex colors.
 */
function mergeParts(
  parts: [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][],
  rng: SeededRandom
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  for (const [geo, mat, col] of parts) {
    const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
    nonIndexed.applyMatrix4(mat);

    const pos = nonIndexed.attributes.position.array;
    const norm = nonIndexed.attributes.normal.array;

    for (let i = 0; i < pos.length; i++) {
      positions.push(pos[i]);
      normals.push(norm[i]);
    }

    const count = pos.length / 3;
    for (let i = 0; i < count; i++) {
      // Natural biological color jitter
      const jitter = 0.88 + rng.next() * 0.24;
      colors.push(col.r * jitter, col.g * jitter, col.b * jitter);
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return merged;
}

const emptyGeometry = (): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([], 3));
  return g;
};

const M4 = (x: number, y: number, z: number, ry: number = 0, sx: number = 1, sy: number = sx, sz: number = sx) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
    new THREE.Vector3(sx, sy, sz)
  );

export class CropGeometryLibrary {
  /**
   * Generates biological 3D geometry for any supported crop and growth stage.
   * Stage: 0=Planted, 1=Germination, 2=Seedling, 3=Vegetative, 4=Flowering/Reproductive,
   * 5=Fruit/Grain Filling, 6=Maturity, 7=Harvested
   */
  static generateCropModel(
    cropType: CropType | string,
    stageNum: number = 4,
    showUnderground: boolean = false
  ): CropGeometryResult {
    const rng = new SeededRandom(77);
    const bodyParts: [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][] = [];
    const fruitParts: [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][] = [];
    const c = (hex: string) => new THREE.Color(hex);

    const normCrop = (cropType || 'Maize').trim().toLowerCase();
    let cropIndex = 0;
    if (normCrop.includes('rice') || normCrop.includes('paddy')) cropIndex = 1;
    else if (normCrop.includes('wheat')) cropIndex = 2;
    else if (normCrop.includes('cotton')) cropIndex = 3;
    else if (normCrop.includes('sugarcane')) cropIndex = 4;
    else if (normCrop.includes('groundnut') || normCrop.includes('peanut')) cropIndex = 5;
    else if (normCrop.includes('soybean')) cropIndex = 6;
    else if (normCrop.includes('tomato')) cropIndex = 7;

    const stage = Math.min(7, Math.max(0, Math.round(stageNum)));

    // Helper functions
    const addLeaf = (L: number, W: number, b: number, y: number, r: number, col: string, x = 0, z = 0) =>
      bodyParts.push([createCurvedLeaf(L, W, b), M4(x, y, z, r), c(col)]);

    const addStem = (h: number, r: number, col: string, x = 0, z = 0) =>
      bodyParts.push([new THREE.CylinderGeometry(r * 0.7, r, h, 6), M4(x, h / 2, z), c(col)]);

    const addBlob = (r: number, x: number, y: number, z: number, col: string, sx = 1, sy = 1, sz = 1) => {
      const g = new THREE.SphereGeometry(r, 6, 5);
      g.scale(sx, sy, sz);
      fruitParts.push([g, M4(x, y, z), c(col)]);
    };

    let height = 1.0;
    let rowSpacing = 0.8;
    let plantSpacing = 0.6;
    let bodyColor = '#2d6a4f';
    let fruitColor = '#eab308';

    // -----------------------------------------------------------------------------------
    // 0. MAIZE (Zea mays L.)
    // Segmented stalk, alternating broad drooping leaves, top tassel, lateral silking ears
    // -----------------------------------------------------------------------------------
    if (cropIndex === 0) {
      rowSpacing = 1.0;
      plantSpacing = 0.7;
      height = 2.0;
      bodyColor = stage >= 6 ? '#ca8a04' : '#3f7a24';
      fruitColor = '#e8c030';

      if (stage === 0) {
        // Just planted: small soil disturbance marker
      } else if (stage === 7) {
        // Harvested: short dry stalk stubble
        addStem(0.2, 0.024, '#96794b');
      } else if (stage <= 2) {
        // Seedling: 2-4 small tender leaves
        const h = stage === 1 ? 0.08 : 0.28;
        addStem(h, 0.01, '#65883b');
        for (let i = 0; i < (stage === 1 ? 2 : 4); i++) {
          addLeaf(h * 0.9, 0.045, 0.65, h * 0.35, i * 2.4, '#59923c');
        }
      } else {
        // Vegetative / Reproductive / Maturity
        const scale = stage === 3 ? 0.7 : stage === 4 ? 0.9 : 1.0;
        const stemColor = stage >= 6 ? '#b58e38' : '#7a9a3a';
        addStem(1.9 * scale, 0.024, stemColor);

        // Broad arching leaves along stalk
        const numLeaves = stage === 3 ? 6 : 9;
        for (let i = 0; i < numLeaves; i++) {
          const lCol = stage >= 6 ? '#a88a3a' : i % 2 ? '#3f7a24' : '#4a8a2a';
          addLeaf(0.95 * scale, 0.11 * scale, 0.9, (0.3 + i * 0.17) * scale, i * 2.4, lCol);
        }

        // Tassel at apex (stage >= 4)
        if (stage >= 4 && stage < 7) {
          for (let i = 0; i < 7; i++) {
            fruitParts.push([createCurvedLeaf(0.32, 0.012, 0.5), M4(0, 1.9 * scale, 0, i * 0.9), c('#d9c27a')]);
          }
        }

        // Lateral Cobs (stage >= 5)
        if (stage >= 5 && stage < 7) {
          const cobColor = stage === 6 ? '#d97706' : '#e8c030';
          fruitParts.push([new THREE.CylinderGeometry(0.035, 0.05, 0.24, 7), M4(0.07, 1.05 * scale, 0), c(cobColor)]);
          addBlob(0.05, 0.07, 1.2 * scale, 0, '#6a9a3a', 1, 2, 1); // Husk wrapping
        }
      }
    }

    // -----------------------------------------------------------------------------------
    // 1. RICE (Oryza sativa L.)
    // Clumping basal tillers, slender erect leaves, drooping terminal panicles
    // -----------------------------------------------------------------------------------
    else if (cropIndex === 1) {
      rowSpacing = 0.65;
      plantSpacing = 0.5;
      height = 0.95;
      bodyColor = stage >= 6 ? '#ca8a04' : '#5a9a30';
      fruitColor = '#d8b440';

      if (stage === 7) {
        addStem(0.1, 0.018, '#96794b');
      } else if (stage >= 1 && stage <= 2) {
        const h = stage === 1 ? 0.08 : 0.25;
        for (let i = 0; i < (stage === 1 ? 2 : 5); i++) {
          addLeaf(h * 0.85, 0.015, 0.6, 0, i * 0.8, '#6aa83a');
        }
      } else if (stage > 2) {
        const leafColor = stage >= 6 ? '#a89434' : '#5a9a30';
        const numTillers = stage === 3 ? 8 : 14;
        for (let i = 0; i < numTillers; i++) {
          addLeaf(0.75, 0.022, 1.1, 0, i * 0.45, i % 2 ? '#6aa83a' : leafColor);
        }

        // Panicles (stage >= 4)
        if (stage >= 4 && stage < 7) {
          const panicleColor = stage === 6 ? '#eab308' : '#a8b85a';
          for (let i = 0; i < 4; i++) {
            fruitParts.push([createCurvedLeaf(0.35, 0.014, 1.6), M4(0, 0.55, 0, i * 1.6), c(panicleColor)]);
          }
        }
      }
    }

    // -----------------------------------------------------------------------------------
    // 2. WHEAT (Triticum aestivum L.)
    // Jointed hollow culms, linear leaves, stiff bristly awned spikes
    // -----------------------------------------------------------------------------------
    else if (cropIndex === 2) {
      rowSpacing = 0.55;
      plantSpacing = 0.45;
      height = 0.9;
      bodyColor = stage >= 6 ? '#d97706' : '#6a9a3a';
      fruitColor = '#e8d090';

      if (stage === 7) {
        addStem(0.09, 0.015, '#96794b');
      } else if (stage >= 1 && stage <= 2) {
        const h = stage === 1 ? 0.07 : 0.22;
        for (let i = 0; i < (stage === 1 ? 2 : 4); i++) {
          addLeaf(h * 0.8, 0.012, 0.5, 0, i * 1.1, '#6a9a3a');
        }
      } else if (stage > 2) {
        const strawColor = stage >= 6 ? '#ca8a04' : '#9aa84a';
        for (let i = 0; i < 7; i++) {
          const x = Math.cos((i / 7) * 6.28) * 0.05;
          const z = Math.sin((i / 7) * 6.28) * 0.05;
          addStem(0.85, 0.007, strawColor, x, z);

          // Awned wheat head spike
          if (stage >= 4 && stage < 7) {
            const headCol = stage === 6 ? '#ca8a04' : '#d8b050';
            addBlob(0.018, x, 0.88, z, headCol, 1, 4.5, 1);
            fruitParts.push([createCurvedLeaf(0.12, 0.004, 0.1), M4(x, 0.9, z, i), c('#e8d090')]);
          }
        }
        for (let i = 0; i < 6; i++) {
          addLeaf(0.5, 0.018, 0.6, 0, i * 1.05, strawColor);
        }
      }
    }

    // -----------------------------------------------------------------------------------
    // 3. COTTON (Gossypium hirsutum L.)
    // Sympodial branches, lobed leaves, creamy flowers, open bolls with white cotton
    // -----------------------------------------------------------------------------------
    else if (cropIndex === 3) {
      rowSpacing = 1.0;
      plantSpacing = 0.8;
      height = 1.1;
      bodyColor = '#3f7a2a';
      fruitColor = '#f5f5f0';

      if (stage === 7) {
        addStem(0.18, 0.02, '#6a5a30');
      } else if (stage >= 1 && stage <= 2) {
        const h = stage === 1 ? 0.07 : 0.22;
        addStem(h, 0.01, '#6a5a30');
        for (let i = 0; i < (stage === 1 ? 2 : 4); i++) {
          addLeaf(h * 0.7, 0.08, 0.4, h * 0.4, i * 2.4, '#3f7a2a');
        }
      } else if (stage > 2) {
        addStem(1.0, 0.016, '#6a5a30');
        for (let i = 0; i < 8; i++) {
          addLeaf(0.24, 0.14, 0.3, 0.3 + i * 0.09, i * 2.4, '#3f7a2a');
        }

        if (stage === 4) {
          // Flowers (creamy yellow blossoms)
          for (let i = 0; i < 4; i++) {
            addBlob(0.03, Math.cos(i) * 0.12, 0.4 + i * 0.12, Math.sin(i) * 0.12, '#fff1ce');
          }
        } else if (stage === 5) {
          // Green closed bolls
          for (let i = 0; i < 5; i++) {
            addBlob(0.038, Math.cos(i) * 0.13, 0.4 + i * 0.11, Math.sin(i) * 0.13, '#648e37', 1, 1.4, 1);
          }
        } else if (stage === 6) {
          // Open mature fluffy white cotton bolls!
          for (let i = 0; i < 6; i++) {
            addBlob(0.045, Math.cos(i) * 0.14, 0.4 + i * 0.1, Math.sin(i) * 0.14, '#f8fafc');
          }
        }
      }
    }

    // -----------------------------------------------------------------------------------
    // 4. SUGARCANE (Saccharum officinarum L.)
    // Very tall segmented culms with internodal rings, dense arching ribbon canopy
    // -----------------------------------------------------------------------------------
    else if (cropIndex === 4) {
      rowSpacing = 1.2;
      plantSpacing = 0.8;
      height = 2.6;
      bodyColor = '#5a9a2a';
      fruitColor = '#9b9b50';

      if (stage === 7) {
        addStem(0.22, 0.035, '#96794b');
      } else if (stage >= 1 && stage <= 2) {
        const h = stage === 1 ? 0.08 : 0.35;
        addStem(h, 0.015, '#6a7a2a');
        for (let i = 0; i < (stage === 1 ? 2 : 4); i++) {
          addLeaf(h * 0.9, 0.035, 0.8, h * 0.3, i * 2.2, '#5a9a2a');
        }
      } else if (stage > 2) {
        // Thick jointed segmented culms (multiple stalks per stool)
        for (let j = 0; j < 3; j++) {
          const ox = (j - 1) * 0.06;
          const oz = (j % 2) * 0.04;
          addStem(2.6, 0.032, '#6a7a2a', ox, oz);

          // Prominent internodal rings (stage >= 5)
          if (stage >= 5) {
            for (let a = 1; a < 10; a++) {
              bodyParts.push([
                new THREE.CylinderGeometry(0.035, 0.035, 0.025, 8),
                M4(ox, a * 0.25, oz),
                c('#9b9b50')
              ]);
            }
          }
        }

        // Long drooping sword-like canopy
        for (let i = 0; i < 12; i++) {
          addLeaf(1.5, 0.065, 1.2, 1.5 + i * 0.12, i * 2.2, '#5a9a2a');
        }
      }
    }

    // -----------------------------------------------------------------------------------
    // 5. GROUNDNUT / PEANUT (Arachis hypogaea L.)
    // Low bushy trailing habit, yellow flowers, geotropic pegs, underground pods!
    // -----------------------------------------------------------------------------------
    else if (cropIndex === 5) {
      rowSpacing = 0.75;
      plantSpacing = 0.6;
      height = 0.3;
      bodyColor = '#4a8a2a';
      fruitColor = '#f5c518';

      if (stage === 7) {
        addStem(0.06, 0.012, '#96794b');
      } else if (stage >= 1 && stage <= 2) {
        const h = stage === 1 ? 0.06 : 0.15;
        addStem(h, 0.008, '#5a7a30');
        for (let i = 0; i < (stage === 1 ? 2 : 4); i++) {
          addLeaf(h * 0.8, 0.06, 0.4, h * 0.3, i * 2.1, '#4a8a2a');
        }
      } else if (stage > 2) {
        // Bushy low canopy with tetrafoliate leaves
        addStem(0.26, 0.01, '#5a7a30');
        for (let i = 0; i < 10; i++) {
          addLeaf(0.2, 0.075, 0.4, 0.08 + i * 0.02, i * 2.1, '#4a8a2a');
        }

        // Yellow flowers at base (stage 4)
        if (stage === 4) {
          addBlob(0.02, 0.08, 0.18, 0.05, '#f5c518');
          addBlob(0.02, -0.08, 0.16, -0.05, '#f5c518');
        }

        // Underground reticulated pods! (stage >= 5)
        // Kept strictly beneath soil plane y <= -0.02 unless underground view or pulled
        if (stage >= 5 && stage < 7) {
          const podY = showUnderground ? 0.05 : -0.08;
          for (let i = 0; i < 4; i++) {
            const px = Math.cos((i / 4) * 6.28) * 0.1;
            const pz = Math.sin((i / 4) * 6.28) * 0.1;
            // Underground peg stem
            bodyParts.push([
              new THREE.CylinderGeometry(0.005, 0.005, 0.1, 4),
              M4(px, showUnderground ? 0.02 : -0.05, pz),
              c('#8a6a3a')
            ]);
            // Underground peanut pod
            addBlob(0.03, px, podY, pz, '#a8743a', 1.3, 0.8, 1);
          }
        }
      }
    }

    // -----------------------------------------------------------------------------------
    // 6. SOYBEAN (Glycine max (L.) Merr.)
    // Erect branched bushy herb, trifoliate leaves, fuzzy hairy pod clusters
    // -----------------------------------------------------------------------------------
    else if (cropIndex === 6) {
      rowSpacing = 0.85;
      plantSpacing = 0.65;
      height = 0.8;
      bodyColor = stage >= 6 ? '#a16207' : '#3a7a2a';
      fruitColor = '#9a8a4a';

      if (stage === 7) {
        addStem(0.12, 0.015, '#96794b');
      } else if (stage >= 1 && stage <= 2) {
        const h = stage === 1 ? 0.07 : 0.2;
        addStem(h, 0.01, '#6a8a3a');
        for (let i = 0; i < (stage === 1 ? 2 : 4); i++) {
          addLeaf(h * 0.8, 0.06, 0.35, h * 0.3, i * 2.4, '#3a7a2a');
        }
      } else if (stage > 2) {
        const stemColor = stage >= 6 ? '#8a7a40' : '#6a8a3a';
        addStem(0.8, 0.014, stemColor);

        // Characteristic trifoliate leaves (clusters of 3)
        for (let i = 0; i < 7; i++) {
          const y = 0.15 + i * 0.09;
          const lCol = stage >= 6 ? '#a88a38' : '#3a7a2a';
          [0, 0.6, -0.6].forEach((o) => {
            addLeaf(0.15, 0.075, 0.3, y, i * 2.4 + o, lCol);
          });
        }

        // Flowers (purple/white blossoms at stage 4)
        if (stage === 4) {
          for (let i = 0; i < 4; i++) {
            addBlob(0.02, Math.cos(i) * 0.08, 0.3 + i * 0.08, Math.sin(i) * 0.08, '#c49cde');
          }
        }

        // Fuzzy seed pods along stem nodes (stage >= 5)
        if (stage >= 5 && stage < 7) {
          const podCol = stage === 6 ? '#a16207' : '#6a8a3a';
          for (let i = 0; i < 8; i++) {
            addBlob(0.018, Math.cos(i) * 0.06, 0.25 + i * 0.07, Math.sin(i) * 0.06, podCol, 1, 3, 1);
          }
        }
      }
    }

    // -----------------------------------------------------------------------------------
    // 7. TOMATO (Solanum lycopersicum L.)
    // Irregular vine, serrated compound leaves, yellow star flowers, red mature tomatoes
    // -----------------------------------------------------------------------------------
    else {
      rowSpacing = 0.9;
      plantSpacing = 0.7;
      height = 1.1;
      bodyColor = '#2f6a24';
      fruitColor = '#c8281c';

      if (stage === 7) {
        addStem(0.14, 0.018, '#7a6a4a');
      } else if (stage >= 1 && stage <= 2) {
        const h = stage === 1 ? 0.07 : 0.22;
        addStem(h, 0.01, '#5a7a30');
        for (let i = 0; i < (stage === 1 ? 2 : 4); i++) {
          addLeaf(h * 0.8, 0.07, 0.4, h * 0.3, i * 2.4, '#2f6a24');
        }
      } else if (stage > 2) {
        addStem(1.1, 0.016, '#5a7a30');

        // Compound pinnate serrated leaves
        for (let i = 0; i < 8; i++) {
          addLeaf(0.35, 0.09, 0.5, 0.3 + i * 0.1, i * 2.4, '#2f6a24');
          addLeaf(0.2, 0.06, 0.4, 0.3 + i * 0.1, i * 2.4 + 0.8, '#2f6a24');
        }

        // Yellow star flowers (stage 4)
        if (stage === 4) {
          for (let i = 0; i < 4; i++) {
            addBlob(0.022, Math.cos(i) * 0.1, 0.9 + i * 0.04, Math.sin(i) * 0.1, '#f5d020');
          }
        }

        // Green developing tomatoes (stage 5)
        if (stage === 5) {
          for (let i = 0; i < 6; i++) {
            addBlob(0.04, Math.cos(i) * 0.13, 0.35 + i * 0.12, Math.sin(i) * 0.13, '#7c9b38');
          }
        }

        // Mature ripe red tomatoes (stage 6)
        if (stage === 6) {
          for (let i = 0; i < 7; i++) {
            addBlob(0.046, Math.cos(i) * 0.14, 0.35 + i * 0.11, Math.sin(i) * 0.14, '#c8281c');
          }
        }
      }
    }

    const bodyGeometry = bodyParts.length ? mergeParts(bodyParts, rng) : emptyGeometry();
    const fruitGeometry = fruitParts.length ? mergeParts(fruitParts, rng) : emptyGeometry();

    return {
      bodyGeometry,
      fruitGeometry,
      height,
      rowSpacing,
      plantSpacing,
      bodyColor,
      fruitColor,
    };
  }
}
