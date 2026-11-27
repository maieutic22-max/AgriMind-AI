# Stage 17.3 — Fertilizer Zero-Dose Logic Remediation Report

**Document ID:** `REMEDIATION-STCR-ZERO-DOSE-2026-11-28`  
**Classification:** Agronomic Software Logic Remediation & Verification  
**Author:** Member 2 — Machine Learning & Agricultural AI Specialist  
**Workspace:** `c:\Users\koush\OneDrive\Desktop\agrimind ai`  
**Git Branch:** `feature/member2-crop-intelligence`  
**Date:** November 28, 2026  
**Final Verdict:** **PASS**

---

## Executive Summary

In accordance with the Stage 17.2 forensic audit findings, Stage 17.3 successfully remediated the fertilizer recommendation engine's zero-dose logic. The scientifically misleading status `OMISSION_VALIDATED_SUFFICIENT` and associated claims of "scientifically verified omission" have been removed. The system now enforces a rigorous, three-tier disposition taxonomy (`NutrientDispositionStatus`), explains zero/negative doses as mathematical outcomes of the linear STCR model for a specific target yield, differentiates organic FYM substitution credits from native soil reserves, and provides verified non-numerical guidance directing farmers to UAS Bengaluru / KVK extension services for maintenance and starter doses.

All 30 unit and integration tests in `tests/test_fertilizer.py` and all 113 tests in the backend test suite passed with zero regressions. All Stage 16.3 peer-reviewed equations, coefficients, and calibration bounds remain strictly unchanged.

---

## 1. Files Changed

The following backend files were updated during this remediation:

| File Path | Description of Changes |
| :--- | :--- |
| `backend/app/schemas/fertilizer.py` | Introduced `NutrientDispositionStatus` with `APPLICATION_REQUIRED`, `CALCULATED_ZERO_DOSE`, and `UNCALIBRATED_EXTRAPOLATION`. Re-aliased `NutrientDoseStatus` for backward compatibility with previous callers. Updated `NutrientRequirementItem.status` type annotation. |
| `backend/app/modules/fertilizer_engine/service.py` | Remediated `_evaluate_nutrient_status` to accept FYM nutrient credit context. Implemented agronomically sound reasoning strings distinguishing target-yield artifacts, FYM substitutions, and uncalibrated extrapolation boundaries. Added UAS Bengaluru / KVK maintenance advisories. |
| `backend/app/modules/fertilizer_engine/__init__.py` | Exported `NutrientDispositionStatus` and `NutrientDoseStatus` for external module consumers. |
| `backend/tests/test_fertilizer.py` | Updated existing zero-dose tests to verify `CALCULATED_ZERO_DOSE` and backward compatibility. Added new test suite `TestZeroDoseRemediationStage17_3` with 8 dedicated test methods verifying positive, zero, negative, calibration boundary, FYM substitution, and coefficient preservation across all three crops and nutrients. |

---

## 2. Status Taxonomy: Old vs. New

```
                      REMEDIATED STATUS TAXONOMY
                      
                       +-------------------------+
                       | STCR Calculation Result |
                       +-------------------------+
                                    |
                    +---------------+---------------+
                    |                               |
                 FD > 0                          FD <= 0
                    |                               |
        +-----------------------+       +-----------+-----------+
        | APPLICATION_REQUIRED  |       |                       |
        +-----------------------+   STV <= cal_max        STV > cal_max
                                        |                       |
                            +-----------+----------+ +----------+----------+
                            | CALCULATED_ZERO_DOSE | | UNCALIBRATED_       |
                            |                      | | EXTRAPOLATION       |
                            +----------------------+ +---------------------+
```

### Detailed Taxonomy Comparison

| Dimension | Old Status (Stage 17.1) | New Status (Stage 17.3) | Scientific / Agronomic Justification |
| :--- | :--- | :--- | :--- |
| **Positive Dose** ($FD > 0$) | `APPLICATION_REQUIRED` | `APPLICATION_REQUIRED` | Unchanged. Chemical fertilizer dose is required to meet the crop nutrient uptake demand for the target yield. |
| **In-Calibration Zero/Negative Dose** ($FD \le 0$, $STV \le STV_{\text{cal\_max}}$) | `OMISSION_VALIDATED_SUFFICIENT` *(Deprecated)* | `CALCULATED_ZERO_DOSE` | **Remediated.** Eliminates false claims that omission is scientifically proven or that the soil is high fertility. Clarifies that the zero dose is a mathematical outcome of the linear STCR model for the specified yield target. |
| **Out-of-Calibration Dose** ($STV > STV_{\text{cal\_max}}$) | `OUT_OF_CALIBRATION_EXCESS` *(Deprecated)* | `UNCALIBRATED_EXTRAPOLATION` | **Remediated.** Acknowledges that exceeding the experimental gradient maximum is an uncalibrated linear extrapolation, not necessarily an "excess" or a biological critical level. Dose clamped to $0.0\text{ kg/ha}$ for safety. |

### Backward Compatibility Preservation
To prevent breaking changes for existing callers or tests:
```python
class NutrientDoseStatus(str, Enum):
  APPLICATION_REQUIRED = "APPLICATION_REQUIRED"
  CALCULATED_ZERO_DOSE = "CALCULATED_ZERO_DOSE"
  UNCALIBRATED_EXTRAPOLATION = "UNCALIBRATED_EXTRAPOLATION"
  OMISSION_VALIDATED_SUFFICIENT = (
      "CALCULATED_ZERO_DOSE"  # Backward compatibility mapping
  )
  OUT_OF_CALIBRATION_EXCESS = (
      "UNCALIBRATED_EXTRAPOLATION"  # Backward compatibility mapping
  )
```
Existing consumers querying `.status == NutrientDoseStatus.OMISSION_VALIDATED_SUFFICIENT` or `.status == NutrientDoseStatus.OUT_OF_CALIBRATION_EXCESS` continue to evaluate cleanly as `True`.

---

## 3. Agronomic Reasoning Corrections

The engine's explanation generation logic (`_evaluate_nutrient_status`) was completely rewritten to adhere to verified agronomic principles:

### 3.1 Target-Yield-Specific Context
The engine now explicitly states that nutrient requirement is evaluated specifically for the requested yield target ($T\text{ t/ha}$):
> *"Chemical Nitrogen (N) fertilizer application of 180.6 kg/ha is recommended to achieve the target yield of 7.0 t/ha based on soil test value 210.0 kg/ha under STCR calibration."*

### 3.2 Distinguishing FYM Substitution Credit from Native Soil Reserves
When FYM organic manure is applied (Ragi and Rice), the equation deducts nutrient credits ($c \times OM$). If FYM credit turns an otherwise positive dose into a non-positive value, the engine explicitly distinguishes input substitution from native soil fertility:
> *"STCR equation calculates a non-positive chemical Phosphorus (P2O5) requirement (-1.07 kg/ha) for target yield 2.5 t/ha, because the required nutrient uptake is fully offset by organic nutrient credits from applied FYM (10.0 t/ha). Chemical dose is clamped to 0.0 kg/ha. This zero chemical dose represents an input substitution balance, not proof of native soil nutrient sufficiency. Chemical fertilizer should not be omitted if organic manure application is reduced or omitted."*

### 3.3 Demystifying the Calibration Maximum ($STV_{\text{cal\_max}}$)
The engine never claims $STV_{\text{cal\_max}}$ is a biological critical sufficiency threshold (e.g. Cate-Nelson point):
> *"The calibration maximum (380.0 kg/ha) represents an empirical experimental boundary, not a biological critical sufficiency threshold."*

### 3.4 Clarifying Extrapolation Artifacts ($STV > STV_{\text{cal\_max}}$)
When soil test values exceed the experimental gradient ceiling, the engine explains the linear extrapolation limitation:
> *"Soil available Phosphorus (P2O5) (120.0 kg/ha) exceeds the maximum experimental calibration ceiling (60.0 kg/ha) for this STCR equation. The calculated value (-63.1 kg/ha) is an uncalibrated linear extrapolation artifact, not a verified biological critical sufficiency threshold. Chemical fertilizer application is clamped to 0.0 kg/ha to avoid potential toxicity or nutrient imbalance. Consult local agricultural university (UAS Bengaluru) or KVK agronomists for high-testing soils."*

---

## 4. Aerobic Rice Potassium Correction (`EQ-RICE-01`)

Under `EQ-RICE-01` ($FK = 2.310T - 0.493SK - 1.140FYM$), a target yield of $T = 3.5\text{ t/ha}$ ($35\text{ q/ha}$) and $FYM = 0$ results in:
$$SK_{\text{zero}} = \frac{2.310 \times 35.0}{0.493} = \frac{80.85}{0.493} = 164.0\text{ kg/ha}$$

### Remediation Verification
1. At $SK = 164.0\text{ kg/ha}$ (within calibrated range $[140.0, 380.0]\text{ kg/ha}$):
   - $FK = 80.85 - 0.493(164.0) = -0.002 \approx 0.0\text{ kg/ha}$.
   - Clamped dose: `0.0 kg/ha`.
   - Status: `CALCULATED_ZERO_DOSE`.
2. At $SK = 350.0\text{ kg/ha}$ (within calibrated range):
   - $FK = 80.85 - 0.493(350.0) = -91.70\text{ kg/ha}$.
   - Clamped dose: `0.0 kg/ha`.
   - Status: `CALCULATED_ZERO_DOSE`.
3. Verified Status Message:
   > *"STCR equation calculates a non-positive chemical Potassium (K2O) requirement (-91.7 kg/ha) for target yield 3.5 t/ha at soil test value 350.0 kg/ha. Chemical dose is clamped to 0.0 kg/ha. This is a mathematical outcome of the linear STCR model for this specific target yield, not proof that fertilizer can safely be omitted long-term. The calibration maximum (380.0 kg/ha) represents an empirical experimental boundary, not a biological critical sufficiency threshold. For balanced crop nutrition and sustaining soil reserves, consult UAS Bengaluru / local KVK for maintenance or starter application guidance on medium-to-high fertility soils."*
4. No changes were made to equation coefficients or calibration limits.

---

## 5. Investigation of UAS Bengaluru Maintenance Guidance

In accordance with Section 4 instructions, an exhaustive audit of UAS Bengaluru literature and the Package of Practices (POP) was performed:

### Findings
1. **Primary Field Trial Paper:** Basavaraja, P. K., et al. (2016). *Soil Test Based Fertilizer Recommendations for Aerobic Rice (Oryza sativa L.) under Targeted Yield Approach in Alfisols of Karnataka*. *Journal of Farm Sciences*, 29(4):450–455 (GKVK, UAS Bengaluru).
   - Treatments evaluated: Control ($0:0:0$), Blanket RDF ($100:50:50$), STCR target $40\text{ q/ha}$, $50\text{ q/ha}$, and $60\text{ q/ha}$ with and without FYM.
   - The paper evaluated positive targeted yield applications. It contains **no calibrated numerical maintenance formula** for cases where STCR linear equations produce zero or negative potassium.
2. **UAS Bengaluru Package of Practices (POP):**
   - Baseline Recommended Dose of Fertilizers (RDF) for Aerobic Rice (varieties MAS 26, MAS 946-1 / Sharada, Anagha) is **100:50:50 kg N:P₂O₅:K₂O per ha** (50 kg K₂O/ha).
   - This 50 kg K₂O/ha figure is a **blanket recommendation**, not an STCR-coupled site-specific maintenance equation.
3. **Adherence to Core Mandate:**
   - *Requirement:* "Add a numerical maintenance dose only if directly supported by the source. If evidence is unavailable or conditions do not match, provide a non-numerical advisory to consult the local agricultural university/KVK. Never invent a maintenance dose."
   - *Execution:* Because no peer-reviewed, calibrated numerical STCR maintenance formula exists for negative-dose scenarios in the cited UAS Bengaluru publications, **no numerical maintenance dose was fabricated**.
   - Instead, the engine provides an official non-numerical advisory directing farmers to consult UAS Bengaluru / local KVK for maintenance or starter application guidance.

---

## 6. Verification and Test Results

### 6.1 Test Suite Breakdown
The test suite `backend/tests/test_fertilizer.py` now contains 30 comprehensive tests across 7 test classes:

1. `TestEquationRegistry` (4 tests): Verifies 3 Grade A equations, citations, soil methods, and coefficients.
2. `TestHandCalculationMatching` (6 tests): Validates exact hand calculations for Maize, Ragi, and Rice from Stage 16.3.
3. `TestSoilMethodValidation` (3 tests): Enforces Bray-1 for Maize and Olsen for Ragi/Rice.
4. `TestAgronomicSafetyGuards` (4 tests): Rejects unsupported crops, regions, and yield boundaries.
5. `TestZeroDoseStatusLogic` (2 tests): Verifies remediated `CALCULATED_ZERO_DOSE` and `UNCALIBRATED_EXTRAPOLATION`.
6. `TestInputValidation` (3 tests): Pydantic input boundary validation.
7. `TestZeroDoseRemediationStage17_3` (8 tests):
   - `test_positive_calculated_dose_status`: Verifies `APPLICATION_REQUIRED` and dose recommendation.
   - `test_exact_zero_calculated_dose_rice_k`: Verifies Rice K at $T=3.5\text{ t/ha}$, $SK=164\text{ kg/ha}$.
   - `test_negative_calculated_dose_within_calibration`: Verifies Rice K at $T=3.5\text{ t/ha}$, $SK=300\text{ kg/ha}$.
   - `test_soil_test_at_exact_calibration_maximum`: Verifies Ragi K at $SK=350.0\text{ kg/ha}$ ($STV = cal\_max$).
   - `test_soil_test_above_calibration_maximum`: Verifies Ragi K at $SK=360.0\text{ kg/ha}$ ($STV > cal\_max$).
   - `test_ragi_phosphorus_fym_substitution`: Verifies FYM organic substitution credit distinction.
   - `test_all_three_crops_and_all_nine_nutrients`: Verifies calculation integrity across all 9 crop-nutrient combinations.
   - `test_equation_coefficients_strictly_preserved`: Verifies that all Stage 16.3 coefficients remain untouched.

### 6.2 Test Execution Output
```
backend/tests/test_fertilizer.py: 30 passed in 0.42s
backend/ (Full Pytest Suite): 113 passed in 31.43s
Total Test Regressions: 0
```

---

## 7. Confirmation of Equation & Calibration Invariance

In strict compliance with Stage 17.3 restrictions:
1. **Equations and Coefficients:**
   - Hybrid Maize: $FN = 3.84T - 0.42SN$, $FP_2O_5 = 1.57T - 1.18SP$, $FK_2O = 1.15T - 0.11SK$ ($FYM = 0$). **Preserved.**
   - Finger Millet: $FN = 9.128T - 0.678SN - 6.350FYM$, $FP_2O_5 = 1.603T - 0.342SP - 3.260FYM$, $FK_2O = 2.330T - 0.175SK$. **Preserved.**
   - Aerobic Rice: $FN = 5.166T - 0.799SN - 9.670FYM$, $FP_2O_5 = 1.636T - 0.256SP - 0.770FYM$, $FK_2O = 2.310T - 0.493SK - 1.140FYM$. **Preserved.**
2. **Calibration Limits:**
   - Maize: $SN \in [180, 420]$, $SP \in [15, 60]$, $SK \in [130, 380]$, $T \in [5.0, 8.0]\text{ t/ha}$. **Preserved.**
   - Ragi: $SN \in [150, 380]$, $SP \in [12, 55]$, $SK \in [120, 350]$, $T \in [2.5, 4.5]\text{ t/ha}$. **Preserved.**
   - Rice: $SN \in [180, 400]$, $SP \in [15, 65]$, $SK \in [140, 380]$, $T \in [3.5, 6.5]\text{ t/ha}$. **Preserved.**

---

## 8. Final Verdict

### **PASS**

All requirements of Stage 17.3 have been comprehensively satisfied:
- Misleading omission claims completely eliminated.
- Clean three-tier disposition taxonomy implemented with backward compatibility.
- Agronomic reasoning accurately differentiates target yield artifacts, FYM credits, and extrapolation limits.
- Aerobic rice potassium zero-dose vulnerability properly remediated without mathematical tampering.
- No maintenance doses fabricated; non-numerical advisory established.
- 100% test pass rate across unit and full backend test suites.
- No code committed, pushed, or merged.
