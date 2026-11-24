import React, { useState } from 'react';
import { Sprout, TrendingUp, AlertCircle, Layers, ShieldCheck } from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';

// Crop Recommendation (Feature 1)
import { CropRecommendationForm } from '../modules/crop-intelligence/CropRecommendationForm';
import { CropRecommendationResults } from '../modules/crop-intelligence/CropRecommendationResults';
import { cropApi } from '../services/cropApi';
import { CropRecommendationRequest, CropRecommendationData } from '../types/crops';

// Crop Yield Prediction (Feature 2)
import { CropYieldForm } from '../modules/crop-intelligence/CropYieldForm';
import { CropYieldResults } from '../modules/crop-intelligence/CropYieldResults';
import { yieldApi } from '../services/yieldApi';
import { CropYieldPredictRequest, CropYieldData } from '../types/yield';

export const CropIntelligencePage: React.FC = () => {
  // Active Tab: 'recommendation' | 'yield'
  const [activeTab, setActiveTab] = useState<'recommendation' | 'yield'>('recommendation');

  // Feature 1: Crop Recommendation State
  const [recommendationResult, setRecommendationResult] = useState<CropRecommendationData | null>(null);
  const [isRecommendationLoading, setIsRecommendationLoading] = useState<boolean>(false);
  const [recommendationError, setRecommendationError] = useState<string | null>(null);

  // Feature 2: Crop Yield Prediction State
  const [yieldResult, setYieldResult] = useState<CropYieldData | null>(null);
  const [isYieldLoading, setIsYieldLoading] = useState<boolean>(false);
  const [yieldError, setYieldError] = useState<string | null>(null);

  // Feature 1 Handler
  const handleRecommend = async (params: CropRecommendationRequest) => {
    setIsRecommendationLoading(true);
    setRecommendationError(null);
    try {
      const response = await cropApi.recommendCrops(params);
      if (response.status === 'success' && response.data) {
        setRecommendationResult(response.data);
      } else {
        setRecommendationError('Received an unexpected response format from the recommendation server.');
      }
    } catch (err: any) {
      console.error('Crop recommendation error:', err);
      const serverMessage =
        err.response?.data?.error?.message ||
        err.response?.data?.detail?.message ||
        err.message ||
        'Failed to connect to the Crop Recommendation service. Ensure the backend is running.';
      setRecommendationError(serverMessage);
    } finally {
      setIsRecommendationLoading(false);
    }
  };

  const handleResetRecommendation = () => {
    setRecommendationResult(null);
    setRecommendationError(null);
  };

  // Feature 2 Handler
  const handlePredictYield = async (params: CropYieldPredictRequest) => {
    setIsYieldLoading(true);
    setYieldError(null);
    try {
      const response = await yieldApi.predictYield(params);
      if (response.status === 'success' && response.data) {
        setYieldResult(response.data);
      } else {
        setYieldError('Received an unexpected response format from the yield prediction server.');
      }
    } catch (err: any) {
      console.error('Crop yield prediction error:', err);
      const serverMessage =
        err.response?.data?.detail?.message ||
        err.response?.data?.message ||
        err.message ||
        'Failed to connect to the Crop Yield Prediction service. Ensure the backend is running.';
      setYieldError(serverMessage);
    } finally {
      setIsYieldLoading(false);
    }
  };

  const handleResetYield = () => {
    setYieldResult(null);
    setYieldError(null);
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-2">
          <StatusBadge status="connected" />
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
          Crop Intelligence & Environmental Intelligence
        </h1>
        <p className="text-xs text-slate-500 mt-1 max-w-3xl">
          Agricultural machine learning system providing soil-adaptive crop recommendations,
          harvest yield forecasting (t/ha), micro-climatic envelope matching, and agro-climatic risk analysis.
        </p>
      </div>

      {/* Feature Switcher Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-2 sm:space-x-4" aria-label="Crop Intelligence Modules">
          {/* Tab 1: Crop Recommendation */}
          <button
            type="button"
            onClick={() => setActiveTab('recommendation')}
            className={`flex items-center gap-2 py-3 px-3 sm:px-4 font-bold text-xs border-b-2 transition-all cursor-pointer ${
              activeTab === 'recommendation'
                ? 'border-forest-600 text-forest-700 bg-forest-50/40 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <Sprout className="w-4 h-4" />
            <span>Crop Recommendation</span>
            <span className="hidden sm:inline-block text-[10px] font-semibold bg-forest-50 text-forest-800 px-2 py-0.5 rounded-full border border-forest-100">
              Random Forest
            </span>
          </button>

          {/* Tab 2: Crop Yield Prediction */}
          <button
            type="button"
            onClick={() => setActiveTab('yield')}
            className={`flex items-center gap-2 py-3 px-3 sm:px-4 font-bold text-xs border-b-2 transition-all cursor-pointer ${
              activeTab === 'yield'
                ? 'border-forest-600 text-forest-700 bg-forest-50/40 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Crop Yield Prediction</span>
            <span className="hidden sm:inline-block text-[10px] font-semibold bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-100">
              XGBoost (t/ha)
            </span>
          </button>
        </nav>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* ACTIVE TAB CONTENT */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'recommendation' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-forest-600" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
                Soil-Adaptive Crop Recommendation
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-forest-800 bg-forest-50 px-2.5 py-0.5 rounded-full border border-forest-100">
              Active ML Service (Random Forest v1.0.0)
            </span>
          </div>

          {recommendationResult ? (
            <CropRecommendationResults
              data={recommendationResult}
              onReset={handleResetRecommendation}
            />
          ) : (
            <CropRecommendationForm
              onSubmit={handleRecommend}
              isLoading={isRecommendationLoading}
              error={recommendationError}
            />
          )}
        </section>
      )}

      {activeTab === 'yield' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-600" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
                Continuous Crop Yield Prediction (t/ha)
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-100">
              Active ML Service (XGBoost Regressor v1.0.0)
            </span>
          </div>

          {yieldResult ? (
            <CropYieldResults
              data={yieldResult}
              onReset={handleResetYield}
            />
          ) : (
            <CropYieldForm
              onSubmit={handlePredictYield}
              isLoading={isYieldLoading}
              error={yieldError}
            />
          )}
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* SECONDARY & ARCHITECTURAL INTELLIGENCE OVERVIEW */}
      {/* ------------------------------------------------------------- */}
      <section className="space-y-4 pt-4 border-t border-slate-200/80">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-slate-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Module 2 Intelligence Architecture
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Crop Intelligence Deployment Status */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Operational ML Engines</h4>
                <p className="text-[10px] text-slate-500">Member 2 Production Deliverables</p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-slate-600 font-medium">1. Crop Recommendation:</span>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-[10px] border border-emerald-200">
                  Live (RF 99.55% Acc)
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600 font-medium">2. Crop Yield Forecasting:</span>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-[10px] border border-emerald-200">
                  Live (XGBoost R² 0.906)
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600 font-medium">3. Data Leakage Guards:</span>
                <span className="font-bold text-forest-700 bg-forest-50 px-2 py-0.5 rounded text-[10px] border border-forest-200">
                  Production Banned
                </span>
              </div>
            </div>
          </div>

          {/* Research & Multi-Task ML Experimental Protocol */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Advanced Research Roadmap</h4>
                <p className="text-[10px] text-slate-500">Crop & Environmental Intelligence</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Multi-task neural network architectures undergoing comparative forensic benchmarking against dedicated gradient-boosted ensembles.
            </p>

            <div className="p-3 rounded-xl bg-forest-50 text-forest-800 text-[11px] leading-relaxed">
              Active Domains: Recommendation (Live), Yield (t/ha, Live), Multi-Crop Optimization, and Climate Stress Scenarios.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
