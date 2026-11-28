/**
 * AgriMind AI — Frontend Spatial Validation Engine
 * Provides client-side Separating Axis Theorem (SAT), polygon containment,
 * collision detection, and visual preview validation (green/red feedback)
 * for the 3D Farm Layout Editor.
 */

import { PlacedAsset, Plot, SpatialErrorItem, SpatialValidationResult } from '../../../types';

export type Point2D = [number, number]; // [x, z] in farm ground plane coordinates (meters)

export interface AssetDimension {
  width: number;
  depth: number;
  clearance: number;
}

export const ASSET_DIMENSIONS: Record<string, AssetDimension> = {
  farmhouse: { width: 10.0, depth: 8.0, clearance: 2.0 },
  equipment_shed: { width: 9.0, depth: 7.0, clearance: 2.5 },
  storage_building: { width: 8.0, depth: 6.0, clearance: 2.0 },
  water_tank: { width: 4.0, depth: 4.0, clearance: 1.5 },
  borewell: { width: 3.0, depth: 3.0, clearance: 1.5 },
  pump: { width: 2.5, depth: 2.5, clearance: 1.0 },
  irrigation_pump: { width: 2.5, depth: 2.5, clearance: 1.0 },
  tree: { width: 3.5, depth: 3.5, clearance: 0.5 },
  tree_coconut: { width: 4.0, depth: 4.0, clearance: 0.5 },
  tree_neem: { width: 4.5, depth: 4.5, clearance: 0.5 },
  tree_mango: { width: 5.0, depth: 5.0, clearance: 0.5 },
  equipment_parking: { width: 10.0, depth: 8.0, clearance: 3.0 },
  fence: { width: 1.0, depth: 1.0, clearance: 0.2 },
  gate: { width: 4.0, depth: 1.0, clearance: 1.0 },
  road: { width: 4.0, depth: 4.0, clearance: 0.5 },
  walking_path: { width: 1.5, depth: 1.5, clearance: 0.2 },
  pipeline: { width: 0.8, depth: 0.8, clearance: 0.2 },
};

export class SpatialValidationEngine {
  /**
   * Generates 4 vertices of an oriented rectangle in farm local ground plane [x, z].
   */
  static createRectanglePolygon(
    center: Point2D,
    width: number,
    depth: number,
    rotationDeg: number = 0
  ): Point2D[] {
    const rad = (rotationDeg * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const hw = width / 2;
    const hd = depth / 2;

    const corners: [number, number][] = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ];

    return corners.map(([lx, lz]) => [
      Math.round((lx * cosR - lz * sinR + center[0]) * 1000) / 1000,
      Math.round((lx * sinR + lz * cosR + center[1]) * 1000) / 1000,
    ]);
  }

  /**
   * Computes axis-aligned bounding box [minX, maxX, minZ, maxZ].
   */
  static computeBounds(polygon: Point2D[]): [number, number, number, number] {
    if (!polygon || polygon.length === 0) return [0, 0, 0, 0];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of polygon) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    return [minX, maxX, minZ, maxZ];
  }

  /**
   * Ray casting algorithm to test point containment inside polygon.
   */
  static pointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
    const [x, z] = pt;
    let inside = false;
    const n = polygon.length;
    if (n < 3) return false;

    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, zi] = polygon[i];
      const [xj, zj] = polygon[j];

      const intersect =
        zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  /**
   * Tests if line segment (p1-p2) intersects line segment (p3-p4).
   */
  static segmentsIntersect(p1: Point2D, p2: Point2D, p3: Point2D, p4: Point2D): boolean {
    const ccw = (a: Point2D, b: Point2D, c: Point2D) =>
      (c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0]);

    const ccw1 = ccw(p1, p3, p4);
    const ccw2 = ccw(p2, p3, p4);
    const ccw3 = ccw(p1, p2, p3);
    const ccw4 = ccw(p1, p2, p4);

    if (
      ((ccw1 > 1e-6 && ccw2 < -1e-6) || (ccw1 < -1e-6 && ccw2 > 1e-6)) &&
      ((ccw3 > 1e-6 && ccw4 < -1e-6) || (ccw3 < -1e-6 && ccw4 > 1e-6))
    ) {
      return true;
    }
    return false;
  }

  /**
   * Checks if two arbitrary 2D polygons overlap or intersect.
   */
  static polygonsIntersect(polyA: Point2D[], polyB: Point2D[]): boolean {
    if (!polyA || !polyB || polyA.length < 3 || polyB.length < 3) return false;

    // Fast bounding box reject
    const [minAx, maxAx, minAz, maxAz] = this.computeBounds(polyA);
    const [minBx, maxBx, minBz, maxBz] = this.computeBounds(polyB);
    if (maxAx < minBx || minAx > maxBx || maxAz < minBz || minAz > maxBz) {
      return false;
    }

    // Check edge intersections
    const na = polyA.length;
    const nb = polyB.length;
    for (let i = 0; i < na; i++) {
      const ea1 = polyA[i];
      const ea2 = polyA[(i + 1) % na];
      for (let j = 0; j < nb; j++) {
        const eb1 = polyB[j];
        const eb2 = polyB[(j + 1) % nb];
        if (this.segmentsIntersect(ea1, ea2, eb1, eb2)) {
          return true;
        }
      }
    }

    // Check complete containment
    if (this.pointInPolygon(polyA[0], polyB)) return true;
    if (this.pointInPolygon(polyB[0], polyA)) return true;

    return false;
  }

  /**
   * Checks if inner polygon is fully inside outer polygon.
   */
  static isPolygonContained(inner: Point2D[], outer: Point2D[]): boolean {
    if (!inner || !outer || inner.length < 3 || outer.length < 3) return false;

    for (const pt of inner) {
      if (!this.pointInPolygon(pt, outer)) {
        return false;
      }
    }

    const ni = inner.length;
    const no = outer.length;
    for (let i = 0; i < ni; i++) {
      const i1 = inner[i];
      const i2 = inner[(i + 1) % ni];
      for (let j = 0; j < no; j++) {
        const o1 = outer[j];
        const o2 = outer[(j + 1) % no];
        if (this.segmentsIntersect(i1, i2, o1, o2)) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Parses arbitrary polygon_coords format into Point2D array.
   */
  static parsePolygonCoords(coords: unknown): Point2D[] | null {
    if (!coords) return null;

    if (typeof coords === 'object' && coords !== null) {
      const obj = coords as Record<string, unknown>;
      if (Array.isArray(obj.polygon)) {
        return (obj.polygon as unknown[])
          .filter((p): p is number[] => Array.isArray(p) && p.length >= 2)
          .map((p) => [Number(p[0]), Number(p[1])]);
      }
      if (Array.isArray(obj.center) && typeof obj.width === 'number' && typeof obj.depth === 'number') {
        const center: Point2D = [Number(obj.center[0]), Number(obj.center[1])];
        const w = Number(obj.width);
        const d = Number(obj.depth);
        const rot = Number(obj.rotation || obj.rotation_deg || 0);
        return this.createRectanglePolygon(center, w, d, rot);
      }
      if (obj.type === 'Polygon' && Array.isArray(obj.coordinates)) {
        const ring = (obj.coordinates as unknown[][][])[0];
        if (Array.isArray(ring)) {
          return ring.map((p) => [Number(p[0]), Number(p[1])]);
        }
      }
    }

    if (Array.isArray(coords) && coords.length >= 3 && Array.isArray(coords[0])) {
      return (coords as unknown[][])
        .filter((p): p is number[] => Array.isArray(p) && p.length >= 2)
        .map((p) => [Number(p[0]), Number(p[1])]);
    }

    return null;
  }

  /**
   * Computes polygon footprint for a placed asset.
   */
  static getAssetPolygon(asset: PlacedAsset): Point2D[] {
    const atype = asset.type.toLowerCase();
    const dim = ASSET_DIMENSIONS[atype] || { width: 4.0, depth: 4.0, clearance: 1.0 };

    const px: number = (asset.position && asset.position[0] !== undefined) ? asset.position[0] : 0;
    const pz: number = (asset.position && asset.position.length > 2 && asset.position[2] !== undefined)
      ? asset.position[2]
      : (asset.position && asset.position[1] !== undefined ? asset.position[1] : 0);

    let rot = 0;
    if (typeof asset.rotation === 'number') {
      rot = asset.rotation;
    } else if (Array.isArray(asset.rotation) && asset.rotation.length > 1 && asset.rotation[1] !== undefined) {
      rot = (asset.rotation[1] * 180) / Math.PI;
    }

    const center: Point2D = [px, pz];
    return this.createRectanglePolygon(center, dim.width, dim.depth, rot);
  }

  /**
   * Validates full layout and returns structured errors & warnings.
   */
  static validateLayout(
    boundary: Point2D[] | null,
    plots: Plot[],
    placedAssets: PlacedAsset[]
  ): SpatialValidationResult {
    const errors: SpatialErrorItem[] = [];
    const warnings: string[] = [];

    const farmBoundary: Point2D[] =
      boundary || [
        [-75, -40],
        [70, -40],
        [70, 40],
        [-75, 40],
      ];

    // Parse plot polygons
    const parsedPlots: { id: string; name: string; poly: Point2D[]; plot: Plot }[] = [];
    for (let i = 0; i < plots.length; i++) {
      const p = plots[i];
      let poly = this.parsePolygonCoords(p.polygon_coords);
      if (!poly) {
        // Fallback default calculation from plot area
        const w = Math.max(4.5, Math.sqrt((p.area_acres || 1) * 12));
        const d = Math.max(4.0, ((p.area_acres || 1) * 12) / w);
        const col = i % 3;
        const row = Math.floor(i / 3);
        const cx = col * 8.5 - 8.5;
        const cz = row * 8.0 - 4.0;
        poly = this.createRectanglePolygon([cx, cz], w, d, p.rotation_deg || 0);
      }
      parsedPlots.push({ id: p.id, name: p.name, poly, plot: p });
    }

    // 1. Boundary containment for plots
    for (const { id, name, poly } of parsedPlots) {
      if (!this.isPolygonContained(poly, farmBoundary)) {
        errors.push({
          code: 'PLOT_OUT_OF_BOUNDS',
          message: `Field "${name}" extends outside the farm perimeter fence.`,
          entity_type: 'plot',
          entity_id: id,
        });
      }
    }

    // 2. Overlap detection between plots
    for (let i = 0; i < parsedPlots.length; i++) {
      const a = parsedPlots[i];
      for (let j = i + 1; j < parsedPlots.length; j++) {
        const b = parsedPlots[j];
        if (this.polygonsIntersect(a.poly, b.poly)) {
          errors.push({
            code: 'PLOT_OVERLAP',
            message: `Field "${a.name}" overlaps with Field "${b.name}". Cultivated plots must not intersect.`,
            entity_type: 'plot',
            entity_id: a.id,
            conflicting_entity_id: b.id,
          });
        }
      }
    }

    // 3. Asset collisions with fields & boundary
    for (const asset of placedAssets) {
      const assetPoly = this.getAssetPolygon(asset);
      const atype = asset.type.toLowerCase();
      const aname = asset.name || atype.replace('_', ' ');

      if (!this.isPolygonContained(assetPoly, farmBoundary)) {
        errors.push({
          code: 'ASSET_OUT_OF_BOUNDS',
          message: `${aname} is placed outside the farm boundary.`,
          entity_type: 'asset',
          entity_id: asset.id,
        });
      }

      for (const { id: plotId, name: plotName, poly: plotPoly, plot } of parsedPlots) {
        if (this.polygonsIntersect(assetPoly, plotPoly)) {
          const isOrchard = /orchard|agroforestry/i.test(plot.crop_type || '');
          const isTree = atype.includes('tree');

          if (isTree && isOrchard) {
            continue; // Allowed
          }

          if (isTree) {
            errors.push({
              code: 'TREE_FIELD_COLLISION',
              message: `${aname} cannot be planted inside cultivated field "${plotName}". (Allowed only in Orchard/Agroforestry fields).`,
              entity_type: 'asset',
              entity_id: asset.id,
              conflicting_entity_id: plotId,
            });
          } else if (
            atype.includes('house') ||
            atype.includes('shed') ||
            atype.includes('tank') ||
            atype.includes('borewell') ||
            atype.includes('pump') ||
            atype.includes('storage')
          ) {
            errors.push({
              code: 'BUILDING_FIELD_COLLISION',
              message: `Structure "${aname}" intersects cultivated field "${plotName}". Buildings require designated non-field land.`,
              entity_type: 'asset',
              entity_id: asset.id,
              conflicting_entity_id: plotId,
            });
          }
        }
      }
    }

    return {
      is_valid: errors.length === 0,
      errors,
      warnings,
    };
  }
}
