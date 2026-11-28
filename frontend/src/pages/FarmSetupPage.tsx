import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { farmApi } from '../services/api';
import { Farm, FarmCreateInput, FarmUpdateInput } from '../types';
import { StatusBadge } from '../components/ui/StatusBadge';
import {
  Sprout,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Layers,
  MapPin,
  Compass,
  Loader2,
  Crosshair,
  Edit3,
  Building2,
  X,
  ExternalLink,
} from 'lucide-react';

interface PlotFormItem {
  id: string;
  name: string;
  area_acres: number;
  soil_type: string;
}

const COMMON_SOIL_TYPES = [
  'Medium Black Clay Loam',
  'Deep Black Cotton Soil',
  'Red Sandy Loam',
  'Alluvial Silt Loam',
  'Laterite Clay',
];

const POPULAR_STATES = [
  'Maharashtra',
  'Punjab',
  'Haryana',
  'Karnataka',
  'Madhya Pradesh',
  'Gujarat',
  'Uttar Pradesh',
  'Tamil Nadu',
  'Andhra Pradesh',
  'Rajasthan',
];

export const FarmSetupPage: React.FC = () => {
  const navigate = useNavigate();

  // Active view tab: 'create' | 'manage'
  const [activeTab, setActiveTab] = useState<'create' | 'manage'>('create');

  // Existing farms list state
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loadingFarms, setLoadingFarms] = useState<boolean>(false);
  const [listMessage, setListMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Farm creation state (Clean unpopulated initial state - no silent defaults)
  const [farmName, setFarmName] = useState('');
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [totalArea, setTotalArea] = useState<number>(5.0);
  const [areaUnit, setAreaUnit] = useState<'acres' | 'hectares'>('acres');
  const [latitude, setLatitude] = useState<number | ''>('');
  const [longitude, setLongitude] = useState<number | ''>('');
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  // Plots state
  const [plots, setPlots] = useState<PlotFormItem[]>([
    { id: '1', name: 'Main Plot', area_acres: 5.0, soil_type: 'Medium Black Clay Loam' },
  ]);

  // Submission & feedback state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdFarmId, setCreatedFarmId] = useState<string | null>(null);

  // Edit Farm Modal State
  const [editingFarm, setEditingFarm] = useState<Farm | null>(null);
  const [editName, setEditName] = useState('');
  const [editState, setEditState] = useState('');
  const [editDistrict, setEditDistrict] = useState('');
  const [editVillage, setEditVillage] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTotalArea, setEditTotalArea] = useState<number>(0);
  const [editAreaUnit, setEditAreaUnit] = useState<'acres' | 'hectares'>('acres');
  const [editLatitude, setEditLatitude] = useState<number | ''>('');
  const [editLongitude, setEditLongitude] = useState<number | ''>('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isDetectingEditGps, setIsDetectingEditGps] = useState(false);
  const [editGpsNotice, setEditGpsNotice] = useState<string | null>(null);

  // Delete Confirmation Modal State
  const [deletingFarm, setDeletingFarm] = useState<Farm | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Load farms from PostgreSQL
  const fetchFarms = useCallback(async () => {
    setLoadingFarms(true);
    try {
      const data = await farmApi.getFarms();
      setFarms(data);
    } catch (err: unknown) {
      console.error('Failed to load farms', err);
    } finally {
      setLoadingFarms(false);
    }
  }, []);

  useEffect(() => {
    fetchFarms();
  }, [fetchFarms]);

  // Compute calculated acreage for display
  const calculatedAcres = areaUnit === 'hectares' ? +(totalArea * 2.47105).toFixed(2) : totalArea;
  const totalPlotArea = plots.reduce((acc, p) => acc + (Number(p.area_acres) || 0), 0);

  // Browser GPS detection & Reverse Geocoding handler
  const handleDetectGPS = () => {
    if (!navigator.geolocation) {
      setGpsNotice('Geolocation is not supported by your browser.');
      return;
    }

    setIsDetectingGps(true);
    setGpsNotice('Acquiring GPS coordinates...');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = +position.coords.latitude.toFixed(6);
        const lng = +position.coords.longitude.toFixed(6);
        setLatitude(lat);
        setLongitude(lng);
        setGpsNotice(`GPS acquired (${lat}° N, ${lng}° E). Resolving full address details...`);

        try {
          const geo = await farmApi.reverseGeocode(lat, lng);
          if (geo.state) setStateName(geo.state);
          if (geo.district) setDistrict(geo.district);
          if (geo.village) setVillage(geo.village);
          if (geo.address || geo.full_name) setAddress(geo.address || geo.full_name || '');
          if (!farmName && (geo.village || geo.district)) {
            setFarmName(`${geo.village || geo.district} Farm`);
          }
          const locParts = [geo.village, geo.district, geo.state].filter(Boolean);
          setGpsNotice(`Location & Address resolved: ${locParts.join(', ')} (${lat}° N, ${lng}° E)`);
        } catch (geoErr) {
          console.warn('Backend reverse geocode failed, attempting browser direct lookup:', geoErr);
          try {
            const res = await fetch(
              `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
            );
            if (res.ok) {
              const bdc = await res.json();
              if (bdc.principalSubdivision) setStateName(bdc.principalSubdivision);
              if (bdc.city) setDistrict(bdc.city);
              const vil = bdc.locality || bdc.city;
              if (vil) setVillage(vil);
              const addr = [vil, bdc.principalSubdivision, bdc.countryName].filter(Boolean).join(', ');
              if (addr) setAddress(addr);
              if (!farmName && vil) setFarmName(`${vil} Farm`);
              setGpsNotice(`Location & Address resolved: ${[vil, bdc.principalSubdivision].filter(Boolean).join(', ')} (${lat}° N, ${lng}° E)`);
            } else {
              setGpsNotice(`GPS acquired: ${lat}° N, ${lng}° E. Please verify state and district.`);
            }
          } catch {
            setGpsNotice(`GPS acquired: ${lat}° N, ${lng}° E. (Address lookup unavailable, please enter address manually)`);
          }
        } finally {
          setIsDetectingGps(false);
        }
      },
      (error) => {
        setIsDetectingGps(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGpsNotice('Location permission was denied. Please enter coordinates and address manually.');
        } else {
          setGpsNotice('Unable to acquire GPS signal. Please enter coordinates and address manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleDetectEditGPS = () => {
    if (!navigator.geolocation) {
      setEditGpsNotice('Geolocation is not supported by your browser.');
      return;
    }

    setIsDetectingEditGps(true);
    setEditGpsNotice('Acquiring GPS coordinates...');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = +position.coords.latitude.toFixed(6);
        const lng = +position.coords.longitude.toFixed(6);
        setEditLatitude(lat);
        setEditLongitude(lng);
        setEditGpsNotice(`GPS acquired (${lat}° N, ${lng}° E). Resolving full address details...`);

        try {
          const geo = await farmApi.reverseGeocode(lat, lng);
          if (geo.state) setEditState(geo.state);
          if (geo.district) setEditDistrict(geo.district);
          if (geo.village) setEditVillage(geo.village);
          if (geo.address || geo.full_name) setEditAddress(geo.address || geo.full_name || '');
          const locParts = [geo.village, geo.district, geo.state].filter(Boolean);
          setEditGpsNotice(`Location & Address resolved: ${locParts.join(', ')} (${lat}° N, ${lng}° E)`);
        } catch (geoErr) {
          console.warn('Backend reverse geocode failed, attempting browser direct lookup:', geoErr);
          try {
            const res = await fetch(
              `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
            );
            if (res.ok) {
              const bdc = await res.json();
              if (bdc.principalSubdivision) setEditState(bdc.principalSubdivision);
              if (bdc.city) setEditDistrict(bdc.city);
              const vil = bdc.locality || bdc.city;
              if (vil) setEditVillage(vil);
              const addr = [vil, bdc.principalSubdivision, bdc.countryName].filter(Boolean).join(', ');
              if (addr) setEditAddress(addr);
              setEditGpsNotice(`Location & Address resolved: ${[vil, bdc.principalSubdivision].filter(Boolean).join(', ')} (${lat}° N, ${lng}° E)`);
            } else {
              setEditGpsNotice(`GPS acquired: ${lat}° N, ${lng}° E. Please verify state and district.`);
            }
          } catch {
            setEditGpsNotice(`GPS acquired: ${lat}° N, ${lng}° E. (Address lookup unavailable, please enter address manually)`);
          }
        } finally {
          setIsDetectingEditGps(false);
        }
      },
      (error) => {
        setIsDetectingEditGps(false);
        if (error.code === error.PERMISSION_DENIED) {
          setEditGpsNotice('Location permission was denied. Please enter coordinates and address manually.');
        } else {
          setEditGpsNotice('Unable to acquire GPS signal. Please enter coordinates and address manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Plot list actions
  const handleAddPlot = () => {
    const newIndex = plots.length + 1;
    setPlots([
      ...plots,
      {
        id: Date.now().toString(),
        name: `Plot ${newIndex}`,
        area_acres: 1.0,
        soil_type: 'Medium Black Clay Loam',
      },
    ]);
  };

  const handleRemovePlot = (id: string) => {
    if (plots.length <= 1) {
      setErrorMessage('A farm must have at least one defined plot.');
      return;
    }
    setPlots(plots.filter((p) => p.id !== id));
    setErrorMessage(null);
  };

  const handleUpdatePlot = (id: string, field: keyof PlotFormItem, value: string | number) => {
    setPlots(
      plots.map((p) => {
        if (p.id === id) {
          return { ...p, [field]: value };
        }
        return p;
      })
    );
  };

  // Create Farm submit
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!farmName.trim()) {
      setErrorMessage('Farm name is required.');
      return;
    }
    if (!stateName.trim() || !district.trim() || !village.trim()) {
      setErrorMessage('State, District, and Village/Town are required.');
      return;
    }
    if (Number(totalArea) <= 0) {
      setErrorMessage('Total land area must be greater than 0.');
      return;
    }

    for (const p of plots) {
      if (!p.name.trim()) {
        setErrorMessage('All plot names must be specified.');
        return;
      }
      if (Number(p.area_acres) <= 0) {
        setErrorMessage(`Plot '${p.name}' area must be greater than 0.`);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const latNum = latitude !== '' ? Number(latitude) : undefined;
      const lngNum = longitude !== '' ? Number(longitude) : undefined;

      const boundaryGeoJSON = latNum !== undefined && lngNum !== undefined ? {
        type: 'Polygon',
        coordinates: [
          [
            [lngNum, latNum],
            [lngNum + 0.003, latNum],
            [lngNum + 0.003, latNum + 0.003],
            [lngNum, latNum + 0.003],
            [lngNum, latNum],
          ],
        ],
        properties: {
          state: stateName.trim(),
          district: district.trim(),
          village: village.trim(),
          address: address.trim(),
          description: description.trim(),
          latitude: latNum,
          longitude: lngNum,
          area_unit: areaUnit,
          total_area: Number(totalArea),
        },
      } : {
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [] },
        properties: {
          state: stateName.trim(),
          district: district.trim(),
          village: village.trim(),
          address: address.trim(),
          description: description.trim(),
          area_unit: areaUnit,
          total_area: Number(totalArea),
        },
      };

      const payload: FarmCreateInput = {
        name: farmName.trim(),
        location_name: `${village.trim()}, ${district.trim()}, ${stateName.trim()}`,
        state: stateName.trim(),
        district: district.trim(),
        village: village.trim(),
        address: address.trim(),
        description: description.trim(),
        latitude: latNum,
        longitude: lngNum,
        total_acres: calculatedAcres,
        total_area: Number(totalArea),
        area_unit: areaUnit,
        boundary_geojson: boundaryGeoJSON,
        plots: plots.map((p, idx) => ({
          name: p.name.trim(),
          area_acres: Number(p.area_acres),
          soil_type: p.soil_type,
          polygon_coords: [
            [idx * 4 - 4, -2],
            [idx * 4 + 2, -2],
            [idx * 4 + 2, 4],
            [idx * 4 - 4, 4],
          ],
          status: 'ACTIVE',
        })),
      };

      const savedFarm = await farmApi.createFarm(payload);
      setCreatedFarmId(savedFarm.id);
      fetchFarms();
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string; error?: { message?: string } } }; message?: string };
      const detail = errorObj.response?.data?.detail || errorObj.response?.data?.error?.message || errorObj.message;
      setErrorMessage(typeof detail === 'string' ? detail : 'Failed to save farm to PostgreSQL.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const openEditModal = (farm: Farm) => {
    setEditingFarm(farm);
    setEditName(farm.name);
    setEditState(farm.state || '');
    setEditDistrict(farm.district || '');
    setEditVillage(farm.village || '');
    setEditAddress(farm.address || '');
    setEditDescription(farm.description || '');
    setEditTotalArea(farm.total_area || farm.total_acres);
    setEditAreaUnit(farm.area_unit || 'acres');
    setEditLatitude(farm.latitude ?? '');
    setEditLongitude(farm.longitude ?? '');
    setEditError(null);
  };

  // Update Farm submit
  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFarm) return;
    setEditError(null);

    if (!editName.trim()) {
      setEditError('Farm name cannot be empty.');
      return;
    }
    if (editTotalArea <= 0) {
      setEditError('Total area must be greater than 0.');
      return;
    }

    setIsUpdating(true);
    try {
      const updatePayload: FarmUpdateInput = {
        name: editName.trim(),
        state: editState.trim() || undefined,
        district: editDistrict.trim() || undefined,
        village: editVillage.trim() || undefined,
        address: editAddress.trim() || undefined,
        description: editDescription.trim() || undefined,
        total_area: Number(editTotalArea),
        area_unit: editAreaUnit,
        latitude: editLatitude !== '' ? Number(editLatitude) : undefined,
        longitude: editLongitude !== '' ? Number(editLongitude) : undefined,
        location_name:
          editVillage || editDistrict || editState
            ? [editVillage.trim(), editDistrict.trim(), editState.trim()].filter(Boolean).join(', ')
            : undefined,
      };

      const updated = await farmApi.updateFarm(editingFarm.id, updatePayload);
      setFarms((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setEditingFarm(null);
      setListMessage({ type: 'success', text: `Farm "${updated.name}" updated successfully.` });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setEditError(errorObj.response?.data?.detail || errorObj.message || 'Failed to update farm.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Delete Farm submit
  const handleDeleteConfirm = async () => {
    if (!deletingFarm) return;
    setIsDeleting(true);

    try {
      await farmApi.deleteFarm(deletingFarm.id);
      setFarms((prev) => prev.filter((f) => f.id !== deletingFarm.id));
      setListMessage({
        type: 'success',
        text: `Farm "${deletingFarm.name}" and all associated field plots were permanently deleted.`,
      });
      setDeletingFarm(null);
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setListMessage({
        type: 'error',
        text: errorObj.response?.data?.detail || errorObj.message || 'Failed to delete farm.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700">
              Module 1 · Feature 1
            </span>
            <StatusBadge status="live" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Farm Setup & Boundary Configuration
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Register new farm properties, configure field subdivisions, and manage your digital farm registry.
          </p>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex bg-slate-100 p-1 rounded-xl self-start sm:self-auto border border-slate-200/80">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'create'
                ? 'bg-white text-forest-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Plus className="w-3.5 h-3.5" /> Create New Farm
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('manage')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'manage'
                ? 'bg-white text-forest-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" /> Registered Farms ({farms.length})
          </button>
        </div>
      </div>

      {/* List / Global Feedback Message */}
      {listMessage && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center justify-between ${
            listMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {listMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{listMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setListMessage(null)}
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: CREATE NEW FARM */}
      {activeTab === 'create' && (
        <div className="space-y-6">
          {/* Success Banner */}
          {createdFarmId && (
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 shadow-sm animate-fadeIn">
              <div className="flex items-start gap-3.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="text-sm font-bold text-emerald-900">Farm Successfully Saved to PostgreSQL!</h4>
                  <p className="text-xs text-emerald-700 mt-1">
                    Farm <strong>{farmName}</strong> ({totalArea} {areaUnit} · {calculatedAcres} acres) with {plots.length} plots has been persisted with tenant isolation.
                  </p>
                  <div className="mt-3.5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('/digital-twin')}
                      className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
                    >
                      Open 3D Digital Twin <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('manage')}
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-colors flex items-center gap-1.5"
                    >
                      <Building2 className="w-3.5 h-3.5" /> View in Farm Registry
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatedFarmId(null);
                        setFarmName('');
                        setTotalArea(5.0);
                        setPlots([{ id: '1', name: 'Plot 1', area_acres: 1.0, soil_type: 'Medium Black Clay Loam' }]);
                      }}
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-colors"
                    >
                      Create Another Farm
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Creation Form Card */}
          <form onSubmit={handleCreateSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
            {/* Step Visualizer */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-6 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  1
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Farm Identification</div>
                  <div className="text-[10px] text-slate-500">Name, description, land area</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  2
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Location & Geolocation</div>
                  <div className="text-[10px] text-slate-500">State, district, village & GPS</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  3
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Field Subdivisions</div>
                  <div className="text-[10px] text-slate-500">Plots, soil types, boundaries</div>
                </div>
              </div>
            </div>

            {/* Error Banner */}
            {errorMessage && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* SECTION 1: IDENTITY & AREA */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-forest-800 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-emerald-600" /> Section 1: Farm Identification & Land Measurement
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Farm Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    placeholder="e.g. Sahyadri Bio Farm"
                    className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Total Land Area <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      required
                      min="0.1"
                      step="0.1"
                      value={totalArea}
                      onChange={(e) => setTotalArea(parseFloat(e.target.value) || 0)}
                      className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                    <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs shrink-0">
                      <button
                        type="button"
                        onClick={() => setAreaUnit('acres')}
                        className={`px-2.5 py-1.5 rounded-md font-semibold text-[11px] transition-all ${
                          areaUnit === 'acres' ? 'bg-white text-forest-900 shadow-sm' : 'text-slate-500'
                        }`}
                      >
                        Acres
                      </button>
                      <button
                        type="button"
                        onClick={() => setAreaUnit('hectares')}
                        className={`px-2.5 py-1.5 rounded-md font-semibold text-[11px] transition-all ${
                          areaUnit === 'hectares' ? 'bg-white text-forest-900 shadow-sm' : 'text-slate-500'
                        }`}
                      >
                        Hectares
                      </button>
                    </div>
                  </div>
                  {areaUnit === 'hectares' && (
                    <div className="text-[10px] text-emerald-700 mt-1 font-medium">
                      ≈ {calculatedAcres} normalized acres (1 ha = 2.471 ac)
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Farm Description / Agricultural Notes <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your cropping systems, water sources, irrigation methods, or soil management practices..."
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none resize-none"
                />
              </div>
            </div>

            {/* SECTION 2: ADMINISTRATIVE LOCATION & GPS */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-forest-800 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-600" /> Section 2: Location & GPS Geolocation
                </h3>

                <button
                  type="button"
                  onClick={handleDetectGPS}
                  disabled={isDetectingGps}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors self-start sm:self-auto disabled:opacity-50"
                  title="Detect GPS coordinates and automatically populate State, District, Village and Address"
                >
                  {isDetectingGps ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Detecting Location & Address...
                    </>
                  ) : (
                    <>
                      <Crosshair className="w-3.5 h-3.5 text-emerald-700" /> Auto-Detect Location & Full Address
                    </>
                  )}
                </button>
              </div>

              {gpsNotice && (
                <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-[11px] flex items-center gap-2">
                  <Crosshair className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>{gpsNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    State <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    list="state-suggestions"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Maharashtra"
                    className="w-full p-2 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                  <datalist id="state-suggestions">
                    {POPULAR_STATES.map((st) => (
                      <option key={st} value={st} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    District <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g. Nashik"
                    className="w-full p-2 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Village / Town <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder="e.g. Dindori"
                    className="w-full p-2 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Address / Landmark <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Survey No 142/B, Near Canal"
                    className="w-full p-2 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">GPS Lat (°N)</label>
                    <input
                      type="number"
                      step="0.0001"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      placeholder="20.1985"
                      className="w-full p-2 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">GPS Long (°E)</label>
                    <input
                      type="number"
                      step="0.0001"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      placeholder="73.8324"
                      className="w-full p-2 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 3: PLOT SUBDIVISIONS */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-forest-800 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-emerald-600" /> Section 3: Plot Subdivisions ({plots.length} Parcels)
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Subdivided Area: <strong className={totalPlotArea > calculatedAcres ? 'text-amber-600 font-bold' : 'text-slate-800'}>{totalPlotArea.toFixed(1)}</strong> / {calculatedAcres} acres
                    {totalPlotArea > calculatedAcres && (
                      <span className="text-amber-600 ml-1.5">(Notice: Sum of plot areas exceeds declared farm area)</span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddPlot}
                  className="px-3 py-1.5 bg-forest-50 hover:bg-forest-100 text-forest-800 border border-forest-200 text-xs font-bold rounded-xl flex items-center gap-1 transition-colors w-fit"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Another Plot
                </button>
              </div>

              {/* Plot Rows */}
              <div className="space-y-3">
                {plots.map((plot, index) => (
                  <div
                    key={plot.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:border-slate-300 transition-all flex flex-col md:flex-row md:items-center gap-4"
                  >
                    <div className="flex items-center gap-2 md:w-8 shrink-0">
                      <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center">
                        #{index + 1}
                      </span>
                    </div>

                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Plot Name</label>
                        <input
                          type="text"
                          required
                          value={plot.name}
                          onChange={(e) => handleUpdatePlot(plot.id, 'name', e.target.value)}
                          placeholder="e.g. North Plot"
                          className="w-full p-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Area (Acres)</label>
                        <input
                          type="number"
                          required
                          min="0.1"
                          step="0.1"
                          value={plot.area_acres}
                          onChange={(e) => handleUpdatePlot(plot.id, 'area_acres', parseFloat(e.target.value) || 0)}
                          className="w-full p-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Soil Type</label>
                        <select
                          value={plot.soil_type}
                          onChange={(e) => handleUpdatePlot(plot.id, 'soil_type', e.target.value)}
                          className="w-full p-2 text-xs border border-slate-300 rounded-lg bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                        >
                          {COMMON_SOIL_TYPES.map((soil) => (
                            <option key={soil} value={soil}>
                              {soil}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      title="Remove Plot"
                      onClick={() => handleRemovePlot(plot.id)}
                      disabled={plots.length <= 1}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors self-end md:self-center disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Submit Action Bar */}
            <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Sprout className="w-4 h-4 text-emerald-600" />
                Atomic persistence to PostgreSQL tables: <code>farms</code> & <code>farm_fields</code>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 bg-forest-800 hover:bg-forest-900 text-white text-xs font-bold rounded-xl shadow-md flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Persisting to PostgreSQL...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Save Farm & Initialize 3D Twin
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: MANAGE REGISTERED FARMS (FULL CRUD) */}
      {activeTab === 'manage' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Your Registered Farms ({farms.length})
            </h3>
            <button
              type="button"
              onClick={fetchFarms}
              disabled={loadingFarms}
              className="px-3 py-1 bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors"
            >
              {loadingFarms && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Refresh List
            </button>
          </div>

          {loadingFarms ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" /> Loading farm records from PostgreSQL...
            </div>
          ) : farms.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
              <Sprout className="w-8 h-8 text-slate-400 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800">No Farms Registered Yet</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Configure your first farm profile with geographic boundaries and field subdivisions.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="px-4 py-2 bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Set Up First Farm
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {farms.map((farm) => (
                <div
                  key={farm.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm hover:border-slate-300 transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">{farm.name}</h4>
                        <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{farm.location_name || 'Location Unspecified'}</span>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {farm.total_area ? `${farm.total_area} ${farm.area_unit || 'ac'}` : `${farm.total_acres} acres`}
                      </span>
                    </div>

                    {farm.description && (
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        {farm.description}
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-slate-100">
                      <div className="text-slate-500">
                        Plots Subdivided: <strong className="text-slate-800">{farm.plots_count}</strong>
                      </div>
                      <div className="text-slate-500">
                        Total Acres: <strong className="text-slate-800">{farm.total_acres} ac</strong>
                      </div>
                      {farm.latitude !== null && farm.latitude !== undefined && (
                        <div className="text-slate-500 col-span-2 flex items-center gap-1">
                          <Crosshair className="w-3 h-3 text-emerald-600" />
                          <span>GPS: {farm.latitude}° N, {farm.longitude}° E</span>
                        </div>
                      )}
                    </div>

                    {farm.is_location_consistent === false && farm.location_inconsistency_note && (
                      <div className="mt-2.5 p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[10px] flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="font-semibold">GPS Inconsistency:</strong> {farm.location_inconsistency_note}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Farm Card Action Buttons */}
                  <div className="pt-4 mt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('/digital-twin')}
                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-xl transition-colors flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" /> 3D Twin
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(farm)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3 text-slate-500" /> Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeletingFarm(farm)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                        title="Delete Farm"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EDIT FARM MODAL */}
      {editingFarm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Edit Farm Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingFarm(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleUpdateSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Farm Name *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Total Land Area *</label>
                  <input
                    type="number"
                    required
                    min="0.1"
                    step="0.1"
                    value={editTotalArea}
                    onChange={(e) => setEditTotalArea(parseFloat(e.target.value) || 0)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Area Unit</label>
                  <select
                    value={editAreaUnit}
                    onChange={(e) => setEditAreaUnit(e.target.value as 'acres' | 'hectares')}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="acres">Acres</option>
                    <option value="hectares">Hectares</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Location & Geolocation
                </span>
                <button
                  type="button"
                  onClick={handleDetectEditGPS}
                  disabled={isDetectingEditGps}
                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  title="Detect GPS coordinates and automatically populate State, District, Village and Address"
                >
                  {isDetectingEditGps ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" /> Detecting...
                    </>
                  ) : (
                    <>
                      <Crosshair className="w-3 h-3 text-emerald-700" /> Auto-Detect Location & Address
                    </>
                  )}
                </button>
              </div>

              {editGpsNotice && (
                <div className="p-2 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-[11px] flex items-center gap-2">
                  <Crosshair className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>{editGpsNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">State</label>
                  <input
                    type="text"
                    value={editState}
                    onChange={(e) => setEditState(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">District</label>
                  <input
                    type="text"
                    value={editDistrict}
                    onChange={(e) => setEditDistrict(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Village / Town</label>
                  <input
                    type="text"
                    value={editVillage}
                    onChange={(e) => setEditVillage(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Address / Landmark</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Latitude (°N)</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editLatitude}
                    onChange={(e) => setEditLatitude(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Longitude (°E)</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editLongitude}
                    onChange={(e) => setEditLongitude(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingFarm(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {isUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG */}
      {deletingFarm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-sm font-bold text-slate-900">Delete Farm Profile?</h3>
              <p className="text-xs text-slate-500">
                Are you sure you want to delete <strong>{deletingFarm.name}</strong>?
              </p>
              <p className="text-[11px] text-red-600 font-medium">
                All {deletingFarm.plots_count} associated plot subdivisions, boundary geometries, and simulation layers will be permanently removed.
              </p>
            </div>

            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingFarm(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Yes, Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
