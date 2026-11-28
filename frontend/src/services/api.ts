import axios, { AxiosError } from 'axios';
import {
  HealthResponse,
  SystemInfoResponse,
  Farm,
  Plot,
  FarmCreateInput,
  FarmUpdateInput,
  PlotCreateInput,
  FarmWeatherResponse,
  CropGrowthPrediction,
  PlotAgriculturalInput,
  FarmIrrigationPlan,
  FieldIrrigationRecommendation,
  IrrigationRecordCreate,
  IrrigationRecord,
  FarmActiveEquipment,
  FarmLayoutResponse,
  FarmLayoutUpdateRequest,
  SpatialValidationResult,
  ReverseGeocodeResult,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor to attach JWT token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('agrimind_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for unified error formatting
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('agrimind_token');
    }
    return Promise.reject(error);
  }
);

// Health & System API Services
export const systemApi = {
  async getHealth(): Promise<HealthResponse> {
    const response = await apiClient.get<HealthResponse>('/health');
    return response.data;
  },

  async getSystemInfo(): Promise<SystemInfoResponse> {
    const response = await apiClient.get<SystemInfoResponse>('/system/info');
    return response.data;
  },
};

// Authentication Service Placeholder
export const authApi = {
  async login(email: string, password: string) {
    const response = await apiClient.post('/auth/login', { email, password });
    return response.data;
  },

  async register(data: { email: string; password: string; full_name: string; role?: string }) {
    const response = await apiClient.post('/auth/register', data);
    return response.data;
  },
};

// Digital Twin & Farm Management API Services (Member 1)
export const farmApi = {
  async createFarm(data: FarmCreateInput): Promise<Farm> {
    const res = await apiClient.post<{ data: Farm }>('/farms', data);
    return res.data.data;
  },

  async getFarms(): Promise<Farm[]> {
    const res = await apiClient.get<{ data: Farm[] }>('/farms');
    return res.data.data;
  },

  async getFarmById(farmId: string): Promise<Farm> {
    const res = await apiClient.get<{ data: Farm }>(`/farms/${farmId}`);
    return res.data.data;
  },

  async reverseGeocode(latitude: number, longitude: number): Promise<ReverseGeocodeResult> {
    const res = await apiClient.get<{ success: boolean; data: ReverseGeocodeResult }>(
      `/farms/reverse-geocode?latitude=${latitude}&longitude=${longitude}`
    );
    return res.data.data;
  },

  async updateFarm(farmId: string, data: FarmUpdateInput): Promise<Farm> {
    const res = await apiClient.put<{ data: Farm }>(`/farms/${farmId}`, data);
    return res.data.data;
  },

  async deleteFarm(farmId: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/farms/${farmId}`);
    return res.data;
  },

  async createPlot(farmId: string, data: PlotCreateInput): Promise<Plot> {
    const res = await apiClient.post<{ data: Plot }>(`/farms/${farmId}/plots`, data);
    return res.data.data;
  },

  async getPlots(farmId: string): Promise<Plot[]> {
    const res = await apiClient.get<{ data: Plot[] }>(`/farms/${farmId}/plots`);
    return res.data.data;
  },

  async getPlotById(plotId: string): Promise<Plot> {
    const res = await apiClient.get<{ data: Plot }>(`/plots/${plotId}`);
    return res.data.data;
  },

  async updatePlot(plotId: string, data: Partial<PlotCreateInput>): Promise<Plot> {
    const res = await apiClient.put<{ data: Plot }>(`/plots/${plotId}`, data);
    return res.data.data;
  },

  async deletePlot(plotId: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/plots/${plotId}`);
    return res.data;
  },

  async getFarmWeather(farmId: string): Promise<FarmWeatherResponse> {
    const res = await apiClient.get<{ success: boolean; data: FarmWeatherResponse }>(`/farms/${farmId}/weather`);
    return res.data.data;
  },

  async getPlotGrowth(plotId: string): Promise<CropGrowthPrediction> {
    const res = await apiClient.get<{ success: boolean; data: CropGrowthPrediction }>(`/plots/${plotId}/growth`);
    return res.data.data;
  },

  async getFarmGrowth(farmId: string): Promise<CropGrowthPrediction[]> {
    const res = await apiClient.get<{ success: boolean; data: CropGrowthPrediction[] }>(`/farms/${farmId}/growth`);
    return res.data.data;
  },

  async updatePlotAgriculture(plotId: string, data: PlotAgriculturalInput): Promise<Plot> {
    const res = await apiClient.put<{ success: boolean; data: Plot }>(`/plots/${plotId}/agriculture`, data);
    return res.data.data;
  },

  async getFarmIrrigationPlan(farmId: string): Promise<FarmIrrigationPlan> {
    const res = await apiClient.get<{ success: boolean; data: FarmIrrigationPlan }>(`/farms/${farmId}/irrigation`);
    return res.data.data;
  },

  async getPlotIrrigation(farmId: string, plotId: string): Promise<FieldIrrigationRecommendation> {
    const res = await apiClient.get<{ success: boolean; data: FieldIrrigationRecommendation }>(`/farms/${farmId}/plots/${plotId}/irrigation`);
    return res.data.data;
  },

  async logIrrigationRecord(farmId: string, plotId: string, data: IrrigationRecordCreate): Promise<IrrigationRecord> {
    const res = await apiClient.post<{ success: boolean; data: IrrigationRecord }>(`/farms/${farmId}/plots/${plotId}/irrigation/record`, data);
    return res.data.data;
  },

  async getPlotIrrigationHistory(farmId: string, plotId: string): Promise<IrrigationRecord[]> {
    const res = await apiClient.get<{ success: boolean; data: IrrigationRecord[] }>(`/farms/${farmId}/plots/${plotId}/irrigation/history`);
    return res.data.data;
  },

  async getFarmIrrigationHistory(farmId: string): Promise<IrrigationRecord[]> {
    const res = await apiClient.get<{ success: boolean; data: IrrigationRecord[] }>(`/farms/${farmId}/irrigation/history`);
    return res.data.data;
  },

  async getFarmActiveEquipment(farmId: string): Promise<FarmActiveEquipment> {
    const res = await apiClient.get<{ success: boolean; data: FarmActiveEquipment }>(`/farms/${farmId}/equipment/active`);
    return res.data.data;
  },

  async getFarmLayout(farmId: string): Promise<FarmLayoutResponse> {
    const res = await apiClient.get<{ success: boolean; data: FarmLayoutResponse }>(`/farms/${farmId}/layout`);
    return res.data.data;
  },

  async updateFarmLayout(farmId: string, layout: FarmLayoutUpdateRequest): Promise<FarmLayoutResponse> {
    const res = await apiClient.put<{ success: boolean; data: FarmLayoutResponse }>(`/farms/${farmId}/layout`, layout);
    return res.data.data;
  },

  async validateFarmLayout(farmId: string, layout: FarmLayoutUpdateRequest): Promise<SpatialValidationResult> {
    const res = await apiClient.post<{ success: boolean; data: SpatialValidationResult }>(`/farms/${farmId}/layout/validate`, layout);
    return res.data.data;
  },

  async resetFarmLayout(farmId: string): Promise<FarmLayoutResponse> {
    const res = await apiClient.post<{ success: boolean; data: FarmLayoutResponse }>(`/farms/${farmId}/layout/reset`);
    return res.data.data;
  },
};
