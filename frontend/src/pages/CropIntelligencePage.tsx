import React, { useState } from 'react';
import { Sprout, Upload, AlertCircle, ShieldAlert, Layers } from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { CropRecommendationForm } from '../modules/crop-intelligence/CropRecommendationForm';
import { CropRecommendationResults } from '../modules/crop-intelligence/CropRecommendationResults';
import { cropApi } from '../services/cropApi';
import { CropRecommendationRequest, CropRecommendationData } from '../types/crops';

export const CropIntelligencePage: React.FC = () => {
  const [resultData, setResultData] = useState<CropRecommendationData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleRecommend = async (params: CropRecommendationRequest) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await cropApi.recommendCrops(params);
      if (response.status === 'success' && response.data) {
        setResultData(response.data);
      } else {
        setError('Received an unexpected response format from the recommendation server.');
      }
    } catch (err: any) {
      console.error('Crop recommendation error:', err);
      const serverMessage =
        err.response?.data?.error?.message ||
        err.response?.data?.detail?.message ||
        err.message ||
        'Failed to connect to the Crop Recommendation service. Ensure the backend is running.';
      setError(serverMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setResultData(null);
    setError(null);
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700">
            Module 2 · Member 2 Active Deliverable
          </span>
          <StatusBadge status="connected" />
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
          Crop Intelligence & Environmental Intelligence
        </h1>
        <p className="text-xs text-slate-500 mt-1 max-w-3xl">
          Agricultural machine learning system providing soil-adaptive crop recommendations,
          micro-climatic envelope matching, laboratory soil health parsing, and disease diagnostics.
        </p>
      </div>

      {/* Main Active Feature: Smart Crop Recommendation (Deliverable D11) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-forest-600" />
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
              Crop Recommendation
            </h2>
          </div>
          <span className="text-[11px] font-semibold text-forest-800 bg-forest-50 px-2.5 py-0.5 rounded-full border border-forest-100">
            Active ML Service (Random Forest v1.0.0)
          </span>
        </div>

        {resultData ? (
          <CropRecommendationResults data={resultData} onReset={handleReset} />
        ) : (
          <CropRecommendationForm
            onSubmit={handleRecommend}
            isLoading={isLoading}
            error={error}
          />
        )}
      </section>

      {/* Secondary Roadmap Deliverables (Upcoming in Member 2 Roadmap) */}
      <section className="space-y-4 pt-4 border-t border-slate-200/80">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-slate-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Upcoming Deliverables in Module 2
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Soil Health Card Analyzer (D12) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-lime-50 text-lime-700">
                <Sprout className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Soil Health Analysis</h4>
                <p className="text-[10px] text-slate-500">Deliverable D12 (Next Stage)</p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Nitrogen (N):</span>
                <span className="font-bold text-amber-600">140 kg/ha (Low)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phosphorus (P):</span>
                <span className="font-bold text-emerald-600">35 kg/ha (Medium)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Potassium (K):</span>
                <span className="font-bold text-emerald-600">210 kg/ha (Good)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Soil pH:</span>
                <span className="font-bold text-slate-800">6.8 (Neutral)</span>
              </div>
            </div>
            <button
              disabled
              className="w-full py-2 bg-slate-100 text-slate-400 rounded-xl text-xs font-bold cursor-not-allowed"
            >
              Scheduled for Feature 2
            </button>
          </div>

          {/* Leaf Disease Diagnosis Proxy (D14) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-700">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Disease Diagnostic Proxy</h4>
                <p className="text-[10px] text-slate-500">Deliverable D14 (Pending Audit)</p>
              </div>
            </div>

            <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
              <Upload className="w-6 h-6 mx-auto mb-2 text-slate-400" />
              <span className="font-semibold text-slate-700">Upload leaf photo</span>
              <p className="text-[10px] text-slate-400 mt-0.5">Scheduled for Feature 5</p>
            </div>

            <div className="text-[11px] text-slate-500">
              Audit Checklist status: Predecessor KisanSathi endpoint verification pending.
            </div>
          </div>

          {/* Multi-Task ML Experimental Protocol (D18) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Multi-Task ML Engine</h4>
                <p className="text-[10px] text-slate-500">Deliverable D18 (Experimental)</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Joint neural network architecture undergoing comparative evaluation against single-task gradient boosting models.
            </p>

            <div className="p-3 rounded-xl bg-forest-50 text-forest-800 text-[11px] leading-relaxed">
              Target Tasks: Crop Suitability (Completed), Yield, Fertilizer, Irrigation, and Risk.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
