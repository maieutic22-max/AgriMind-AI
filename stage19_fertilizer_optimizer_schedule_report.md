# Stage 19 — Commercial Fertilizer Product Optimizer & Application Scheduling Report

**Document ID:** `REPORT-STCR-OPTIMIZER-SCHED-2026-11-28`  
**Classification:** Software Design, Mathematical Optimization & Agronomic Scheduling Verification  
**Author:** Member 2 — Machine Learning & Agricultural AI Specialist  
**Workspace:** `c:\Users\koush\OneDrive\Desktop\agrimind ai`  
**Git Branch:** `feature/member2-crop-intelligence`  
**Date:** November 28, 2026  
**Final Verdict:** **PASS**

---

## Executive Summary

Stage 19 successfully implements the commercial fertilizer product optimizer and crop-specific application scheduling engine for AgriMind AI. Building on the verified Stage 16.3 STCR equations and the Stage 17.3 zero-dose remediation, this module converts elemental targeted nutrient requirements ($N$, $P_2O_5$, $K_2O$ in $\text{kg/ha}$) into commercial fertilizer product quantities ($\text{kg/ha}$) and schedules their field application across physiological growth stages.

### Core Achievements
1. **Statutory Product Registry:** Integrated guaranteed elemental nutrient compositions under the Government of India Fertilizer (Inorganic, Organic or Mixed) (Control) Order, 1985 (FCO 1985), Schedule I.
2. **Multi-Strategy Commercial Optimizer:** Implemented three strategies:
   - Strategy 1: **DAP + Urea + MOP** (standard commercial practice across India).
   - Strategy 2: **SSP + Urea + MOP** (straight fertilizers delivering essential sulfur).
   - Strategy 3: **NPK Complex (e.g., 10:26:26, 12:32:16, 20:20:0:13) + Urea + MOP**.
3. **Rigorous Mass-Balance & DAP Nitrogen Deduction:** DAP provides 18% Ammoniacal Nitrogen alongside 46% Phosphate. The optimizer dynamically deducts nitrogen contributed by DAP before calculating urea requirements, prevents negative product quantities, and flags nitrogen surpluses.
4. **Verified Application Scheduling:** Generates physiological growth-stage splits for all 3 registered crops (Hybrid Maize, Finger Millet, and Aerobic Rice) calibrated strictly to the University of Agricultural Sciences (UAS), Bengaluru Package of Practices (POP).
5. **Exact Mass Conservation:** The sum of product quantities across all scheduled splits **strictly equals** the optimizer's bulk product quantities to the exact gram ($0.00\text{ kg}$).
6. **Zero Fabrication Policy:** Unsupported crops and unverified complexes return explicit, structured advisories rather than fabricated timings or invented split percentages.
7. **Comprehensive Test Suite:** 22 new tests in `tests/test_fertilizer_products.py` (52 total fertilizer tests) and 135 total tests across the backend test suite passed with 100% success and zero regressions.

---

## 1. Files Created and Modified

```
backend/
├── app/
│   ├── schemas/
│   │   ├── fertilizer_products.py         # [CREATED] Pydantic models for products, optimizer & schedules
│   │   └── fertilizer.py                  # [MODIFIED] Re-exported product & schedule schemas
│   └── modules/
│       └── fertilizer_engine/
│           ├── product_registry.py        # [CREATED] Centralized FCO 1985 product registry
│           ├── product_optimizer.py       # [CREATED] Multi-strategy product optimizer & mass balancer
│           ├── application_schedule.py    # [CREATED] UAS Bengaluru crop-specific split scheduler
│           └── __init__.py                # [MODIFIED] Exported new registry, optimizer & scheduler
└── tests/
    └── test_fertilizer_products.py        # [CREATED] 22 unit & integration tests for Stage 19
```

---

## 2. Product Nutrient Compositions and Sources

All commercial fertilizer grades are sourced directly from the **Fertilizer (Inorganic, Organic or Mixed) (Control) Order, 1985 (FCO 1985)**, enacted under Section 3 of the Essential Commodities Act, 1955:

| Product Identifier | Commercial Name | Guaranteed Grade ($N:P_2O_5:K_2O$) | Elemental $N$ (%) | Available $P_2O_5$ (%) | Water-Soluble $K_2O$ (%) | FCO 1985 Statutory Reference | Agronomic Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `UREA` | Urea (Prilled / Granular) | 46:0:0 | 46.0% | 0.0% | 0.0% | Schedule I, Part A, 1(a)(1) | Minimum 46.0% Total Nitrogen in amide form. Highly mobile; susceptible to volatilization/leaching. |
| `DAP` | Di-Ammonium Phosphate | 18:46:0 | 18.0% | 46.0% | 0.0% | Schedule I, Part A, 1(c)(2) | Minimum 18.0% ammoniacal N and 46.0% P₂O₅ (min 41.0% water-soluble). |
| `MOP` | Muriate of Potash (KCl) | 0:0:60 | 0.0% | 0.0% | 60.0% | Schedule I, Part A, 1(d)(1) | Minimum 60.0% water-soluble K₂O. Potassium chloride form. |
| `SSP` | Single Super Phosphate | 0:16:0 | 0.0% | 16.0% | 0.0% | Schedule I, Part A, 1(b)(1) | Minimum 16.0% P₂O₅ (min 14.5% water-soluble). Supplies ~11% S and ~19% Ca. |
| `NPK_10_26_26` | NPK Complex 10:26:26 | 10:26:26 | 10.0% | 26.0% | 26.0% | Schedule I, Part A, 2(10) | High P and K complex, balanced basal fertilizer for Alfisols. |
| `NPK_12_32_16` | NPK Complex 12:32:16 | 12:32:16 | 12.0% | 32.0% | 16.0% | Schedule I, Part A, 2(8) | High P complex, widely used in South Indian cereal production. |
| `NPK_20_20_0_13` | Ammonium Phosphate Sulphate | 20:20:0 | 20.0% | 20.0% | 0.0% | Schedule I, Part A, 2(3) | Contains 13.0% elemental sulfur; zero potassium. |
| `NPK_17_17_17` | NPK Complex 17:17:17 | 17:17:17 | 17.0% | 17.0% | 17.0% | Schedule I, Part A, 2(7) | Equi-ratio homogeneous complex for uniform placement. |
| `NPK_14_35_14` | NPK Complex 14:35:14 | 14:35:14 | 14.0% | 35.0% | 14.0% | Schedule I, Part A, 2(9) | High-concentration phosphatic complex. |

---

## 3. Optimization Methodology and Mass-Balance Examples

### 3.1 Mathematical Formulation: Strategy 1 (DAP + Urea + MOP)

```
                              DAP + UREA + MOP OPTIMIZATION FLOW
                              
                 +-----------------------------------------------+
                 | Input STCR Demands: N, P2O5, K2O (kg/ha)      |
                 +-----------------------------------------------+
                                         |
                       +-----------------+-----------------+
                       |                                   |
                P2O5 Demand > 0                     P2O5 Demand == 0
                       |                                   |
         +-----------------------------+             +------------+
         | DAP_qty = P2O5 / 0.46       |             | DAP = 0 kg |
         | N_from_DAP = DAP_qty * 0.18 |             +------------+
         +-----------------------------+                   |
                       |                                   |
                       +-----------------+-----------------+
                                         |
                       +-----------------+-----------------+
                       |                                   |
             N_target > N_from_DAP               N_target <= N_from_DAP
                       |                                   |
         +-----------------------------+     +-------------------------------+
         | N_rem = N_target - N_DAP    |     | Urea_qty = 0 kg               |
         | Urea_qty = N_rem / 0.46     |     | Flag Surplus: N_DAP - N_targ  |
         +-----------------------------+     +-------------------------------+
                                         |
                                         v
                         +-------------------------------+
                         | MOP_qty = K2O / 0.60          |
                         +-------------------------------+
```

1. **Phosphorus Allocation (DAP):**
   $$Q_{\text{DAP}} = \begin{cases} \frac{P_{2}O_{5\text{, target}}}{0.46} & \text{if } P_{2}O_{5\text{, target}} > 0 \\ 0.0 & \text{otherwise} \end{cases}$$
   $$P_{2}O_{5\text{, supplied}} = Q_{\text{DAP}} \times 0.46, \quad N_{\text{DAP}} = Q_{\text{DAP}} \times 0.18$$

2. **Nitrogen Allocation (Urea):**
   $$N_{\text{remaining}} = N_{\text{target}} - N_{\text{DAP}}$$
   $$Q_{\text{Urea}} = \begin{cases} \frac{N_{\text{remaining}}}{0.46} & \text{if } N_{\text{remaining}} > 0 \\ 0.0 & \text{otherwise} \end{cases}$$

3. **Potassium Allocation (MOP):**
   $$Q_{\text{MOP}} = \begin{cases} \frac{K_{2}O_{\text{target}}}{0.60} & \text{if } K_{2}O_{\text{target}} > 0 \\ 0.0 & \text{otherwise} \end{cases}$$

### 3.2 Worked Examples

#### Example 1: Standard Balanced Allocation (Hybrid Maize)
- **Input Targets:** $N = 112.80\text{ kg/ha}$, $P_2O_5 = 56.44\text{ kg/ha}$, $K_2O = 44.80\text{ kg/ha}$
- **Step 1: DAP Calculation:**
  $$Q_{\text{DAP}} = \frac{56.44}{0.46} = 122.70\text{ kg/ha}$$
  $$P_2O_{5\text{, DAP}} = 122.70 \times 0.46 = 56.44\text{ kg/ha}, \quad N_{\text{DAP}} = 122.70 \times 0.18 = 22.09\text{ kg/ha}$$
- **Step 2: Urea Calculation:**
  $$N_{\text{remaining}} = 112.80 - 22.09 = 90.71\text{ kg/ha}$$
  $$Q_{\text{Urea}} = \frac{90.71}{0.46} = 197.20\text{ kg/ha}$$
  $$N_{\text{Urea}} = 197.20 \times 0.46 = 90.71\text{ kg/ha}$$
  $$N_{\text{total}} = 22.09 + 90.71 = 112.80\text{ kg/ha} \quad (\text{Mass Balance: } 0.00\text{ kg})$$
- **Step 3: MOP Calculation:**
  $$Q_{\text{MOP}} = \frac{44.80}{0.60} = 74.67\text{ kg/ha}$$
  $$K_2O_{\text{MOP}} = 74.67 \times 0.60 = 44.80\text{ kg/ha} \quad (\text{Mass Balance: } 0.00\text{ kg})$$
- **Total Fertilizer Bulk:** $122.70 + 197.20 + 74.67 = \mathbf{394.57\text{ kg/ha}}$

#### Example 2: Nitrogen Surplus from DAP
- **Input Targets:** $N = 10.00\text{ kg/ha}$, $P_2O_5 = 50.00\text{ kg/ha}$, $K_2O = 0.00\text{ kg/ha}$
- **Calculations:**
  - $Q_{\text{DAP}} = 50.00 / 0.46 = 108.70\text{ kg/ha}$
  - $N_{\text{DAP}} = 108.70 \times 0.18 = 19.57\text{ kg/ha}$
  - $N_{\text{remaining}} = 10.00 - 19.57 = -9.57\text{ kg/ha} \implies Q_{\text{Urea}} = \mathbf{0.00\text{ kg/ha}}$
  - $Q_{\text{MOP}} = \mathbf{0.00\text{ kg/ha}}$
  - **Status:** $N_{\text{balance}} = +9.57\text{ kg/ha}$ (`SURPLUS`). Advisory generated warning farmer of unavoidable DAP nitrogen surplus.

#### Example 3: Zero-Dose Potassium (Aerobic Rice)
- **Input Targets:** $N = 90.00\text{ kg/ha}$, $P_2O_5 = 40.00\text{ kg/ha}$, $K_2O = 0.00\text{ kg/ha}$
- **Calculations:**
  - $Q_{\text{DAP}} = 40.00 / 0.46 = 86.96\text{ kg/ha}$ ($N_{\text{DAP}} = 15.65\text{ kg/ha}$)
  - $Q_{\text{Urea}} = (90.00 - 15.65) / 0.46 = 161.63\text{ kg/ha}$
  - $Q_{\text{MOP}} = \mathbf{0.00\text{ kg/ha}}$
  - Total product: $86.96 + 161.63 = \mathbf{248.59\text{ kg/ha}}$ (Zero potassic product purchased).

---

## 4. Application Scheduling Evidence

Crop-specific split schedules are calibrated directly from the published **University of Agricultural Sciences (UAS), Bengaluru Package of Practices (POP)**:

### 4.1 Hybrid Maize (`EQ-MAIZE-01`)
- **Agro-climatic Zone:** Zone 6 (Southern Dry Zone).
- **PoP Source:** *UAS Bengaluru Package of Practices for Kharif/Rabi Hybrid Maize*.
- **Application Splits:**
  - **Stage 1 — Basal Application (0 DAS):**
    - 100% of Phosphorus (DAP or SSP)
    - 100% of Potassium (MOP)
    - 50% of total Nitrogen requirement (DAP ammoniacal N + Basal Urea)
  - **Stage 2 — Top Dressing (Knee-high Stage, 30 DAS):**
    - Remaining 50% of Nitrogen (Top-dressing Urea)
- **Placement & Moisture Precautions:**
  - Basal placement 5 cm below and 5 cm to the side of the seed row.
  - Top-dress urea only when soil moisture is adequate following inter-cultivation/weeding.

### 4.2 Finger Millet / Ragi (`EQ-RAGI-01`)
- **Agro-climatic Zone:** Zone 5 (Eastern Dry Zone).
- **PoP Source:** *UAS Bengaluru Package of Practices for Finger Millet (Eleusine coracana)*.
- **Application Splits:**
  - **Stage 1 — Basal Application (0 DAS):**
    - 100% of Phosphorus (DAP or SSP)
    - 100% of Potassium (MOP)
    - 50% of total Nitrogen requirement (DAP ammoniacal N + Basal Urea)
  - **Stage 2 — Top Dressing (Active Tillering / First Weeding, 25–30 DAS):**
    - Remaining 50% of Nitrogen (Top-dressing Urea)
- **Placement Precautions:**
  - Incorporate basal fertilizer during final ploughing or placement at transplanting. Top-dressing incorporated via light hoeing.

### 4.3 Aerobic Rice (`EQ-RICE-01`)
- **Agro-climatic Conditions:** Direct-seeded, non-puddled, unsaturated Alfisols.
- **PoP Source:** *UAS Bengaluru Package of Practices for Aerobic Rice* and Basavaraja et al. (2016), *Journal of Farm Sciences*, 29(4):450–455.
- **Application Splits (3 Stages):**
  - **Stage 1 — Basal Application (0 DAS):**
    - 100% of Phosphorus (DAP or SSP)
    - 50% of Potassium (MOP)
    - 33.33% (1/3rd) of Nitrogen (DAP ammoniacal N + Basal Urea)
  - **Stage 2 — Top Dressing 1 (Active Tillering, 25–30 DAS):**
    - 33.33% (1/3rd) of Nitrogen (Urea)
  - **Stage 3 — Top Dressing 2 (Panicle Initiation, 50–55 DAS):**
    - 33.34% (remaining 1/3rd) of Nitrogen (Urea)
    - Remaining 50% of Potassium (MOP)
- **Agronomic Rationale:**
  - In aerobic soils, nitrogen is prone to rapid leaching and volatilization without floodwater buffering; 3-way split maximizes Nitrogen Use Efficiency (NUE).
  - Potassium split at Panicle Initiation enhances vascular lignification, preventing lodging and increasing blast tolerance.

---

## 5. Unsupported Cases and Limitations

In strict adherence to the project's zero-fabrication guidelines:

1. **Unsupported Crops:**
   - Any crop not registered in the verified database (e.g., Sugarcane, Cotton, Tomato) returns `is_schedule_available = False`, `stages = []`, and `total_scheduled_product_kg_ha = 0.0`.
   - The engine returns an explicit advisory directing the user to local university/KVK authorities rather than inventing split timings.
2. **Unsupported NPK Complexes:**
   - Requesting an unregistered or arbitrary complex grade (e.g., `MAGIC_NPK_999`) raises a structured validation error listing all supported FCO 1985 complex grades.
3. **Product Availability & Soil Chemistry Caveat:**
   - The optimizer computes mathematical mass balances from statutory minimum grades. It explicitly advises farmers that field application requires verifying physical bag availability, soil pH (e.g., acidic vs alkaline soils affecting SSP vs DAP suitability), and micro-nutrient status (e.g., Zn, Fe, B).

---

## 6. Verification and Test Results

### 6.1 Test Suite Overview
Stage 19 implementation added a new dedicated test suite `backend/tests/test_fertilizer_products.py` containing **22 comprehensive tests**:

- `TestFertilizerProductRegistry` (8 tests):
  - Mandatory product presence (Urea, DAP, MOP, SSP).
  - Exact statutory nutrient percentages matching FCO 1985.
  - Verification of 5 registered NPK complex grades.
  - Case-insensitive lookups and invalid product rejection.
- `TestCommercialProductOptimizer` (7 tests):
  - DAP + Urea + MOP standard calculations with exact mass balances.
  - DAP nitrogen deduction and surplus handling without negative urea.
  - SSP + Urea + MOP straight fertilizer calculation and sulfur advisory.
  - NPK 10:26:26 complex fertilizer calculation.
  - Zero-dose nutrient safety (P=0, K=0 produces 0 DAP and 0 MOP).
  - Clamping of negative target inputs.
  - Rejection of invalid complex IDs.
- `TestApplicationSchedulingEngine` (4 tests):
  - Hybrid Maize 2-stage split and 100% mass conservation.
  - Finger Millet 2-stage split and 100% mass conservation.
  - Aerobic Rice 3-stage split with K split (50% basal, 50% PI stage) and 100% mass conservation.
  - Unsupported crop explicit advisory handling without fabricated stages.
- `TestEndToEndFertilizerPipeline` (3 tests):
  - End-to-end integration: STCR demand $\rightarrow$ commercial optimizer $\rightarrow$ application schedule.
  - Aerobic Rice zero potassium end-to-end pipeline verification.
  - Complete invariance of Stage 16.3 STCR equations and coefficients.

### 6.2 Test Execution Output
```
Command: python -m pytest tests/test_fertilizer_products.py tests/test_fertilizer.py -v
Result: 52 passed in 0.21s

Command: python -m pytest -q (Entire Backend Test Suite)
Result: 135 passed in 16.91s
Total Test Regressions: 0
```

---

## 7. Confirmation of STCR and Zero-Dose Invariance

- **Stage 16.3 Equations & Coefficients:** Strictly unchanged in `backend/app/modules/fertilizer_engine/registry.py`.
- **Stage 17.3 Status Taxonomy:** `APPLICATION_REQUIRED`, `CALCULATED_ZERO_DOSE`, `UNCALIBRATED_EXTRAPOLATION` strictly maintained in `backend/app/schemas/fertilizer.py`.
- **No Git Commits or Pushes:** Changes remain uncommitted in the local workspace on `feature/member2-crop-intelligence`.

---

## 8. Final Verdict

### **PASS**

All requirements of Stage 19 have been completely fulfilled:
- Statutory product registry implemented under FCO 1985.
- Multi-strategy commercial optimizer sizes products with dynamic DAP nitrogen offsets.
- Verified UAS Bengaluru application schedules conserve 100% of product mass across stages.
- Zero fabrication enforced for unsupported crops and missing evidence.
- 135/135 tests passing cleanly across the backend test suite.
