# Stage 20 — Fertilizer Recommendation API Integration Report

**Document ID:** `REPORT-STCR-API-INTEGRATION-2026-11-28`  
**Classification:** Backend API Design, Service Orchestration & Integration Verification  
**Author:** Member 2 — Machine Learning & Agricultural AI Specialist  
**Workspace:** `c:\Users\koush\OneDrive\Desktop\agrimind ai`  
**Git Branch:** `feature/member2-crop-intelligence`  
**Date:** November 28, 2026  
**Final Verdict:** **PASS**

---

## Executive Summary

Stage 20 successfully integrates the complete Fertilizer Recommendation Engine into the AgriMind AI FastAPI backend (`http://127.0.0.1:8000/api/v1/fertilizer`). The router exposes two primary endpoints:

1. **`POST /api/v1/fertilizer/recommend`**: A unified recommendation pipeline orchestrating:
   - Soil Test Crop Response (STCR) targeted yield nutrient demand calculation.
   - Stage 17.3 zero-dose and out-of-calibration status discrimination (`APPLICATION_REQUIRED`, `CALCULATED_ZERO_DOSE`, `UNCALIBRATED_EXTRAPOLATION`).
   - Stage 19 commercial fertilizer product optimization (Urea, DAP, MOP, SSP, NPK complexes) with dynamic DAP nitrogen credit offsets and non-negative clamping.
   - Stage 19 crop-specific application split scheduling calibrated to the University of Agricultural Sciences (UAS), Bengaluru Package of Practices.
   - Consolidated agronomic advisories, placement warnings, and primary research citations.
2. **`GET /api/v1/fertilizer/supported-crops`**: A discovery endpoint exposing registered Grade A crops, Karnataka agro-climatic zones, target yield envelopes, mandatory laboratory soil extractant methods (Bray-1 vs. Olsen), and available commercial fertilizer product grades.

The complete backend test suite passed with **154 passed tests, 0 failures, and 0 regressions**.

---

## 1. Endpoints Implemented

### 1.1 `POST /api/v1/fertilizer/recommend`

- **URL:** `/api/v1/fertilizer/recommend`
- **Method:** `POST`
- **Tags:** `Fertilizer Intelligence (Member 2)`
- **Summary:** Calculate STCR Nutrient Demand, Commercial Fertilizer Products, and Split Application Schedule.
- **Request Schema:** `FertilizerRecommendationRequest` (with `extra="forbid"`)
- **Response Schema:** `FertilizerRecommendationResponse`
- **Status Codes:**
  - `200 OK`: Successful end-to-end calculation, commercial optimization, and scheduling.
  - `422 Unprocessable Entity`: Custom domain validation failure (unsupported crop/region, soil method mismatch, out-of-bounds yield/nutrient, extra forbidden fields).
  - `500 Internal Server Error`: Unexpected internal failure (sanitized error envelope without stack trace leakage).

#### Pipeline Flow:
```
                                UNIFIED RECOMMENDATION PIPELINE
                                
   Farmer / API Client
          |
          |  (POST /api/v1/fertilizer/recommend)
          v
   +---------------------------------------------------------------------------------+
   | 1. Input Validation & Deserialization (Pydantic, extra="forbid")                |
   +---------------------------------------------------------------------------------+
          |
          v
   +---------------------------------------------------------------------------------+
   | 2. STCR Nutrient Engine (service.py)                                            |
   |    - Target Yield Conversion: t/ha -> q/ha                                      |
   |    - Extractant Validation: Bray-1 (Maize) vs Olsen (Ragi, Rice)                |
   |    - Linear Equation Execution: FN, FP2O5, FK2O                                 |
   |    - Zero-Dose Evaluation: CALCULATED_ZERO_DOSE vs UNCALIBRATED_EXTRAPOLATION   |
   +---------------------------------------------------------------------------------+
          |
          v
   +---------------------------------------------------------------------------------+
   | 3. Commercial Product Optimizer (product_optimizer.py)                          |
   |    - DAP, Urea, MOP / SSP / NPK Complex Sizing                                  |
   |    - Dynamic DAP Nitrogen Deduction: N_rem = N_target - (Q_DAP * 0.18)          |
   |    - Non-Negative Product Clamping (Q >= 0.0)                                    |
   |    - Mass-Balance Verification: Target vs Supplied vs Balance                   |
   +---------------------------------------------------------------------------------+
          |
          v
   +---------------------------------------------------------------------------------+
   | 4. Application Scheduling Engine (application_schedule.py)                      |
   |    - Crop-Specific Splits: Basal vs Top-Dressing Stages (UAS Bengaluru PoP)     |
   |    - Exact Mass Conservation: Sum of Stage Quantities == Optimizer Total        |
   +---------------------------------------------------------------------------------+
          |
          v
   +---------------------------------------------------------------------------------+
   | 5. Unified Response Assembly & Advisory Consolidation                           |
   +---------------------------------------------------------------------------------+
```

### 1.2 `GET /api/v1/fertilizer/supported-crops`

- **URL:** `/api/v1/fertilizer/supported-crops`
- **Method:** `GET`
- **Tags:** `Fertilizer Intelligence (Member 2)`
- **Summary:** List Supported Fertilizer Recommendation Crops, Calibration Boundaries, and Soil Methods.
- **Response Schema:** `SupportedFertilizerCropsResponse`
- **Status Codes:** `200 OK`, `500 Internal Server Error`

#### Response Content:
Exposes all 3 registered Grade A crops:
- **Hybrid Maize (`EQ-MAIZE-01`):** Zone 6 (Southern Dry Zone), Alfisols, Yield 5.0–8.0 t/ha, Bray-1 Phosphorus mandatory, Inorganics strictly (No FYM deduction).
- **Finger Millet (`EQ-RAGI-01`):** Zone 5 (Eastern Dry Zone), Alfisols, Yield 2.5–4.5 t/ha, Olsen Phosphorus mandatory, Supports FYM (0–10 t/ha).
- **Aerobic Rice (`EQ-RICE-01`):** Zone 5 (Eastern Dry Zone), Alfisols, Yield 3.5–6.5 t/ha, Olsen Phosphorus mandatory, Supports FYM (0–10 t/ha).
- Commercial strategies: `DAP_UREA_MOP`, `SSP_UREA_MOP`, `NPK_COMPLEX`.
- Commercial products: `UREA`, `DAP`, `MOP`, `SSP`, `NPK_10_26_26`, `NPK_12_32_16`, `NPK_20_20_0_13`, `NPK_17_17_17`, `NPK_14_35_14`.

---

## 2. Pydantic Schemas

Implemented in `backend/app/schemas/fertilizer_products.py` and cleanly re-exported in `backend/app/schemas/fertilizer.py`:

### 2.1 Request Schema (`FertilizerRecommendationRequest`)
```python
class FertilizerRecommendationRequest(BaseModel):
  model_config = ConfigDict(
      extra="forbid",
      json_schema_extra={
          "example": {
              "crop": "Hybrid Maize",
              "state": "Karnataka",
              "zone": "Zone 6 (Southern Dry Zone)",
              "soil_type": "Red Sandy Loam",
              "target_yield_t_ha": 6.0,
              "soil_nitrogen_kgha": 280.0,
              "soil_phosphorus_kgha": 32.0,
              "soil_potassium_kgha": 220.0,
              "nitrogen_method": "kmno4_n",
              "phosphorus_method": "bray_p1",
              "potassium_method": "nh4oac_k",
              "fym_applied_t_ha": 0.0,
              "strategy": "DAP_UREA_MOP",
              "complex_product_id": None,
          }
      },
  )

  crop: str = Field(..., min_length=2, max_length=60)
  state: str = Field(default="Karnataka", min_length=2, max_length=60)
  zone: Optional[str] = Field(default=None)
  soil_type: Optional[str] = Field(default="Red Sandy Loam")
  target_yield_t_ha: float = Field(..., gt=0.0, le=20.0)
  soil_nitrogen_kgha: float = Field(..., ge=0.0, le=1000.0)
  soil_phosphorus_kgha: float = Field(..., ge=0.0, le=300.0)
  soil_potassium_kgha: float = Field(..., ge=0.0, le=1200.0)
  nitrogen_method: NitrogenMethod = Field(default=NitrogenMethod.KMNO4_N)
  phosphorus_method: PhosphorusMethod = Field(...)
  potassium_method: PotassiumMethod = Field(default=PotassiumMethod.NH4OAC_K)
  fym_applied_t_ha: float = Field(default=0.0, ge=0.0, le=50.0)
  strategy: FertilizerStrategy = Field(default=FertilizerStrategy.DAP_UREA_MOP)
  complex_product_id: Optional[str] = Field(default=None)
```

### 2.2 Response Schema (`FertilizerRecommendationResponse`)
```python
class FertilizerRecommendationResponse(BaseModel):
  success: bool = Field(default=True)
  crop: str
  equation_id: str
  state: str
  zone: str
  soil_order: str
  target_yield_t_ha: float
  target_yield_q_ha: float
  fym_applied_t_ha: float
  stcr_nutrient_demand: FertilizerNutrientResponse
  product_optimization: ProductOptimizationResult
  application_schedule: Optional[CropApplicationSchedule] = None
  advisories: List[str] = Field(default_factory=list)
  citation: str
```

---

## 3. Validation, Error Handling & Security

### 3.1 Custom Domain Error Mapping
All domain exceptions raised by the engine are translated into structured HTTP 422 JSON envelopes:

| Exception Class | HTTP Status | Error Code | Example Detail Message |
| :--- | :--- | :--- | :--- |
| `UnsupportedCropError` | `422 Unprocessable` | `UNSUPPORTED_CROP` | `"Crop 'Sugarcane' is not supported by the verified STCR equation registry."` |
| `UnsupportedRegionError` | `422 Unprocessable` | `UNSUPPORTED_REGION` | `"State 'Punjab' is not supported for crop 'Hybrid Maize'."` |
| `SoilMethodMismatchError` | `422 Unprocessable` | `SOIL_METHOD_MISMATCH` | `"Soil test method mismatch for Phosphorus: Equation 'EQ-MAIZE-01' (Hybrid Maize) requires 'bray_p1', but 'olsen_p' was provided."` |
| `YieldTargetBoundaryError` | `422 Unprocessable` | `YIELD_TARGET_OUT_OF_BOUNDS` | `"Target yield 3.0 t/ha is outside the verified calibration bounds [5.0, 8.0] t/ha for Hybrid Maize (EQ-MAIZE-01)."` |
| `SoilNutrientBoundaryError`| `422 Unprocessable` | `SOIL_NUTRIENT_OUT_OF_BOUNDS`| `"Soil Nitrogen value 1500.0 kg/ha is outside plausible physical arable limits [20.0, 750.0] kg/ha."` |
| `ValueError` | `422 Unprocessable` | `INVALID_FERTILIZER_INPUT` | `"Unsupported NPK complex product: 'INVALID_999'."` |
| Pydantic `ValidationError` | `422 Unprocessable` | Standard FastAPI error | Extra forbidden fields or type mismatch rejected. |

### 3.2 Information Disclosure Protection
Unexpected runtime exceptions trigger `logger.error(..., exc_info=True)` for internal log files, but return a sanitized client envelope:
```json
{
  "detail": {
    "code": "FERTILIZER_RECOMMENDATION_ERROR",
    "message": "An unexpected error occurred during fertilizer recommendation calculation."
  }
}
```
Internal stack traces and library versions are never exposed to the client.

### 3.3 Authentication Behavior
- In accordance with existing project conventions in `backend/app/api/v1/routes/crops.py` and `backend/app/api/v1/routes/yield_prediction.py`, the fertilizer endpoints support public access for farmers.
- Optional Bearer token authentication is supported via `get_current_user_optional`. Valid JWT tokens are parsed to extract user context, while unauthenticated or anonymous requests execute seamlessly.

---

## 4. Test Verification and Coverage

A dedicated test suite `backend/tests/test_fertilizer_api.py` was implemented containing **19 automated tests**:

### 4.1 Test Class Breakdown
1. `TestFertilizerMetadataEndpoint` (2 tests):
   - `test_get_supported_crops_returns_200_and_all_crops`: Verifies HTTP 200, 3 crops, strategies, and products.
   - `test_supported_crop_detail_attributes`: Verifies Bray-1 requirement for Maize and yield ranges.
2. `TestFertilizerRecommendSuccess` (3 tests):
   - `test_hybrid_maize_recommendation_success`: End-to-end verification of Maize (FN=112.80, FP=56.44, FK=44.80, DAP, Urea, MOP, 2 split stages).
   - `test_finger_millet_recommendation_success`: End-to-end verification of Ragi with FYM.
   - `test_aerobic_rice_recommendation_success`: End-to-end verification of Aerobic Rice with 3 physiological split stages.
3. `TestFertilizerValidationRejections` (7 tests):
   - `test_unsupported_crop_rejected_with_422`: Rejects unsupported crops (e.g., Sugarcane).
   - `test_unsupported_region_rejected_with_422`: Rejects non-Karnataka states (e.g., Punjab).
   - `test_maize_rejects_olsen_phosphorus_method`: Rejects Olsen for Maize (`bray_p1` mandatory).
   - `test_ragi_rejects_bray_phosphorus_method`: Rejects Bray-1 for Ragi (`olsen_p` mandatory).
   - `test_target_yield_below_minimum_rejected_with_422`: Rejects yields below calibration minimum.
   - `test_target_yield_above_maximum_rejected_with_422`: Rejects yields above calibration maximum.
   - `test_extra_forbidden_fields_rejected_with_422`: Enforces `extra="forbid"`.
4. `TestZeroDoseAndCalibrationAPI` (2 tests):
   - `test_aerobic_rice_potassium_zero_dose_api`: Verifies `CALCULATED_ZERO_DOSE`, 0.0 kg/ha recommended dose, 0.0 MOP product allocation, and absence of misleading omission claims.
   - `test_out_of_calibration_soil_test_api`: Verifies `UNCALIBRATED_EXTRAPOLATION` when soil test exceeds calibration ceiling.
5. `TestProductOptimizerStrategiesAPI` (2 tests):
   - `test_ssp_urea_mop_strategy_api`: Verifies SSP straight fertilizer allocation and sulfur advisories.
   - `test_npk_complex_strategy_api`: Verifies NPK complex allocation (e.g., `NPK_10_26_26`).
6. `TestFertilizerAuthenticationBehavior` (3 tests):
   - `test_unauthenticated_request_succeeds`: Validates public farmer access.
   - `test_authenticated_request_with_valid_token_succeeds`: Validates JWT Bearer authorization.
   - `test_authenticated_metadata_request_with_valid_token_succeeds`: Validates metadata with token.

### 4.2 Test Execution Output
```
Command: python -m pytest tests/test_fertilizer_api.py -v
Result: 19 passed in 2.33s

Command: python -m pytest -q (Complete Backend Test Suite)
Result: 154 passed in 31.95s
Total Test Regressions: 0
```

---

## 5. Invariance Confirmation

In accordance with Stage 20 restrictions:
- **STCR Equations & Calibration Limits:** Strictly invariant. Hybrid Maize, Finger Millet, and Aerobic Rice retain their exact Stage 16.3 coefficients in `backend/app/modules/fertilizer_engine/registry.py`.
- **Status Taxonomy:** `APPLICATION_REQUIRED`, `CALCULATED_ZERO_DOSE`, and `UNCALIBRATED_EXTRAPOLATION` strictly preserved in `backend/app/schemas/fertilizer.py`.
- **Stage 19 Optimizer & Scheduling:** Untouched. Mass balances, DAP nitrogen deductions, and UAS Bengaluru split stages are preserved without alteration.
- **Frontend & Git Invariance:** No frontend code modified; no git commits, pushes, or merges performed.

---

## 6. Final Verdict

### **PASS**

All requirements of Stage 20 have been completely achieved:
- RESTful endpoints implemented and registered under `/api/v1/fertilizer`.
- Pydantic models enforce strict typing, validation boundaries, and `extra="forbid"`.
- Clean error translation prevents stack trace leaks while returning meaningful agronomic diagnostics.
- Full compatibility with existing authentication and middleware.
- 154/154 tests passing across the backend suite.
