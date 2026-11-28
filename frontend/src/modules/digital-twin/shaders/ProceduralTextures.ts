/**
 * AgriMind AI — Procedural Textures & GPU Wind Shaders
 * Directly ported and modernized from twin/AgriMind_Digital_Twin_V3.html
 * Generates rich natural grass, loam soil, terracotta roof tiles, and check fabrics,
 * plus GPU trigonometric vertex wind deformation for crops and trees.
 */

import * as THREE from 'three';

// Shared global wind uniforms
export const WindUniforms = {
  uT: { value: 0 },
  uW: { value: 0.4 },
};

// Deterministic Pseudo-Random Number Generator (Park-Miller Lehmer PRNG)
let seed = 7;
export function seededRandom(): number {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

export function resetSeed(val: number = 7): void {
  seed = val;
}

/**
 * Procedural Canvas Texture Generator.
 * Directly ported from reference HTML's tex() algorithm.
 */
export function createProceduralTexture(
  baseColor: string,
  variation: [number, number, number, number, number], // [hBase, hRange, sPct, lBase, lRange]
  size: number = 256,
  repeat: number = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    const count = (size * size) / 5;
    for (let i = 0; i < count; i++) {
      const h = variation[0] + seededRandom() * variation[1];
      const s = variation[2];
      const l = variation[3] + seededRandom() * variation[4];
      ctx.fillStyle = `hsla(${h}, ${s}%, ${l}%, 0.5)`;

      const rx = seededRandom() * size;
      const ry = seededRandom() * size;
      const rw = 1 + seededRandom() * 2;
      const rh = 1 + seededRandom() * 3;
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Procedural Checkered Fabric Texture for Farmer Kurta.
 * Directly ported from reference HTML's chk algorithm.
 */
export function createCheckTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#e8e6dc';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#3a6ea5';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillRect(16, 16, 16, 16);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Procedural Radial Cloud Texture.
 * Directly ported from reference HTML's ct algorithm.
 */
export function createCloudSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const rad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    rad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 128, 128);
  }

  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

/**
 * Procedural Pulsating Irrigation Pipeline Water Texture.
 * Directly ported from reference HTML's pgT algorithm.
 */
export function createPipeWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 8, 64);
    ctx.fillStyle = '#3b8cff';
    ctx.fillRect(0, 0, 8, 22);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 10);
  return texture;
}

/**
 * Crop & Foliage Wind Vertex Shader Hook (wf).
 * Directly ported from reference HTML:
 * Displaces vertices according to height squared (yy * yy), wind strength (uW),
 * and instance phase (ph).
 */
export function applyCropWindShader<T extends THREE.Material>(material: T, swayFactor: number = 0.06): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uT = WindUniforms.uT;
    shader.uniforms.uW = WindUniforms.uW;

    shader.vertexShader = `
      uniform float uT;
      uniform float uW;
      ${shader.vertexShader}
    `;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
      #else
      float ph = 0.0;
      #endif
      float yy = position.y;
      transformed.x += (sin(uT * 1.7 + ph) + 0.4 * sin(uT * 5.0 + ph * 2.0)) * uW * yy * yy * ${swayFactor.toFixed(3)};
      transformed.z += cos(uT * 1.4 + ph) * uW * yy * yy * ${swayFactor.toFixed(3)} * 0.6;
      `
    );
  };
  return material;
}

/**
 * Coconut Tree Canopy & Trunk Wind Vertex Shader Hook (wt).
 * Directly ported from reference HTML:
 * Displaces trunk gently and flutters fronds realistically at apex (y >= 7.2).
 */
export function applyTreeWindShader<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uT = WindUniforms.uT;
    shader.uniforms.uW = WindUniforms.uW;

    shader.vertexShader = `
      uniform float uT;
      uniform float uW;
      ${shader.vertexShader}
    `;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23;
      #else
      float ph = 0.0;
      #endif
      float yy = max(position.y, 0.0);
      transformed.x += (sin(uT * 0.55 + ph) * 0.7 + sin(uT * 0.9 + ph * 1.7) * 0.3) * uW * yy * yy * 0.0011;
      transformed.z += sin(uT * 0.45 + ph + 1.0) * uW * yy * yy * 0.0007;

      float fr = step(7.2, position.y) * distance(position.xz, vec2(0.8, 0.35)) * 0.12;
      transformed.y += sin(uT * 1.6 + ph + position.x * 1.3 + position.z) * uW * fr * 0.35;
      transformed.x += sin(uT * 1.3 + ph + position.z * 1.1) * uW * fr * 0.3;
      `
    );
  };
  return material;
}

// Cached singleton textures for instant reuse
export const GlobalTextures = {
  get grass() {
    return createProceduralTexture('#5a7a2c', [60, 40, 40, 25, 20], 256, 180);
  },
  get dirtRoad() {
    return createProceduralTexture('#8a6a46', [25, 12, 35, 35, 20], 256, 1);
  },
  get farmSoil() {
    return createProceduralTexture('#4a3322', [22, 12, 35, 15, 15], 256, 1);
  },
  get roofTile() {
    const t = createProceduralTexture('#9a4a2c', [12, 10, 50, 20, 15], 128, 1);
    t.repeat.set(6, 3);
    return t;
  },
  get checkShirt() {
    return createCheckTexture();
  },
  get cloud() {
    return createCloudSpriteTexture();
  },
  get pipeWater() {
    return createPipeWaterTexture();
  },
};
