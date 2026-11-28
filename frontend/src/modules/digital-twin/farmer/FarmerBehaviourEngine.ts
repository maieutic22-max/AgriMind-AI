/**
 * AgriMind AI — Farmer Behaviour Engine
 * Intelligent task-based activity selection based on real farm state:
 * local time, crop growth stage, irrigation alerts, weather, and equipment rentals.
 */

import * as THREE from 'three';
import { ActiveEquipmentItem, FarmWeatherResponse, FieldIrrigationRecommendation, Plot } from '../../../types';
import { Point2D, NavigationEngine } from '../navigation/NavigationEngine';

export type FarmerActivityType =
  | 'WALK'
  | 'IDLE'
  | 'REST'
  | 'INSPECT'
  | 'WEED'
  | 'OPERATE_VALVE'
  | 'SPRAY'
  | 'SOW'
  | 'HARVEST'
  | 'DRIVE_TRACTOR';

export interface FarmerState {
  currentActivity: FarmerActivityType;
  position: THREE.Vector3;
  heading: number; // yaw angle in radians
  isIndoors: boolean;
  activityLabel: string;
  targetLocation: Point2D;
  path: Point2D[];
  pathIndex: number;
  activityTimer: number;
  activityDuration: number;
}

export class FarmerBehaviourEngine {
  private navEngine: NavigationEngine;
  private state: FarmerState;
  private farmhousePos: Point2D = [-52.0, -5.8];
  private borewellPos: Point2D = [45.0, -12.0];
  private equipmentBayPos: Point2D = [44.0, 8.0];

  private plannedActivity: FarmerActivityType = 'IDLE';

  constructor(navEngine: NavigationEngine) {
    this.navEngine = navEngine;
    this.state = {
      currentActivity: 'IDLE',
      position: new THREE.Vector3(-52.0, 0, -5.8),
      heading: 0,
      isIndoors: false,
      activityLabel: 'Standing outside Kisan Bhavan',
      targetLocation: [-52.0, -5.8],
      path: [],
      pathIndex: 0,
      activityTimer: 0,
      activityDuration: 8.0,
    };
  }

  getState(): FarmerState {
    return this.state;
  }

  /**
   * Main behavior loop called per frame.
   */
  update(
    dt: number,
    currentHour: number,
    weather: FarmWeatherResponse | null,
    plots: Plot[],
    activeEquipment: ActiveEquipmentItem[],
    irrigationRecs: Record<string, FieldIrrigationRecommendation>
  ): void {
    const isRaining =
      weather &&
      (weather.current.precipitation_mm > 0.4 ||
        /rain|thunderstorm/i.test(weather.current.condition));

    // 1. Night Time (8:00 PM to 5:30 AM) -> Resting inside farmhouse
    if (currentHour >= 20.0 || currentHour < 5.5) {
      if (!this.state.isIndoors) {
        this.navigateTo(this.farmhousePos, 'REST', 'Resting inside Kisan Bhavan for the night', 100);
      }
      this.state.currentActivity = 'REST';
      this.state.isIndoors = true;
      this.state.activityLabel = 'Asleep inside Kisan Bhavan';
      return;
    }

    // 2. Heavy Rainfall Override -> Take shelter
    if (isRaining) {
      if (this.state.currentActivity !== 'REST') {
        this.navigateTo(this.farmhousePos, 'REST', 'Taking shelter from rainfall under verandah', 30);
      }
      this.state.activityLabel = 'Sheltering from rain under Kisan Bhavan verandah';
      this.advanceMovement(dt);
      return;
    }

    // Farmer is outdoors during daylight
    this.state.isIndoors = false;

    // 3. If currently navigating along path, advance movement
    if (this.state.path.length > 0 && this.state.pathIndex < this.state.path.length) {
      this.advanceMovement(dt);
      return;
    }

    // 4. If currently performing an in-situ agricultural task, decrement timer
    this.state.activityTimer += dt;
    if (this.state.activityTimer < this.state.activityDuration) {
      return; // Continue ongoing activity
    }

    // 5. Select next meaningful agricultural mission!
    this.selectNextTask(currentHour, plots, activeEquipment, irrigationRecs);
  }

  private selectNextTask(
    currentHour: number,
    plots: Plot[],
    activeEquipment: ActiveEquipmentItem[],
    irrigationRecs: Record<string, FieldIrrigationRecommendation>
  ): void {
    this.state.activityTimer = 0;

    // Priority A: Urgent Irrigation Alert -> Check & operate borewell pump
    const urgentFieldId = Object.keys(irrigationRecs).find(
      (id) => irrigationRecs[id].urgency === 'CRITICAL' || irrigationRecs[id].urgency === 'MODERATE'
    );
    if (urgentFieldId) {
      const urgentPlot = plots.find((p) => p.id === urgentFieldId);
      this.navigateTo(
        this.borewellPos,
        'OPERATE_VALVE',
        `Operating borewell valve for ${urgentPlot?.name || 'crop field'}`,
        12.0
      );
      return;
    }

    // Priority B: Midday Rest (12:30 PM - 1:45 PM) -> Resting under verandah
    if (currentHour >= 12.5 && currentHour < 13.75) {
      this.navigateTo(
        [-52.0, -5.5],
        'REST',
        'Midday meal & resting under verandah shade',
        15.0
      );
      return;
    }

    // Priority C: Active Rented Equipment Available -> Operate farm machinery
    if (activeEquipment.length > 0 && currentHour >= 14.0 && currentHour <= 17.5) {
      const equip = activeEquipment[0];
      this.navigateTo(
        this.equipmentBayPos,
        'DRIVE_TRACTOR',
        `Operating rented ${equip.name} implement in field`,
        20.0
      );
      return;
    }

    // Priority D: Field-specific Crop Activity
    if (plots.length > 0) {
      // Pick a field based on time of day rotation
      const fieldIdx = Math.floor((currentHour * 2) % plots.length);
      const targetPlot = plots[fieldIdx];

      // Extract field centroid
      let targetX = 0;
      let targetZ = 0;
      if (Array.isArray(targetPlot.polygon_coords) && targetPlot.polygon_coords.length >= 3) {
        const pts = targetPlot.polygon_coords as number[][];
        targetX = pts.reduce((sum, p) => sum + p[0], 0) / pts.length;
        targetZ = pts.reduce((sum, p) => sum + p[1], 0) / pts.length;
      } else {
        const col = fieldIdx % 3;
        const row = Math.floor(fieldIdx / 3);
        targetX = col * 8.5 - 8.5;
        targetZ = row * 8.0 - 4.0;
      }

      const crop = (targetPlot.crop_type || 'Maize').toLowerCase();
      if (crop.includes('tomato')) {
        this.navigateTo(
          [targetX, targetZ],
          'HARVEST',
          `Harvesting ripe tomatoes in ${targetPlot.name}`,
          14.0
        );
      } else if (crop.includes('cotton')) {
        this.navigateTo(
          [targetX, targetZ],
          'INSPECT',
          `Inspecting cotton bolls and canopy in ${targetPlot.name}`,
          12.0
        );
      } else if (crop.includes('wheat') || crop.includes('rice')) {
        this.navigateTo(
          [targetX, targetZ],
          'WEED',
          `Weeding between crop rows in ${targetPlot.name}`,
          16.0
        );
      } else {
        this.navigateTo(
          [targetX, targetZ],
          'SPRAY',
          `Applying organic bio-fertilizer spray in ${targetPlot.name}`,
          14.0
        );
      }
      return;
    }

    // Default Fallback: Walk to farm central road and observe
    this.navigateTo([0, 0], 'IDLE', 'Observing farm plots and crop canopy', 10.0);
  }

  private navigateTo(
    dest: Point2D,
    activityUponArrival: FarmerActivityType,
    labelUponArrival: string,
    duration: number
  ): void {
    const start: Point2D = [this.state.position.x, this.state.position.z];
    const path = this.navEngine.findPath(start, dest);

    this.state.path = path;
    this.state.pathIndex = 0;
    this.state.targetLocation = dest;
    this.state.currentActivity = 'WALK';
    this.plannedActivity = activityUponArrival;
    this.state.activityLabel = `Walking to ${labelUponArrival.toLowerCase()}`;
    this.state.activityDuration = duration;
    this.state.activityTimer = 0;
  }

  private advanceMovement(dt: number): void {
    if (this.state.pathIndex >= this.state.path.length) {
      this.state.currentActivity = 'INSPECT';
      return;
    }

    const targetPoint = this.state.path[this.state.pathIndex];
    const targetVec = new THREE.Vector3(targetPoint[0], 0, targetPoint[1]);
    const dir = new THREE.Vector3().subVectors(targetVec, this.state.position);
    dir.y = 0;
    const dist = dir.length();

    const walkSpeed = 2.4; // 2.4 meters/sec walking pace
    const stepDist = walkSpeed * dt;

    if (dist <= stepDist) {
      // Reached waypoint
      this.state.position.x = targetVec.x;
      this.state.position.z = targetVec.z;
      this.state.pathIndex++;

      if (this.state.pathIndex >= this.state.path.length) {
        // Reached final destination! Transition to planned activity
        this.state.path = [];
        this.state.currentActivity = this.plannedActivity;
      }
    } else {
      dir.normalize();
      this.state.position.addScaledVector(dir, stepDist);
      // Smoothly rotate heading towards movement vector
      const targetHeading = Math.atan2(dir.x, dir.z);
      this.state.heading = THREE.MathUtils.lerp(this.state.heading, targetHeading, dt * 6.0);
    }
  }
}
