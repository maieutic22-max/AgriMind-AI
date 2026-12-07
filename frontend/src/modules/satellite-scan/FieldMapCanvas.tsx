import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crosshair,
  Edit3,
  Layers,
  MapPin,
  PenTool,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Check,
  X,
  AlertTriangle,
} from 'lucide-react';
import { GeoJsonPolygon, SatellitePatchItem } from '../../types';

export type MapInteractionMode = 'view' | 'draw' | 'edit';

interface FieldMapCanvasProps {
  fieldId: string;
  fieldName: string;
  farmLatitude?: number | null;
  farmLongitude?: number | null;
  savedBoundary?: GeoJsonPolygon | null;
  patches: SatellitePatchItem[];
  selectedPatchId: string | null;
  onSelectPatch: (patch: SatellitePatchItem) => void;
  onSaveBoundary: (polygon: GeoJsonPolygon) => Promise<void>;
  isSavingBoundary?: boolean;
}

type LatLngTuple = [number, number]; // [lat, lng]

function geoJsonToLatLngs(poly?: GeoJsonPolygon | null): LatLngTuple[] {
  if (!poly || poly.type !== 'Polygon' || !Array.isArray(poly.coordinates) || !poly.coordinates[0]) {
    return [];
  }
  const ring = poly.coordinates[0];
  if (ring.length < 3) return [];
  const pts: LatLngTuple[] = ring.map((c) => [Number(c[1]), Number(c[0])]);
  // Strip closing duplicate vertex for editing
  if (
    pts.length > 1 &&
    Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 1e-7 &&
    Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 1e-7
  ) {
    pts.pop();
  }
  return pts;
}

function latLngsToGeoJson(vertices: LatLngTuple[]): GeoJsonPolygon {
  const ring = vertices.map(([lat, lng]) => [Number(lng.toFixed(7)), Number(lat.toFixed(7))]);
  if (ring.length > 0) {
    ring.push([ring[0][0], ring[0][1]]);
  }
  return {
    type: 'Polygon',
    coordinates: [ring],
  };
}

function segmentsIntersect(a1: LatLngTuple, a2: LatLngTuple, b1: LatLngTuple, b2: LatLngTuple): boolean {
  const ccw = (p1: LatLngTuple, p2: LatLngTuple, p3: LatLngTuple) =>
    (p3[0] - p1[0]) * (p2[1] - p1[1]) - (p2[0] - p1[0]) * (p3[1] - p1[1]);

  if (
    Math.max(a1[1], a2[1]) < Math.min(b1[1], b2[1]) - 1e-10 ||
    Math.max(b1[1], b2[1]) < Math.min(a1[1], a2[1]) - 1e-10 ||
    Math.max(a1[0], a2[0]) < Math.min(b1[0], b2[0]) - 1e-10 ||
    Math.max(b1[0], b2[0]) < Math.min(a1[0], a2[0]) - 1e-10
  ) {
    return false;
  }

  const c1 = ccw(a1, b1, b2);
  const c2 = ccw(a2, b1, b2);
  const c3 = ccw(a1, a2, b1);
  const c4 = ccw(a1, a2, b2);

  return (
    ((c1 > 1e-11 && c2 < -1e-11) || (c1 < -1e-11 && c2 > 1e-11)) &&
    ((c3 > 1e-11 && c4 < -1e-11) || (c3 < -1e-11 && c4 > 1e-11))
  );
}

function hasSelfIntersection(vertices: LatLngTuple[]): boolean {
  if (vertices.length < 4) return false;
  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    const a1 = vertices[i];
    const a2 = vertices[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i || j === (i + 1) % n || i === (j + 1) % n) continue;
      const b1 = vertices[j];
      const b2 = vertices[(j + 1) % n];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

function computePolygonAreaAcres(vertices: LatLngTuple[]): number {
  if (vertices.length < 3) return 0;
  const meanLat = vertices.reduce((acc, p) => acc + p[0], 0) / vertices.length;
  const mPerDegLat = 111320;
  const mPerDegLon = Math.max(1000, 111320 * Math.cos((meanLat * Math.PI) / 180));
  const ref = vertices[0];
  const xy = vertices.map(([lat, lng]) => [(lng - ref[1]) * mPerDegLon, (lat - ref[0]) * mPerDegLat]);
  let area = 0;
  for (let i = 0; i < xy.length; i++) {
    const j = (i + 1) % xy.length;
    area += xy[i][0] * xy[j][1] - xy[j][0] * xy[i][1];
  }
  return Math.abs(area) / 2 / 4046.8564224;
}

export const FieldMapCanvas: React.FC<FieldMapCanvasProps> = ({
  fieldId,
  fieldName,
  farmLatitude,
  farmLongitude,
  savedBoundary,
  patches,
  selectedPatchId,
  onSelectPatch,
  onSaveBoundary,
  isSavingBoundary = false,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const boundaryLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const patchesLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const farmPinLayerRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<'satellite' | 'street'>('satellite');
  const [mode, setMode] = useState<MapInteractionMode>('view');
  const [draftVertices, setDraftVertices] = useState<LatLngTuple[]>(() => geoJsonToLatLngs(savedBoundary));
  const [boundaryError, setBoundaryError] = useState<string | null>(null);
  const [locationQuery, setLocationQuery] = useState('');
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  // Keep latest callbacks/mode in refs for Leaflet event listeners
  const modeRef = useRef<MapInteractionMode>(mode);
  modeRef.current = mode;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const initialCenter: LatLngTuple =
      farmLatitude != null && farmLongitude != null ? [farmLatitude, farmLongitude] : [20.5937, 78.9629];
    const initialZoom = farmLatitude != null && farmLongitude != null ? 16 : 5;

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
    });

    const satLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
      }
    );

    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors',
    });

    satLayer.addTo(map);

    satLayerRef.current = satLayer;
    streetLayerRef.current = streetLayer;
    farmPinLayerRef.current = L.layerGroup().addTo(map);
    boundaryLayerGroupRef.current = L.layerGroup().addTo(map);
    patchesLayerGroupRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (modeRef.current === 'draw') {
        const pt: LatLngTuple = [Number(e.latlng.lat.toFixed(7)), Number(e.latlng.lng.toFixed(7))];
        setDraftVertices((prev) => [...prev, pt]);
        setBoundaryError(null);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Toggle basemap layer cleanly
  useEffect(() => {
    const map = mapRef.current;
    const sat = satLayerRef.current;
    const street = streetLayerRef.current;
    if (!map || !sat || !street) return;

    if (basemap === 'satellite') {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(sat)) sat.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(street)) street.addTo(map);
    }
  }, [basemap]);

  // Reset draft vertices and center map when switching fields or saving new boundary
  useEffect(() => {
    const parsed = geoJsonToLatLngs(savedBoundary);
    setDraftVertices(parsed);
    setMode('view');
    setBoundaryError(null);

    const map = mapRef.current;
    if (!map) return;

    if (parsed.length >= 3) {
      const bounds = L.latLngBounds(parsed);
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 18 });
    } else if (farmLatitude != null && farmLongitude != null) {
      map.setView([farmLatitude, farmLongitude], 16);
    } else {
      map.setView([20.5937, 78.9629], 5);
    }
  }, [fieldId, savedBoundary, farmLatitude, farmLongitude]);

  // Render Farm GPS reference marker when available
  useEffect(() => {
    const layerGroup = farmPinLayerRef.current;
    if (!layerGroup) return;
    layerGroup.clearLayers();

    if (farmLatitude != null && farmLongitude != null) {
      const icon = L.divIcon({
        className: 'agrimind-farm-pin',
        html: `<div style="background:#0f172a;color:#fff;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;border:2px solid #34d399;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.4);">Farm GPS</div>`,
        iconSize: [70, 22],
        iconAnchor: [35, 11],
      });
      L.marker([farmLatitude, farmLongitude], { icon, interactive: false }).addTo(layerGroup);
    }
  }, [farmLatitude, farmLongitude]);

  // Render field boundary (view/draw/edit modes)
  useEffect(() => {
    const group = boundaryLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const activeVerts = mode === 'view' ? geoJsonToLatLngs(savedBoundary) : draftVertices;

    if (activeVerts.length === 0) return;

    if (mode === 'draw') {
      if (activeVerts.length >= 2) {
        L.polyline(activeVerts, {
          color: '#34d399',
          weight: 2.5,
          dashArray: '6, 5',
        }).addTo(group);
      }
      if (activeVerts.length >= 3) {
        L.polygon(activeVerts, {
          color: '#10b981',
          weight: 2,
          fillColor: '#10b981',
          fillOpacity: 0.14,
        }).addTo(group);
      }
      activeVerts.forEach((pt, idx) => {
        const isFirst = idx === 0;
        const markerIcon = L.divIcon({
          className: 'draw-vertex',
          html: `<div style="width:${isFirst ? 14 : 11}px;height:${isFirst ? 14 : 11}px;border-radius:999px;background:${isFirst ? '#10b981' : '#ffffff'};border:2.5px solid #064e3b;box-shadow:0 1px 4px rgba(0,0,0,0.45);cursor:pointer;"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });
        const m = L.marker(pt, { icon: markerIcon }).addTo(group);
        if (isFirst && activeVerts.length >= 3) {
          m.bindTooltip('Click to finish boundary', { direction: 'top', offset: [0, -6] });
          m.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            setMode('edit');
          });
        }
      });
      return;
    }

    // View or Edit polygon
    const intersectionDetected = hasSelfIntersection(activeVerts);
    const polyColor = intersectionDetected ? '#ef4444' : mode === 'edit' ? '#38bdf8' : '#10b981';

    if (activeVerts.length >= 3) {
      L.polygon(activeVerts, {
        color: polyColor,
        weight: mode === 'edit' ? 3 : 2.5,
        dashArray: mode === 'edit' ? '6, 4' : undefined,
        fillColor: polyColor,
        fillOpacity: mode === 'edit' ? 0.15 : 0.08,
      }).addTo(group);
    }

    if (mode === 'edit') {
      // Draggable vertex handles
      activeVerts.forEach((pt, idx) => {
        const handleIcon = L.divIcon({
          className: 'edit-vertex',
          html: `<div title="Drag to move · Right-click to remove" style="width:13px;height:13px;border-radius:3px;background:#ffffff;border:2.5px solid #0284c7;box-shadow:0 1px 4px rgba(0,0,0,0.5);cursor:grab;"></div>`,
          iconSize: [13, 13],
          iconAnchor: [6, 6],
        });
        const marker = L.marker(pt, { icon: handleIcon, draggable: true }).addTo(group);
        marker.on('dragend', () => {
          const newPos = marker.getLatLng();
          setDraftVertices((prev) =>
            prev.map((p, i) =>
              i === idx ? [Number(newPos.lat.toFixed(7)), Number(newPos.lng.toFixed(7))] : p
            )
          );
          setBoundaryError(null);
        });
        marker.on('contextmenu', () => {
          if (activeVerts.length > 3) {
            setDraftVertices((prev) => prev.filter((_, i) => i !== idx));
            setBoundaryError(null);
          } else {
            setBoundaryError('A polygon requires at least 3 vertices.');
          }
        });
      });

      // Midpoint insert handles
      for (let i = 0; i < activeVerts.length; i++) {
        const p1 = activeVerts[i];
        const p2 = activeVerts[(i + 1) % activeVerts.length];
        const mid: LatLngTuple = [
          Number(((p1[0] + p2[0]) / 2).toFixed(7)),
          Number(((p1[1] + p2[1]) / 2).toFixed(7)),
        ];
        const midIcon = L.divIcon({
          className: 'edit-midpoint',
          html: `<div title="Click to add corner" style="width:10px;height:10px;border-radius:999px;background:rgba(56,189,248,0.85);border:1.5px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,0.4);cursor:pointer;"></div>`,
          iconSize: [10, 10],
          iconAnchor: [5, 5],
        });
        const midMarker = L.marker(mid, { icon: midIcon }).addTo(group);
        midMarker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          setDraftVertices((prev) => {
            const copy = [...prev];
            copy.splice(i + 1, 0, mid);
            return copy;
          });
        });
      }
    }
  }, [mode, draftVertices, savedBoundary]);

  // Render inspection spots / patches (visible in view mode)
  useEffect(() => {
    const group = patchesLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (mode !== 'view' || !patches || patches.length === 0) return;

    patches.forEach((patch) => {
      const isSelected = patch.id === selectedPatchId;
      const isHigh = patch.severity === 'HIGH';
      const strokeColor = isSelected ? '#dc2626' : isHigh ? '#ea580c' : '#f59e0b';
      const fillColor = isSelected ? '#ef4444' : isHigh ? '#f97316' : '#fbbf24';

      const latLngs = geoJsonToLatLngs(patch.geometry_geojson);
      if (latLngs.length >= 3) {
        const polyLayer = L.polygon(latLngs, {
          color: strokeColor,
          weight: isSelected ? 3 : 2,
          fillColor,
          fillOpacity: isSelected ? 0.62 : 0.44,
        }).addTo(group);
        polyLayer.on('click', () => onSelectPatch(patch));
      }

      const pinIcon = L.divIcon({
        className: 'satellite-spot-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:${isSelected ? 26 : 22}px;height:${isSelected ? 26 : 22}px;border-radius:999px;background:${isSelected ? '#dc2626' : '#d97706'};color:#fff;font-size:11px;font-weight:800;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.5);cursor:pointer;">${patch.patch_index}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      const pinMarker = L.marker([patch.centroid_lat, patch.centroid_lon], { icon: pinIcon }).addTo(group);
      pinMarker.bindTooltip(`${patch.label} (NDVI -${patch.mean_ndvi_drop.toFixed(2)})`, {
        direction: 'top',
        offset: [0, -10],
      });
      pinMarker.on('click', () => onSelectPatch(patch));
    });
  }, [patches, selectedPatchId, mode, onSelectPatch]);

  // Center cursor on selected patch smoothly when selected from sidebar
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPatchId || mode !== 'view') return;
    const p = patches.find((item) => item.id === selectedPatchId);
    if (p) {
      map.panTo([p.centroid_lat, p.centroid_lon], { animate: true });
    }
  }, [selectedPatchId, patches, mode]);

  const handleLocateSearch = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = locationQuery.trim();
    if (!raw || !mapRef.current) return;

    setLocationMessage(null);
    // Support direct "lat, lon" input
    const coordMatch = raw.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lon = parseFloat(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
        mapRef.current.setView([lat, lon], 16);
        setLocationMessage(`Centered map at ${lat.toFixed(5)}, ${lon.toFixed(5)}.`);
        return;
      }
    }

    setIsSearchingLocation(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(raw)}`
      );
      if (resp.ok) {
        const items = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
        if (items.length > 0) {
          const lat = parseFloat(items[0].lat);
          const lon = parseFloat(items[0].lon);
          mapRef.current.setView([lat, lon], 15);
          setLocationMessage(`Located: ${items[0].display_name.split(',').slice(0, 3).join(',')}`);
        } else {
          setLocationMessage('No matching place found. Try village, district, or "lat, lon".');
        }
      } else {
        setLocationMessage('Location lookup unavailable. Pan/zoom manually or enter "lat, lon".');
      }
    } catch {
      setLocationMessage('Location lookup unavailable. Pan/zoom manually or enter "lat, lon".');
    } finally {
      setIsSearchingLocation(false);
    }
  }, [locationQuery]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    const savedVerts = geoJsonToLatLngs(savedBoundary);
    if (savedVerts.length >= 3) {
      map.fitBounds(L.latLngBounds(savedVerts), { padding: [55, 55], maxZoom: 18 });
    } else if (farmLatitude != null && farmLongitude != null) {
      map.setView([farmLatitude, farmLongitude], 16);
    }
  };

  const handleValidateAndSave = async () => {
    setBoundaryError(null);
    if (draftVertices.length < 3) {
      setBoundaryError('Draw at least 3 corners around your field before saving.');
      return;
    }
    if (hasSelfIntersection(draftVertices)) {
      setBoundaryError('Polygon edges cross each other. Drag vertices or redraw cleanly.');
      return;
    }
    const geojson = latLngsToGeoJson(draftVertices);
    try {
      await onSaveBoundary(geojson);
      setMode('view');
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setBoundaryError(errObj.response?.data?.detail || errObj.message || 'Failed to save field boundary.');
    }
  };

  const draftAcres = draftVertices.length >= 3 ? computePolygonAreaAcres(draftVertices) : 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col">
      {/* Map Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-xs font-bold text-slate-900 truncate">
            {fieldName || 'Field Boundary Map'}
          </span>
          {draftVertices.length >= 3 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              {draftAcres.toFixed(2)} ac traced
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Basemap Toggle */}
          <button
            type="button"
            onClick={() => setBasemap((b) => (b === 'satellite' ? 'street' : 'satellite'))}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition-colors"
            title="Switch between satellite imagery and street map"
          >
            <Layers className="w-3.5 h-3.5 text-slate-600" />
            <span>{basemap === 'satellite' ? 'Satellite View' : 'Street Map'}</span>
          </button>

          {/* Recenter Button */}
          {(savedBoundary || (farmLatitude != null && farmLongitude != null)) && (
            <button
              type="button"
              onClick={handleRecenter}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1 transition-colors"
              title="Center map on field or farm GPS"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Center</span>
            </button>
          )}

          {/* Mode Actions */}
          {mode === 'view' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDraftVertices([]);
                  setBoundaryError(null);
                  setMode('draw');
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>{savedBoundary ? 'Redraw Boundary' : 'Draw Boundary'}</span>
              </button>

              {savedBoundary && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftVertices(geoJsonToLatLngs(savedBoundary));
                    setBoundaryError(null);
                    setMode('edit');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Corners</span>
                </button>
              )}
            </>
          )}

          {mode === 'draw' && (
            <>
              <button
                type="button"
                onClick={() => setDraftVertices((prev) => prev.slice(0, -1))}
                disabled={draftVertices.length === 0}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-xs font-semibold text-slate-700 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Undo
              </button>
              <button
                type="button"
                onClick={() => setDraftVertices([])}
                disabled={draftVertices.length === 0}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-xs font-semibold text-slate-700 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear
              </button>
              <button
                type="button"
                onClick={() => setMode('edit')}
                disabled={draftVertices.length < 3}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Finish Shape ({draftVertices.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftVertices(geoJsonToLatLngs(savedBoundary));
                  setBoundaryError(null);
                  setMode('view');
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
            </>
          )}

          {mode === 'edit' && (
            <>
              <button
                type="button"
                onClick={handleValidateAndSave}
                disabled={isSavingBoundary || draftVertices.length < 3}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingBoundary ? 'Saving...' : 'Save Boundary'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftVertices(geoJsonToLatLngs(savedBoundary));
                  setBoundaryError(null);
                  setMode('view');
                }}
                disabled={isSavingBoundary}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Location Search Strip (crucial when farm has no saved GPS or farmer needs to jump manually) */}
      <div className="px-4 py-2 border-b border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <form onSubmit={handleLocateSearch} className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder='Search village/district or enter "lat, lon"...'
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isSearchingLocation}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
          >
            {isSearchingLocation ? 'Finding...' : 'Go'}
          </button>
        </form>

        <div className="text-[11px] text-slate-500">
          {mode === 'draw' ? (
            <span className="font-semibold text-emerald-700">
              Click map corners around your real field, then click the first green point or Finish Shape.
            </span>
          ) : mode === 'edit' ? (
            <span className="font-semibold text-sky-700">
              Drag white squares to adjust corners · Click blue midpoints to add · Right-click corner to delete · Click Save Boundary.
            </span>
          ) : locationMessage ? (
            <span className="text-emerald-700 font-medium">{locationMessage}</span>
          ) : farmLatitude == null || farmLongitude == null ? (
            <span className="text-amber-700 font-medium">
              Farm GPS not saved — search above or pan/zoom manually to locate your field.
            </span>
          ) : (
            <span>
              Centered on farm GPS ({farmLatitude.toFixed(4)}° N, {farmLongitude.toFixed(4)}° E)
            </span>
          )}
        </div>
      </div>

      {/* Validation Error Banner */}
      {boundaryError && (
        <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 flex items-center gap-2 text-xs text-rose-800 font-medium">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{boundaryError}</span>
        </div>
      )}

      {/* Map Canvas */}
      <div className="relative w-full h-[460px] lg:h-[520px] bg-slate-900">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Legend Overlay */}
        <div className="absolute bottom-3 left-3 z-[400] bg-slate-950/85 backdrop-blur-sm text-white px-3 py-2 rounded-xl border border-white/15 text-[11px] space-y-1 shadow-lg pointer-events-none">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs border-2 border-emerald-400 bg-emerald-500/20 inline-block" />
            <span>Confirmed Field Boundary (WGS84)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs border-2 border-amber-400 bg-amber-400/50 inline-block" />
            <span>Less Green Patch (Check First)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
