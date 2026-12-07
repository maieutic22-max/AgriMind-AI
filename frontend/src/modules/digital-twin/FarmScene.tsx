import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  Plot,
  GrowthStage,
  CropGrowthPrediction,
  FarmWeatherResponse,
  FieldIrrigationRecommendation,
  ActiveEquipmentItem,
  PlacedAsset,
  SpatialValidationResult,
  Farm,
} from '../../types';
import { EnvironmentLighting } from './EnvironmentLighting';
import { Terrain } from './Terrain';
import { CropField } from './CropField';
import { Vegetation } from './Vegetation';
import { RainEffect } from './RainEffect';
import { FarmerCharacter } from './FarmerCharacter';
import { CameraControlsManager, CameraPreset } from './CameraControlsManager';
import { PlacedAssetsRenderer } from './editor/PlacedAssetsRenderer';
import { FarmLayoutEditor } from './editor/FarmLayoutEditor';
import { CropInspectionPanel } from './crops/CropInspectionPanel';
import { NavigationEngine } from './navigation/NavigationEngine';
import { FarmerBehaviourEngine, FarmerState } from './farmer/FarmerBehaviourEngine';
import { SpatialValidationEngine } from './spatial/SpatialValidationEngine';
import { farmApi } from '../../services/api';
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
  Sun,
  Moon,
  Clock,
  UserCheck,
  Grid,
  Tractor,
  CheckCircle2,
  Sparkles,
  Sliders,
} from 'lucide-react';

export type LightingMode = 'live' | 'daylight' | 'enhanced_night' | 'custom';

interface FarmSceneProps {
  plots: Plot[];
  selectedPlotId: string | null;
  onSelectPlot: (plot: Plot | null) => void;
  farmName?: string;
  farmId?: string;
  currentFarm?: Farm | null;
  isDemoMode?: boolean;
  timelineStageOverride?: GrowthStage | null;
  cropPredictions?: Record<string, CropGrowthPrediction>;
  irrigationRecommendations?: Record<string, FieldIrrigationRecommendation>;
  activeEquipment?: ActiveEquipmentItem[];
  weather?: FarmWeatherResponse | null;
  onPlotsUpdated?: (plots: Plot[]) => void;
}

export const FarmScene: React.FC<FarmSceneProps> = ({
  plots: initialPlots,
  selectedPlotId,
  onSelectPlot,
  farmName = 'AgriMind Digital Twin',
  farmId,
  currentFarm = null,
  isDemoMode: _isDemoMode = false,
  timelineStageOverride = null,
  cropPredictions = {},
  irrigationRecommendations = {},
  activeEquipment = [],
  weather = null,
  onPlotsUpdated,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Editable Plots state
  const [plots, setPlots] = useState<Plot[]>(initialPlots);
  useEffect(() => {
    setPlots(initialPlots);
  }, [initialPlots]);

  // Placed Assets state
  const [placedAssets, setPlacedAssets] = useState<PlacedAsset[]>(() => {
    const defaultAssets: PlacedAsset[] = [
      {
        id: 'farmhouse_main',
        type: 'farmhouse',
        name: 'Kisan Bhavan',
        position: [-52, 0, -10],
        rotation: 0,
        scale: 1,
      },
      {
        id: 'equipment_shed_1',
        type: 'equipment_shed',
        name: 'Machinery Shed',
        position: [47, 0, 14],
        rotation: 0,
        scale: 1,
      },
      {
        id: 'water_tank_main',
        type: 'water_tank',
        name: 'Elevated Water Tank',
        position: [47, 0, -25],
        rotation: 0,
        scale: 1,
      },
      {
        id: 'borewell_pump_1',
        type: 'borewell',
        name: 'Borewell Pumphouse',
        position: [47, 0, -14],
        rotation: 90,
        scale: 1,
      },
    ];

    if (currentFarm?.layout_config && typeof currentFarm.layout_config === 'object') {
      const cfg = currentFarm.layout_config as Record<string, unknown>;
      if (Array.isArray(cfg.placed_assets) && cfg.placed_assets.length > 0) {
        return cfg.placed_assets as PlacedAsset[];
      }
    }
    return defaultAssets;
  });

  // Selected Placed Asset
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  // Mode: Live Digital Twin Mode vs Farm Layout Editor Mode
  const queryParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialEditor = queryParams ? queryParams.get('editor') === 'true' : false;
  const initialPreset = (queryParams?.get('view') as CameraPreset) || (initialEditor ? 'top' : 'overview');

  const [isEditorMode, setIsEditorMode] = useState(initialEditor);
  const [isSavingLayout, setIsSavingLayout] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  // Graphics Quality Preset: 0=Low, 1=Medium, 2=High
  const graphicsQuality = 1;

  // Camera preset
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(initialPreset);

  // Groundnut underground subsoil toggle
  const [showUndergroundPods, setShowUndergroundPods] = useState(false);

  // Layer visibility toggles
  const [showCrops, setShowCrops] = useState(true);
  const [showIrrigation, setShowIrrigation] = useState(true);
  const [showInfrastructure, setShowInfrastructure] = useState(true);
  const [showVegetation, setShowVegetation] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showFarmer, setShowFarmer] = useState(true);
  const [showLayersDropdown, setShowLayersDropdown] = useState(false);

  // Lighting Mode: 'live' | 'daylight' | 'enhanced_night' | 'custom'
  const [lightingMode, setLightingMode] = useState<LightingMode>(() => {
    const saved = localStorage.getItem('agrimind_lighting_mode');
    if (saved === 'live' || saved === 'daylight' || saved === 'enhanced_night' || saved === 'custom') {
      return saved;
    }
    return 'live';
  });

  // Scene Brightness: 50% to 200% (default 100%)
  const [brightnessPct, setBrightnessPct] = useState<number>(() => {
    const saved = localStorage.getItem('agrimind_brightness');
    const val = saved ? parseInt(saved, 10) : 100;
    return isNaN(val) ? 100 : Math.min(200, Math.max(50, val));
  });

  const brightnessMultiplier = brightnessPct / 100;

  // Persist visual preferences
  useEffect(() => {
    localStorage.setItem('agrimind_lighting_mode', lightingMode);
  }, [lightingMode]);

  useEffect(() => {
    localStorage.setItem('agrimind_brightness', brightnessPct.toString());
  }, [brightnessPct]);

  // Keep track of user's previous lighting mode before entering Editor
  const prevLightingModeRef = useRef<LightingMode>('live');

  // Custom Hour for simulation
  const [customHour, setCustomHour] = useState<number>(() => {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  });

  // Live real-world local farm hour
  const [liveLocalHour, setLiveLocalHour] = useState<number>(() => {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  });

  const [showLightingDropdown, setShowLightingDropdown] = useState(false);

  // Periodic update of real local time
  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setLiveLocalHour(d.getHours() + d.getMinutes() / 60);
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // Effective simulation hour (controls biological growth and farmer autonomous schedule)
  // CRITICAL REQUIREMENT 6: Changing visual lighting mode (Daylight / Enhanced Night)
  // DOES NOT alter the farmer's schedule; only explicit 'custom' simulation time changes it.
  const simulationHour = lightingMode === 'custom' ? customHour : liveLocalHour;

  // Effective visual lighting hour (determines sun position, sky color, shadows)
  const visualLightingHour = useMemo(() => {
    if (lightingMode === 'daylight') {
      return 12.0; // High noon clear sunlight
    }
    if (lightingMode === 'enhanced_night') {
      // If real time is night, keep it; otherwise set to 22.0 (10 PM) night
      return (liveLocalHour < 5.5 || liveLocalHour > 19.5) ? liveLocalHour : 22.0;
    }
    if (lightingMode === 'custom') {
      return customHour;
    }
    return liveLocalHour;
  }, [lightingMode, customHour, liveLocalHour]);

  const isVisualNight = visualLightingHour < 5.5 || visualLightingHour > 19.5;
  const isEnhancedNight = lightingMode === 'enhanced_night';

  const formattedDisplayHour = useMemo(() => {
    const h = Math.floor(visualLightingHour);
    const m = Math.floor((visualLightingHour - h) * 60);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const displayH = h % 12 === 0 ? 12 : h % 12;
    const displayM = m < 10 ? `0${m}` : m;
    return `${displayH}:${displayM} ${ampm}`;
  }, [visualLightingHour]);

  // Weather-derived precipitation
  const isRaining = useMemo(() => {
    if (!weather) return false;
    return (
      weather.current.precipitation_mm > 0.1 ||
      /rain|drizzle|shower|thunderstorm/i.test(weather.current.condition)
    );
  }, [weather]);

  // Live spatial validation
  const validationResult = useMemo<SpatialValidationResult>(() => {
    return SpatialValidationEngine.validateLayout(null, plots, placedAssets);
  }, [plots, placedAssets]);

  // Navigation & Farmer Behaviour Engine
  const navEngine = useMemo(() => new NavigationEngine(1.0), []);
  useEffect(() => {
    navEngine.buildNavigationGrid(plots, placedAssets);
  }, [plots, placedAssets, navEngine]);

  const behaviourEngine = useMemo(() => new FarmerBehaviourEngine(navEngine), [navEngine]);
  const [farmerState, setFarmerState] = useState<FarmerState>(() => behaviourEngine.getState());

  // Tick behaviour loop using actual simulationHour
  useEffect(() => {
    const interval = setInterval(() => {
      behaviourEngine.update(
        0.1,
        simulationHour,
        weather,
        plots,
        activeEquipment,
        irrigationRecommendations
      );
      setFarmerState({ ...behaviourEngine.getState() });
    }, 100);
    return () => clearInterval(interval);
  }, [behaviourEngine, simulationHour, weather, plots, activeEquipment, irrigationRecommendations]);

  // Selected plot
  const selectedPlot = useMemo(() => {
    return plots.find((p) => p.id === selectedPlotId) || null;
  }, [plots, selectedPlotId]);

  // Focus coordinates for camera
  const focusTarget = useMemo(() => {
    if (!selectedPlot) return null;
    const rawCoords = selectedPlot.polygon_coords;
    if (Array.isArray(rawCoords) && rawCoords.length >= 3 && Array.isArray(rawCoords[0])) {
      const pts = rawCoords as number[][];
      const cx = pts.reduce((sum, p) => sum + p[0], 0) / pts.length;
      const cz = pts.reduce((sum, p) => sum + p[1], 0) / pts.length;
      return [cx, 0, cz] as [number, number, number];
    }
    const idx = plots.findIndex((p) => p.id === selectedPlot.id);
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return [col * 8.5 - 8.5, 0, row * 8.0 - 4.0] as [number, number, number];
  }, [selectedPlot, plots]);

  // Tractor position for tractor camera follow
  const tractorPos = useMemo(() => {
    return new THREE.Vector3(42.0, 0, 7.0);
  }, []);

  // Save layout to PostgreSQL
  const handleSaveLayout = async () => {
    if (!farmId) return;
    setIsSavingLayout(true);
    try {
      await farmApi.updateFarmLayout(farmId, {
        plots: plots.map((p) => ({
          id: p.id,
          name: p.name,
          polygon_coords: p.polygon_coords,
          rotation_deg: p.rotation_deg ?? 0,
          row_spacing_m: p.row_spacing_m ?? 0.75,
          row_direction_deg: p.row_direction_deg ?? 0,
          irrigation_type: p.irrigation_type ?? undefined,
        })),
        placed_assets: placedAssets,
      });
      setSaveSuccessNotice(true);
      setTimeout(() => setSaveSuccessNotice(false), 4000);
    } catch (err) {
      console.error('Failed to save farm layout:', err);
    } finally {
      setIsSavingLayout(false);
    }
  };

  // Reset layout to default
  const handleResetLayout = async () => {
    if (!farmId) return;
    try {
      const res = await farmApi.resetFarmLayout(farmId);
      setPlacedAssets(res.placed_assets);
      if (res.plots && res.plots.length > 0) {
        setPlots(res.plots);
        if (onPlotsUpdated) onPlotsUpdated(res.plots);
      }
      setSaveSuccessNotice(true);
      setTimeout(() => setSaveSuccessNotice(false), 3000);
    } catch (err) {
      console.error('Failed to reset layout:', err);
    }
  };

  // Auto-arrange fields into collision-free layout
  const handleAutoArrangeLayout = async () => {
    if (!farmId) return;
    try {
      const res = await farmApi.regenerateFarmLayout(farmId);
      setPlacedAssets(res.placed_assets);
      if (res.plots && res.plots.length > 0) {
        setPlots(res.plots);
        if (onPlotsUpdated) onPlotsUpdated(res.plots);
      }
      setSaveSuccessNotice(true);
      setTimeout(() => setSaveSuccessNotice(false), 3000);
    } catch (err) {
      console.error('Failed to auto-arrange layout:', err);
    }
  };

  // Toggle Farm Editor Mode with Automatic Lighting Synchronization
  const handleToggleEditorMode = () => {
    if (!isEditorMode) {
      // Entering Editor: save mode and automatically switch to daylight inspection
      prevLightingModeRef.current = lightingMode;
      setLightingMode('daylight');
      setIsEditorMode(true);
      setCameraPreset('top');
    } else {
      // Exiting Editor: restore previous lighting mode
      setLightingMode(prevLightingModeRef.current || 'live');
      setIsEditorMode(false);
      setCameraPreset('overview');
    }
  };

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => console.error(err));
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch((err) => console.error(err));
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full rounded-2xl overflow-hidden border border-slate-700/60 shadow-2xl bg-slate-950 transition-all ${isFullscreen ? 'h-screen w-screen fixed inset-0 z-50 rounded-none' : 'h-[640px]'
        }`}
    >
      {/* 3D WebGL Canvas */}
      <Canvas
        shadows
        camera={{ position: [0, 48, 70], fov: 42, near: 0.1, far: 3500 }}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        gl={{
          antialias: graphicsQuality > 0,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: brightnessMultiplier * (isVisualNight ? 1.25 : 1.0),
        }}
      >
        {/* Dynamic Solar Lighting & Weather Engine with Enhanced Night Support */}
        <EnvironmentLighting
          hour={visualLightingHour}
          latitude={currentFarm?.latitude || 15.46}
          longitude={currentFarm?.longitude || 75.01}
          weather={weather}
          graphicsQuality={graphicsQuality}
          isEnhancedNight={isEnhancedNight}
          brightnessMultiplier={brightnessMultiplier}
        />

        {/* Rain Particles during live precipitation */}
        {isRaining && <RainEffect windSpeedKmh={weather?.current.wind_speed_kmh || 12} />}

        {/* Multi-Mode Camera Controller */}
        <CameraControlsManager
          preset={cameraPreset}
          focusTarget={focusTarget}
          farmerPosition={farmerState.position}
          tractorPosition={tractorPos}
          onPresetApplied={() => { }}
        />

        {/* Agricultural Terrain Surface, Dirt Roads, Perimeter Fence */}
        <Terrain
          showRoads={true}
          showIrrigation={showIrrigation}
          showFence={true}
          isWet={isRaining}
        />

        {/* Real Farm Plots: Instanced Biological Crops & Soil Beds */}
        {plots.map((plot, index) => (
          <CropField
            key={plot.id}
            plot={plot}
            index={index}
            isSelected={selectedPlotId === plot.id}
            onSelect={(p) => {
              onSelectPlot(p);
              setSelectedAssetId(null);
            }}
            showCrops={showCrops}
            showLabels={showLabels}
            showIrrigationPipes={showIrrigation}
            timelineStageOverride={timelineStageOverride}
            cropPrediction={cropPredictions[plot.id] || null}
            irrigationRecommendation={irrigationRecommendations[plot.id] || null}
            isWetSoil={isRaining}
            showUndergroundPods={showUndergroundPods}
          />
        ))}

        {/* Placed Infrastructure Assets with Attached Functional Lighting */}
        {showInfrastructure && (
          <PlacedAssetsRenderer
            assets={placedAssets}
            selectedAssetId={selectedAssetId}
            onSelectAsset={(a) => {
              setSelectedAssetId(a.id);
              onSelectPlot(null);
            }}
            isEditorMode={isEditorMode}
            isValidPlacement={validationResult.is_valid}
            activeHour={visualLightingHour}
            isNight={isVisualNight}
            isEnhancedNight={isEnhancedNight}
            brightnessMultiplier={brightnessMultiplier}
          />
        )}

        {/* Mahindra Farm Tractor Rig with Operating Headlights at Night */}
        <FarmTractorRig
          position={[42.0, 0, 7.0]}
          isNight={isVisualNight}
          isEnhancedNight={isEnhancedNight}
          brightnessMultiplier={brightnessMultiplier}
          activeEquipment={activeEquipment}
        />

        {/* Realistic Indian Farmer Character with Skeletal Animations */}
        {showFarmer && (
          <FarmerCharacter
            farmerState={farmerState}
            onSelectFarmer={() => setCameraPreset('farmer')}
          />
        )}

        {/* Boundary Trees and Distant Foliage */}
        <Vegetation showVegetation={showVegetation} />
      </Canvas>

      {/* TOP LEFT: Farm Identity & Active Mode Badge */}
      <div className="absolute top-4 left-4 bg-slate-900/85 backdrop-blur-md px-4 py-2.5 rounded-xl border border-white/10 text-white text-xs shadow-lg flex items-center gap-3 pointer-events-auto">
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full ${isEditorMode ? 'bg-amber-400' : 'bg-emerald-400'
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
              {isEditorMode ? 'Interactive Farm Layout Editor' : 'PostgreSQL 3D Digital Twin'}
            </div>
          </div>
        </div>
      </div>

      {/* TOP RIGHT: Floating Viewport Toolbar */}
      <div className="absolute top-4 right-4 flex items-center gap-2 pointer-events-auto">
        {/* Prominent Return to Live Button (Visible when in any non-live lighting mode) */}
        {lightingMode !== 'live' && (
          <button
            type="button"
            title="Return to real-time live farm lighting"
            onClick={() => setLightingMode('live')}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg border border-emerald-400 transition-all animate-pulse"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Return to Live</span>
          </button>
        )}

        {/* Farm Editor Mode Toggle Button */}
        <button
          type="button"
          onClick={handleToggleEditorMode}
          className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 shadow-lg transition-all ${isEditorMode
            ? 'bg-amber-600 border-amber-400 text-white ring-2 ring-amber-500/30'
            : 'bg-slate-900/85 hover:bg-slate-900 border-white/10 text-slate-200'
            }`}
        >
          <Grid className="w-3.5 h-3.5" />
          <span>{isEditorMode ? 'Exit Editor' : 'Farm Editor'}</span>
        </button>

        {/* Lighting Mode & Brightness Dropdown Pill */}
        <div className="relative">
          <button
            type="button"
            title="Lighting Mode & Scene Brightness Controls"
            onClick={() => setShowLightingDropdown((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl border border-white/10 text-xs font-semibold flex items-center gap-1.5 shadow-lg transition-all ${lightingMode === 'daylight'
              ? 'bg-amber-600/90 text-amber-100 border-amber-400/50'
              : lightingMode === 'enhanced_night'
                ? 'bg-indigo-900/90 text-indigo-200 border-indigo-400/50'
                : lightingMode === 'custom'
                  ? 'bg-purple-900/90 text-purple-200 border-purple-400/50'
                  : isVisualNight
                    ? 'bg-slate-900/85 text-indigo-300 hover:bg-slate-900'
                    : 'bg-slate-900/85 text-amber-300 hover:bg-slate-900'
              }`}
          >
            {lightingMode === 'daylight' ? (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            ) : lightingMode === 'enhanced_night' ? (
              <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
            ) : lightingMode === 'custom' ? (
              <Sliders className="w-3.5 h-3.5 text-purple-300" />
            ) : isVisualNight ? (
              <Moon className="w-3.5 h-3.5 text-indigo-300" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span className="text-[11px]">
              {lightingMode === 'daylight'
                ? 'Daylight'
                : lightingMode === 'enhanced_night'
                  ? 'Night+'
                  : lightingMode === 'custom'
                    ? 'Simulated'
                    : formattedDisplayHour}
            </span>
            <span className="text-[9px] px-1 py-0.2 rounded font-bold uppercase tracking-wider bg-white/15">
              {lightingMode === 'live' ? 'LIVE' : lightingMode === 'daylight' ? 'INSPECT' : lightingMode === 'enhanced_night' ? 'ENHANCED' : 'SIM'}
            </span>
          </button>

          {showLightingDropdown && (
            <div className="absolute right-0 mt-2 w-72 bg-slate-900/95 backdrop-blur-md rounded-xl border border-white/15 p-3.5 shadow-2xl z-30 text-xs text-white space-y-3">
              {/* Header */}
              <div className="flex items-center justify-between pb-2 border-b border-white/10 text-slate-300">
                <span className="font-bold text-[11px] flex items-center gap-1.5 text-emerald-400">
                  <Sun className="w-3.5 h-3.5" /> Lighting & Visibility Mode
                </span>
                <span className="text-[10px] text-slate-400">{formattedDisplayHour}</span>
              </div>

              {/* 4 Lighting Mode Selector Buttons */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setLightingMode('live');
                    setShowLightingDropdown(false);
                  }}
                  className={`p-2 rounded-lg text-left transition-all flex flex-col gap-0.5 border ${lightingMode === 'live'
                    ? 'bg-emerald-600/90 border-emerald-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-[11px]">
                    <Clock className="w-3 h-3 text-emerald-300" />
                    <span>Live Lighting</span>
                  </div>
                  <span className="text-[9px] text-slate-300 leading-tight">
                    Real local time & weather
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLightingMode('daylight');
                    setShowLightingDropdown(false);
                  }}
                  className={`p-2 rounded-lg text-left transition-all flex flex-col gap-0.5 border ${lightingMode === 'daylight'
                    ? 'bg-amber-600/90 border-amber-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-[11px]">
                    <Sun className="w-3 h-3 text-amber-300" />
                    <span>Daylight Inspect</span>
                  </div>
                  <span className="text-[9px] text-slate-300 leading-tight">
                    Full sun; schedule unchanged
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLightingMode('enhanced_night');
                    setShowLightingDropdown(false);
                  }}
                  className={`p-2 rounded-lg text-left transition-all flex flex-col gap-0.5 border ${lightingMode === 'enhanced_night'
                    ? 'bg-indigo-700/90 border-indigo-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-[11px]">
                    <Sparkles className="w-3 h-3 text-indigo-300" />
                    <span>Enhanced Night</span>
                  </div>
                  <span className="text-[9px] text-slate-300 leading-tight">
                    Moonlight & soft ambient boost
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLightingMode('custom');
                  }}
                  className={`p-2 rounded-lg text-left transition-all flex flex-col gap-0.5 border ${lightingMode === 'custom'
                    ? 'bg-purple-700/90 border-purple-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-[11px]">
                    <Sliders className="w-3 h-3 text-purple-300" />
                    <span>Custom Sim</span>
                  </div>
                  <span className="text-[9px] text-slate-300 leading-tight">
                    Scrub 24h day/night
                  </span>
                </button>
              </div>

              {/* Brightness Slider (50% to 200%) */}
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-200">Scene Brightness</span>
                  <span className="font-mono text-emerald-400 font-bold">{brightnessPct}%</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="200"
                  step="5"
                  value={brightnessPct}
                  onChange={(e) => setBrightnessPct(parseInt(e.target.value, 10))}
                  className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
                />
                <div className="flex items-center justify-between text-[9px] text-slate-400">
                  <button
                    type="button"
                    onClick={() => setBrightnessPct(50)}
                    className="hover:text-white px-1 py-0.5 rounded bg-white/5"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrightnessPct(100)}
                    className="hover:text-white px-1 py-0.5 rounded bg-white/5 text-emerald-300"
                  >
                    100% (Default)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrightnessPct(150)}
                    className="hover:text-white px-1 py-0.5 rounded bg-white/5"
                  >
                    150%
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrightnessPct(200)}
                    className="hover:text-white px-1 py-0.5 rounded bg-white/5"
                  >
                    200%
                  </button>
                </div>
              </div>

              {/* Custom Simulation Time Controls (Visible if mode === 'custom') */}
              {lightingMode === 'custom' && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-purple-300">Simulated Hour</span>
                    <span className="font-mono text-amber-300">{formattedDisplayHour}</span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="24"
                    step="0.25"
                    value={customHour}
                    onChange={(e) => setCustomHour(parseFloat(e.target.value))}
                    className="w-full accent-purple-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
                  />

                  <div className="grid grid-cols-4 gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setCustomHour(6.5)}
                      className={`py-1 rounded font-medium transition-colors ${customHour >= 6 && customHour < 8
                        ? 'bg-amber-600 text-white'
                        : 'bg-white/10 hover:bg-white/20'
                        }`}
                    >
                      Dawn
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomHour(12.0)}
                      className={`py-1 rounded font-medium transition-colors ${customHour >= 11 && customHour < 14
                        ? 'bg-amber-600 text-white'
                        : 'bg-white/10 hover:bg-white/20'
                        }`}
                    >
                      Noon
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomHour(17.5)}
                      className={`py-1 rounded font-medium transition-colors ${customHour >= 16.5 && customHour < 19
                        ? 'bg-amber-600 text-white'
                        : 'bg-white/10 hover:bg-white/20'
                        }`}
                    >
                      Sunset
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomHour(22.0)}
                      className={`py-1 rounded font-medium transition-colors ${customHour >= 21 || customHour < 5
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white/10 hover:bg-white/20'
                        }`}
                    >
                      Night
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Layer Toggle Menu */}
        <div className="relative">
          <button
            type="button"
            title="Layer Visibility"
            onClick={() => setShowLayersDropdown((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl border border-white/10 text-xs font-semibold flex items-center gap-1.5 shadow-lg transition-all ${showLayersDropdown
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-900/85 text-slate-200 hover:bg-slate-900'
              }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden md:inline text-[11px]">Layers</span>
          </button>

          {showLayersDropdown && (
            <div className="absolute right-0 mt-2 w-48 bg-slate-900/95 backdrop-blur-md rounded-xl border border-white/15 p-2 shadow-2xl z-20 text-xs text-white space-y-1">
              <label className="flex items-center justify-between p-1.5 hover:bg-white/10 rounded cursor-pointer">
                <span className="flex items-center gap-2 text-slate-200">
                  <Sprout className="w-3.5 h-3.5 text-emerald-400" /> Crops
                </span>
                <input
                  type="checkbox"
                  checked={showCrops}
                  onChange={(e) => setShowCrops(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between p-1.5 hover:bg-white/10 rounded cursor-pointer">
                <span className="flex items-center gap-2 text-slate-200">
                  <Droplets className="w-3.5 h-3.5 text-blue-400" /> Irrigation
                </span>
                <input
                  type="checkbox"
                  checked={showIrrigation}
                  onChange={(e) => setShowIrrigation(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between p-1.5 hover:bg-white/10 rounded cursor-pointer">
                <span className="flex items-center gap-2 text-slate-200">
                  <Building2 className="w-3.5 h-3.5 text-amber-400" /> Infrastructure
                </span>
                <input
                  type="checkbox"
                  checked={showInfrastructure}
                  onChange={(e) => setShowInfrastructure(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between p-1.5 hover:bg-white/10 rounded cursor-pointer">
                <span className="flex items-center gap-2 text-slate-200">
                  <TreePine className="w-3.5 h-3.5 text-green-400" /> Vegetation
                </span>
                <input
                  type="checkbox"
                  checked={showVegetation}
                  onChange={(e) => setShowVegetation(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between p-1.5 hover:bg-white/10 rounded cursor-pointer">
                <span className="flex items-center gap-2 text-slate-200">
                  <Tag className="w-3.5 h-3.5 text-purple-400" /> Labels
                </span>
                <input
                  type="checkbox"
                  checked={showLabels}
                  onChange={(e) => setShowLabels(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between p-1.5 hover:bg-white/10 rounded cursor-pointer">
                <span className="flex items-center gap-2 text-slate-200">
                  <UserCheck className="w-3.5 h-3.5 text-yellow-400" /> Farmer
                </span>
                <input
                  type="checkbox"
                  checked={showFarmer}
                  onChange={(e) => setShowFarmer(e.target.checked)}
                  className="rounded accent-emerald-500"
                />
              </label>
            </div>
          )}
        </div>

        {/* 8 Camera Presets Toolbar */}
        <div className="bg-slate-900/85 backdrop-blur-md p-1 rounded-xl border border-white/10 flex items-center gap-1 shadow-lg text-white">
          <button
            type="button"
            title="Overview Perspective"
            onClick={() => setCameraPreset('overview')}
            className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${cameraPreset === 'overview'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Overview</span>
          </button>

          <button
            type="button"
            title="Top-Down GIS View"
            onClick={() => setCameraPreset('top')}
            className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${cameraPreset === 'top'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Top-Down</span>
          </button>

          <button
            type="button"
            title="Farmer Follow Camera"
            onClick={() => setCameraPreset('farmer')}
            className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${cameraPreset === 'farmer'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Farmer</span>
          </button>

          <button
            type="button"
            title="Tractor / Fleet Follow Camera"
            onClick={() => setCameraPreset('tractor')}
            className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${cameraPreset === 'tractor'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
          >
            <Tractor className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Fleet</span>
          </button>

          {selectedPlot && (
            <button
              type="button"
              title="Field Inspection Camera"
              onClick={() => setCameraPreset('insp')}
              className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${cameraPreset === 'insp'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
            >
              <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline text-[11px]">Inspect</span>
            </button>
          )}

          <button
            type="button"
            title="Reset Camera"
            onClick={() => setCameraPreset('reset')}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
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

      {/* Farm Layout Editor Drawer (Visible when isEditorMode is active) */}
      <FarmLayoutEditor
        plots={plots}
        placedAssets={placedAssets}
        selectedPlotId={selectedPlotId}
        selectedAssetId={selectedAssetId}
        onSelectPlot={(p) => {
          onSelectPlot(p);
          setSelectedAssetId(null);
        }}
        onSelectAsset={(a) => {
          setSelectedAssetId(a ? a.id : null);
          onSelectPlot(null);
        }}
        onChangePlots={(newPlots) => {
          setPlots(newPlots);
          if (onPlotsUpdated) onPlotsUpdated(newPlots);
        }}
        onChangeAssets={setPlacedAssets}
        onSaveLayout={handleSaveLayout}
        onResetLayout={handleResetLayout}
        onAutoArrangeLayout={handleAutoArrangeLayout}
        isSaving={isSavingLayout}
        validationResult={validationResult}
        onSwitchCameraPreset={setCameraPreset}
        isEditorOpen={isEditorMode}
        onCloseEditor={() => {
          setLightingMode(prevLightingModeRef.current || 'live');
          setIsEditorMode(false);
        }}
      />

      {/* Selected Crop Biological Inspection Panel (Visible in Live Mode when plot is selected) */}
      {!isEditorMode && selectedPlot && (
        <CropInspectionPanel
          plot={selectedPlot}
          cropPrediction={cropPredictions[selectedPlot.id]}
          irrigationRecommendation={irrigationRecommendations[selectedPlot.id]}
          showUndergroundPods={showUndergroundPods}
          onToggleUndergroundPods={() => setShowUndergroundPods((v) => !v)}
          onFocusCloseup={() => setCameraPreset('closeup')}
          onClose={() => onSelectPlot(null)}
        />
      )}

      {/* Save Success Banner Notification */}
      {saveSuccessNotice && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-4 py-2 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-bold z-40 animate-bounce">
          <CheckCircle2 className="w-4 h-4" /> Farm Layout Persisted to PostgreSQL Successfully!
        </div>
      )}

      {/* BOTTOM LEFT: Interaction Helper & Active Lighting Status */}
      <div className="absolute bottom-4 left-4 bg-slate-900/80 backdrop-blur-md px-3.5 py-1.5 rounded-lg border border-white/10 text-[10px] text-slate-300 shadow-md pointer-events-none hidden sm:flex items-center gap-3">
        <span>Click plot for biological inspection</span>
        <span>•</span>
        <span>Farmer: {farmerState.activityLabel}</span>
        <span>•</span>
        <span className="text-emerald-400 font-semibold">
          Lighting: {lightingMode.replace('_', ' ').toUpperCase()} ({brightnessPct}%)
        </span>
      </div>

      {/* BOTTOM RIGHT: Engine & Quality Status */}
      <div className="absolute bottom-4 right-4 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10 text-[10px] font-medium text-slate-300 shadow-md flex items-center gap-2">
        {activeEquipment.length > 0 && (
          <span className="text-emerald-400 flex items-center gap-1 font-bold">
            🚜 {activeEquipment.length} Machinery Rented
          </span>
        )}
        <span className="w-1 h-1 rounded-full bg-slate-500" />
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        <span>Living Digital Twin V3</span>
      </div>
    </div>
  );
};

/**
 * Procedural Mahindra 575 DI Tractor Rig with Operating Headlights at Night
 */
const FarmTractorRig: React.FC<{
  position: [number, number, number];
  isNight: boolean;
  isEnhancedNight: boolean;
  brightnessMultiplier: number;
  activeEquipment: ActiveEquipmentItem[];
}> = ({ position, isNight, isEnhancedNight, brightnessMultiplier, activeEquipment }) => {
  const primaryItem = activeEquipment[0];
  const equipmentName = primaryItem?.name || 'Mahindra 575 DI';
  const equipmentSub = primaryItem ? `${primaryItem.category} · Active Rental` : 'Farm Tractor';

  const headlightIntensity = (isEnhancedNight ? 4.5 : 3.2) * brightnessMultiplier;

  return (
    <group position={position} rotation={[0, 0.4, 0]}>
      {/* Tractor Engine Cowl */}
      <mesh position={[0, 0.82, 0.4]} castShadow>
        <boxGeometry args={[0.85, 0.65, 1.4]} />
        <meshStandardMaterial color="#dc2626" roughness={0.4} metalness={0.3} />
      </mesh>
      {/* Front Radiator Grille */}
      <mesh position={[0, 0.8, 1.12]} castShadow>
        <boxGeometry args={[0.75, 0.55, 0.08]} />
        <meshStandardMaterial color="#1e293b" roughness={0.7} />
      </mesh>
      {/* Twin Headlight Lenses */}
      {[-0.26, 0.26].map((x, i) => (
        <mesh key={`headlight-${i}`} position={[x, 0.95, 1.15]}>
          <cylinderGeometry args={[0.07, 0.07, 0.05, 12]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#fef08a"
            emissiveIntensity={isNight ? 2.5 : 0.4}
          />
        </mesh>
      ))}

      {/* Operating Headlights Forward Beam at Night */}
      {isNight && (
        <group position={[0, 0.95, 1.25]}>
          <pointLight
            color="#fffbeb"
            intensity={headlightIntensity}
            distance={34}
            decay={1.8}
          />
        </group>
      )}

      {/* Exhaust Pipe Stack */}
      <mesh position={[0.32, 1.45, 0.8]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.8, 8]} />
        <meshStandardMaterial color="#1e293b" roughness={0.6} metalness={0.8} />
      </mesh>
      {/* Driver Seat Station */}
      <mesh position={[0, 0.95, -0.35]} castShadow>
        <boxGeometry args={[0.5, 0.5, 0.4]} />
        <meshStandardMaterial color="#18181b" roughness={0.8} />
      </mesh>
      {/* ROPS Roll Bar */}
      <mesh position={[0, 1.85, -0.5]} castShadow>
        <boxGeometry args={[0.9, 0.08, 0.08]} />
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </mesh>
      {/* Rear Deep-Lug Wheels */}
      {[-0.58, 0.58].map((x, i) => (
        <group key={`rear-wheel-${i}`} position={[x, 0.65, -0.45]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.65, 0.65, 0.35, 16]} />
            <meshStandardMaterial color="#18181b" roughness={0.95} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.38, 0.38, 0.36, 16]} />
            <meshStandardMaterial color="#facc15" roughness={0.4} metalness={0.4} />
          </mesh>
          {/* 10 Deep Traction Lugs */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
            const ang = (k / 10) * Math.PI * 2;
            return (
              <mesh
                key={`lug-${k}`}
                position={[0, Math.sin(ang) * 0.65, Math.cos(ang) * 0.65]}
                rotation={[-ang, 0, 0]}
              >
                <boxGeometry args={[0.34, 0.08, 0.14]} />
                <meshStandardMaterial color="#18181b" roughness={0.95} />
              </mesh>
            );
          })}
        </group>
      ))}
      {/* Front Steer Wheels */}
      {[-0.48, 0.48].map((x, i) => (
        <group key={`front-wheel-${i}`} position={[x, 0.35, 0.95]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.35, 0.35, 0.22, 14]} />
            <meshStandardMaterial color="#18181b" roughness={0.95} />
          </mesh>
        </group>
      ))}

      {/* Floating Machinery Status Badge */}
      <Html position={[0, 2.3, 0]} center distanceFactor={18} zIndexRange={[100, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap px-2 py-1 rounded-lg bg-slate-900/85 backdrop-blur-xs border border-white/20 text-white shadow-md flex items-center gap-1.5 text-[10px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-bold text-slate-100">{equipmentName}</span>
          <span className="text-[9px] text-slate-400">· {equipmentSub}</span>
        </div>
      </Html>
    </group>
  );
};
