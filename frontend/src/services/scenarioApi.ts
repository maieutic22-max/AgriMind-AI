import { apiClient } from './api';
import {
  WhatIfScenario,
  WhatIfScenarioInput,
  FarmBaselineData,
  ScenarioComparisonResult,
  ScenarioSimulationResult,
  ScenarioSimulationInput,
  ScenarioGrowthComparisonResult,
} from '../types';
import { profitabilityApi } from './profitabilityApi';
import { CropBaselineBenchmark } from '../types/profitability';

export const scenarioApi = {
  /**
   * Loads the real stored farm and plot baseline:
   * - Farm name, area, coordinates
   * - Current crop, variety, soil, irrigation
   * - Historical operational expenses aggregated from Member 3 ledger
   * - Scientific GDD phenological duration from Member 1 models
   */
  async getFarmBaseline(farmId: string, plotId?: string): Promise<FarmBaselineData> {
    const params: Record<string, string> = { farm_id: farmId };
    if (plotId) {
      params.plot_id = plotId;
    }
    const res = await apiClient.get<FarmBaselineData>('/scenarios/baseline', { params });
    return res.data;
  },

  /**
   * Retrieves all hypothetical scenarios for a farm owned by the authenticated farmer.
   */
  async getScenarios(farmId?: string): Promise<WhatIfScenario[]> {
    const params = farmId ? { farm_id: farmId } : {};
    const res = await apiClient.get<WhatIfScenario[]>('/scenarios', { params });
    return res.data;
  },

  /**
   * Retrieves a single scenario by ID.
   */
  async getScenarioById(id: string): Promise<WhatIfScenario> {
    const res = await apiClient.get<WhatIfScenario>(`/scenarios/${id}`);
    return res.data;
  },

  /**
   * Creates a hypothetical farming scenario.
   * Guaranteed never to modify actual Farm or FarmField records in PostgreSQL.
   */
  async createScenario(input: WhatIfScenarioInput): Promise<WhatIfScenario> {
    const res = await apiClient.post<WhatIfScenario>('/scenarios', input);
    return res.data;
  },

  /**
   * Updates an existing hypothetical scenario.
   */
  async updateScenario(id: string, input: Partial<WhatIfScenarioInput>): Promise<WhatIfScenario> {
    const res = await apiClient.put<WhatIfScenario>(`/scenarios/${id}`, input);
    return res.data;
  },

  /**
   * Deletes a scenario.
   */
  async deleteScenario(id: string): Promise<void> {
    await apiClient.delete(`/scenarios/${id}`);
  },

  /**
   * Duplicates an existing scenario for rapid A/B parameter exploration.
   */
  async duplicateScenario(id: string): Promise<WhatIfScenario> {
    const res = await apiClient.post<WhatIfScenario>(`/scenarios/${id}/duplicate`);
    return res.data;
  },

  /**
   * Performs side-by-side comparison between the actual baseline and 1-5 alternative scenarios.
   */
  async compareScenarios(
    farmId: string,
    scenarioIds: string[],
    plotId?: string
  ): Promise<ScenarioComparisonResult> {
    const payload = {
      farm_id: farmId,
      plot_id: plotId || undefined,
      scenario_ids: scenarioIds,
    };
    const res = await apiClient.post<ScenarioComparisonResult>('/scenarios/compare', payload);
    return res.data;
  },

  /**
   * Reuses Member 3's benchmark catalog for pre-filling input costs & MSP selling prices.
   */
  async getBenchmarks(): Promise<CropBaselineBenchmark[]> {
    return profitabilityApi.getBenchmarks();
  },

  /**
   * Runs scientific agricultural growth simulation for a saved hypothetical scenario.
   */
  async simulateSavedScenario(scenarioId: string): Promise<ScenarioSimulationResult> {
    const res = await apiClient.post<ScenarioSimulationResult>(`/scenarios/${scenarioId}/simulate`);
    return res.data;
  },

  /**
   * Runs ad-hoc growth simulation for an unsaved scenario input without persisting to database.
   */
  async simulateAdhocScenario(input: ScenarioSimulationInput): Promise<ScenarioSimulationResult> {
    const res = await apiClient.post<ScenarioSimulationResult>('/scenarios/simulate', input);
    return res.data;
  },

  /**
   * Compares phenological growth timelines and harvest windows between baseline and up to 5 scenarios.
   */
  async compareScenarioGrowth(
    farmId: string,
    scenarioIds: string[],
    plotId?: string
  ): Promise<ScenarioGrowthComparisonResult> {
    const payload = {
      farm_id: farmId,
      plot_id: plotId || undefined,
      scenario_ids: scenarioIds,
    };
    const res = await apiClient.post<ScenarioGrowthComparisonResult>('/scenarios/compare-growth', payload);
    return res.data;
  },
};

