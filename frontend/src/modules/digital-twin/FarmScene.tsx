import React, { useState, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Plot, GrowthStage, CropGrowthPrediction, FarmWeatherResponse } from '../../types';
import { EnvironmentLighting } from './EnvironmentLighting';
import { Terrain } from './Terrain';
import { CropField } from './CropField';
import { FarmInfrastructure } from './FarmInfrastructure';
import { Vegetation } from './Vegetation';
import { RainEffect } from './RainEffect';
import { CameraControlsManager, CameraPreset } from './CameraControlsManager';
import {
  Compass,
  Eye,
  Maximize2,
  Minimize2,
  RotateCcw,
  Layers,
  Sprout,
  Droplets,
  Building2,
  TreePine,
  Tag,
  Crosshair,
} from 'lucide-react';

interface FarmSceneProps {
  plots: Plot[];
  selectedPlotId: string | null;
  onSelectPlot: (plot: Plot | null) => void;
  farmName?: string;
  isDemoMode?: boolean;
  timelineStageOverride?: GrowthStage | null;
  cropPredictions?: Record<string, CropGrowthPrediction>;
  weather?: FarmWeatherResponse | null;
}

export const FarmScene: React.FC<FarmSceneProps> = ({
  plots,
  selectedPlotId,
  onSelectPlot,
  farmName = 'AgriMind Digital Twin',
  isDemoMode = false,
  timelineStageOverride = null,
  cropPredictions = {},
  weather = null,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Weather-derived 3D environmental conditions
  const isRaining = useMemo(() => {
    if (!weather) return false;
    return (
      weather.current.precipitation_mm > 0.1 ||
      /rain|drizzle|shower|thunderstorm/i.test(weather.current.condition)
    );
  }, [weather]);

  // Camera presets state
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');

  // Layer visibility state
  const [showCrops, setShowCrops] = useState(true);
  const [showIrrigation, setShowIrrigation] = useState(true);
  const [showInfrastructure, setShowInfrastructure] = useState(true);
  const [showVegetation, setShowVegetation] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showLayersDropdown, setShowLayersDropdown] = useState(false);

  // Compute selected plot center for focus camera
  const selectedPlot = useMemo(() => {
    return plots.find((p) => p.id === selectedPlotId) || null;
  }, [plots, selectedPlotId]);

  const focusTarget = useMemo(() => {
    if (!selectedPlot) return null;
    const index = plots.findIndex((p) => p.id === selectedPlot.id);
    const rawCoords = selectedPlot.polygon_coords;

    if (Array.isArray(rawCoords) && rawCoords.length >= 3 && Array.isArray(rawCoords[0])) {
      const pts = rawCoords as number[][];
      let cx = 0;
      let cz = 0;
      pts.forEach((p) => {
        cx += p[0];
        cz += p[1];
      });
      return [cx / pts.length, 0, cz / pts.length] as [number, number, number];
    }

    const col = index % 3;
    const row = Math.floor(index / 3);
    return [col * 8.5 - 8.5, 0, row * 8.0 - 4.0] as [number, number, number];
  }, [selectedPlot, plots]);

  // Trigger camera focus when a plot is selected
  const handleSelectPlotWithCamera = (plot: Plot | null) => {
    onSelectPlot(plot);
    if (plot) {
      setCameraPreset('focus');
    }
  };

  // Toggle fullscreen
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => {
        console.error('Fullscreen error', err);
      });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch((err) => {
        console.error('Exit fullscreen error', err);
      });
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`w-full h-full min-h-[500px] rounded-2xl overflow-hidden border border-slate-200/90 shadow-lg relative bg-slate-900 ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none min-h-screen' : ''
      }`}
    >
      {/* 3D WebGL Canvas */}
      <Canvas
        shadows
        camera={{ position: [18, 18, 22], fov: 42 }}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      >
        {/* Dynamic Atmospheric Sky & Weather-Driven Lighting */}
        <EnvironmentLighting
          timeOfDay="goldenHour"
          weatherCondition={weather?.current.condition}
          precipitationMm={weather?.current.precipitation_mm}
        />

        {/* Real-Time Rain Particle System when live weather reports precipitation */}
        {isRaining && (
          <RainEffect windSpeedKmh={weather?.current.wind_speed_kmh || 12} />
        )}

        {/* Camera Director / Controller */}
        <CameraControlsManager
          preset={cameraPreset}
          focusTarget={focusTarget}
          onPresetApplied={() => {
            // Keep preset state for user visual cue
          }}
        />

        {/* Agricultural Terrain: Soil, Roads, Canal, Fence */}
        <Terrain
          showRoads={true}
          showIrrigation={showIrrigation}
          showFence={true}
        />

        {/* Real Farm Plots: Agricultural Soil & Instanced Crops */}
        {plots.map((plot, index) => (
          <CropField
            key={plot.id}
            plot={plot}
            index={index}
            isSelected={selectedPlotId === plot.id}
            onSelect={handleSelectPlotWithCamera}
            showCrops={showCrops}
            showLabels={showLabels}
            timelineStageOverride={timelineStageOverride}
            cropPrediction={cropPredictions[plot.id] || null}
            isWetSoil={isRaining}
          />
        ))}

        {/* Farm Infrastructure: Kisan Bhavan, Borewell Pump House, Tractor */}
        <FarmInfrastructure
          showStructures={showInfrastructure}
          showMachinery={showInfrastructure}
        />

        {/* Indian Farm Trees & Boundary Vegetation */}
        <Vegetation showVegetation={showVegetation} />
      </Canvas>

      {/* TOP LEFT: Farm Identity Overlay */}
      <div className="absolute top-4 left-4 bg-slate-900/85 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/10 text-white text-xs shadow-lg flex items-center gap-3 pointer-events-auto">
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isDemoMode ? 'bg-amber-400' : 'bg-emerald-400'
            } animate-pulse`}
          />
          <div>
            <div className="font-extrabold text-white text-xs tracking-tight flex items-center gap-1.5">
              <span>{farmName}</span>
              <span className="text-[10px] font-normal px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {plots.length} {plots.length === 1 ? 'Plot' : 'Plots'}
              </span>
            </div>
            <div className="text-[10px] text-slate-300">
              {isDemoMode ? 'Interactive Procedural Scene' : 'PostgreSQL Spatial Digital Twin'}
            </div>
          </div>
        </div>
      </div>

      {/* TOP RIGHT: Floating Viewport Controls Toolbar */}
      <div className="absolute top-4 right-4 flex items-center gap-2 pointer-events-auto">
        {/* Camera Preset Quick Buttons */}
        <div className="bg-slate-900/85 backdrop-blur-md p-1 rounded-xl border border-white/10 flex items-center gap-1 shadow-lg text-white">
          <button
            type="button"
            title="Overview 45° Perspective"
            onClick={() => setCameraPreset('overview')}
            className={`p-2 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
              cameraPreset === 'overview'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Overview</span>
          </button>

          <button
            type="button"
            title="Top-Down Satellite GIS View"
            onClick={() => setCameraPreset('top')}
            className={`p-2 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
              cameraPreset === 'top'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Top-Down</span>
          </button>

          <button
            type="button"
            title="Farmer Eye-Level Ground Perspective"
            onClick={() => setCameraPreset('eye')}
            className={`p-2 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
              cameraPreset === 'eye'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <span className="text-[11px]">🚜</span>
            <span className="hidden sm:inline text-[11px]">Eye-Level</span>
          </button>

          {selectedPlot && (
            <button
              type="button"
              title="Focus Camera on Selected Plot"
              onClick={() => setCameraPreset('focus')}
              className={`p-2 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
                cameraPreset === 'focus'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline text-[11px]">Focus</span>
            </button>
          )}

          <button
            type="button"
            title="Reset Camera"
            onClick={() => setCameraPreset('reset')}
            className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Layer Visibility Toggles Menu */}
        <div className="relative">
          <button
            type="button"
            title="Toggle Visual Layers"
            onClick={() => setShowLayersDropdown((prev) => !prev)}
            className={`p-2 rounded-xl border border-white/10 text-white shadow-lg flex items-center gap-1.5 transition-all ${
              showLayersDropdown ? 'bg-emerald-700 text-white' : 'bg-slate-900/85 hover:bg-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span className="hidden sm:inline text-xs font-semibold">Layers</span>
          </button>

          {showLayersDropdown && (
            <div className="absolute right-0 mt-2 w-48 bg-slate-900/95 backdrop-blur-md rounded-xl border border-white/15 p-2 shadow-xl z-20 text-xs text-white space-y-1">
              <div className="px-2 py-1 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                Display Layers
              </div>

              <button
                type="button"
                onClick={() => setShowCrops((v) => !v)}
                className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-white/10 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Sprout className="w-3.5 h-3.5 text-emerald-400" /> Crop Rows
                </span>
                <span className={`text-[10px] font-bold ${showCrops ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {showCrops ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowIrrigation((v) => !v)}
                className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-white/10 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Droplets className="w-3.5 h-3.5 text-sky-400" /> Irrigation Canal
                </span>
                <span className={`text-[10px] font-bold ${showIrrigation ? 'text-sky-400' : 'text-slate-500'}`}>
                  {showIrrigation ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowInfrastructure((v) => !v)}
                className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-white/10 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-amber-400" /> Buildings & Tractor
                </span>
                <span className={`text-[10px] font-bold ${showInfrastructure ? 'text-amber-400' : 'text-slate-500'}`}>
                  {showInfrastructure ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowVegetation((v) => !v)}
                className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-white/10 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <TreePine className="w-3.5 h-3.5 text-green-400" /> Boundary Trees
                </span>
                <span className={`text-[10px] font-bold ${showVegetation ? 'text-green-400' : 'text-slate-500'}`}>
                  {showVegetation ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className="w-full px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-white/10 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-yellow-400" /> Plot Badges
                </span>
                <span className={`text-[10px] font-bold ${showLabels ? 'text-yellow-400' : 'text-slate-500'}`}>
                  {showLabels ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Fullscreen Button */}
        <button
          type="button"
          title={isFullscreen ? 'Exit Fullscreen' : 'View Fullscreen'}
          onClick={toggleFullscreen}
          className="p-2 bg-slate-900/85 hover:bg-slate-900 rounded-xl border border-white/10 text-white shadow-lg transition-colors"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* BOTTOM LEFT: Interaction Helper */}
      <div className="absolute bottom-4 left-4 bg-slate-900/80 backdrop-blur-md px-3.5 py-1.5 rounded-lg border border-white/10 text-[10px] text-slate-300 shadow-md pointer-events-none hidden sm:flex items-center gap-3">
        <span>Click plot to inspect</span>
        <span>•</span>
        <span>Left Click + Drag to rotate</span>
        <span>•</span>
        <span>Right Click + Drag to pan</span>
        <span>•</span>
        <span>Scroll to zoom</span>
      </div>

      {/* BOTTOM RIGHT: High Performance Engine Tag */}
      <div className="absolute bottom-4 right-4 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10 text-[10px] font-medium text-slate-300 shadow-md pointer-events-none flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        <span>Three.js WebGL InstancedMesh Engine</span>
      </div>
    </div>
  );
};
