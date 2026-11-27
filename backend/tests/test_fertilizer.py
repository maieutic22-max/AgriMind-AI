"""
Unit and Integration Tests for Fertilizer Recommendation Engine.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 17)
Specification: Tests registry integrity, exact hand-calculation matching, unit conversions,
soil-test method validations, boundary guards, and zero-dose status logic.
"""

import pytest
from pydantic import ValidationError

from app.schemas.fertilizer import (
    FertilizerNutrientRequest,
    FertilizerNutrientResponse,
    PhosphorusMethod,
    NitrogenMethod,
    PotassiumMethod,
    NutrientDispositionStatus,
    NutrientDoseStatus,
)
from app.modules.fertilizer_engine.registry import (
    STCREquationRegistry,
    EQ_MAIZE_01,
    EQ_RAGI_01,
    EQ_RICE_01,
)
from app.modules.fertilizer_engine.service import (
    FertilizerNutrientEngine,
    UnsupportedCropError,
    UnsupportedRegionError,
    SoilMethodMismatchError,
    YieldTargetBoundaryError,
    SoilNutrientBoundaryError,
)


@pytest.fixture
def engine() -> FertilizerNutrientEngine:
    return FertilizerNutrientEngine.get_instance()


# ===========================================================================
# 1. REGISTRY INTEGRITY TESTS
# ===========================================================================

class TestEquationRegistry:
    def test_registry_contains_only_three_grade_a_equations(self):
        equations = STCREquationRegistry.list_all_equations()
        assert len(equations) == 3
        eq_ids = {eq.equation_id for eq in equations}
        assert eq_ids == {"EQ-MAIZE-01", "EQ-RAGI-01", "EQ-RICE-01"}

    def test_hybrid_maize_registry_definition(self):
        eq = STCREquationRegistry.get_by_id("EQ-MAIZE-01")
        assert eq is not None
        assert eq.crop_name == "Hybrid Maize"
        assert eq.state == "Karnataka"
        assert eq.zone == "Zone 6 (Southern Dry Zone)"
        assert eq.required_phosphorus_method == PhosphorusMethod.BRAY_P1  # Bray-1 MANDATORY
        assert eq.supports_fym is False
        assert eq.nitrogen_coeff.c_per_tonne_fym == 0.0  # Zero FYM terms!
        assert eq.yield_bounds_t_ha == (5.0, 8.0)
        assert eq.yield_bounds_q_ha == (50.0, 80.0)

    def test_finger_millet_registry_definition(self):
        eq = STCREquationRegistry.get_by_id("EQ-RAGI-01")
        assert eq is not None
        assert eq.crop_name == "Finger Millet"
        assert eq.required_phosphorus_method == PhosphorusMethod.OLSEN_P  # Olsen MANDATORY
        assert eq.supports_fym is True
        assert eq.nitrogen_coeff.c_per_tonne_fym == 6.350
        assert eq.phosphorus_coeff.c_per_tonne_fym == 3.260
        assert eq.yield_bounds_t_ha == (2.5, 4.5)

    def test_aerobic_rice_registry_definition(self):
        eq = STCREquationRegistry.get_by_id("EQ-RICE-01")
        assert eq is not None
        assert eq.crop_name == "Aerobic Rice"
        assert eq.required_phosphorus_method == PhosphorusMethod.OLSEN_P  # Olsen MANDATORY
        assert eq.supports_fym is True
        assert eq.nitrogen_coeff.c_per_tonne_fym == 9.670
        assert eq.phosphorus_coeff.c_per_tonne_fym == 0.770
        assert eq.potassium_coeff.c_per_tonne_fym == 1.140
        assert eq.yield_bounds_t_ha == (3.5, 6.5)


# ===========================================================================
# 2. EXACT HAND-CALCULATION MATCHING TESTS (STAGE 16.2 / 16.3)
# ===========================================================================

class TestHandCalculationMatching:
    def test_hybrid_maize_calculation_m1_no_fym(self, engine):
        """
        Calculation M-1: Target 7.0 t/ha (70 q/ha), SN=210, SP=18, SK=140, FYM=0.
        FN = 3.84*70 - 0.42*210 = 268.80 - 88.20 = 180.60
        FP = 1.57*70 - 1.18*18  = 109.90 - 21.24 = 88.66
        FK = 1.15*70 - 0.11*140 = 80.50 - 15.40 = 65.10
        """
        req = FertilizerNutrientRequest(
            crop="Hybrid Maize",
            state="Karnataka",
            target_yield_t_ha=7.0,
            soil_nitrogen_kgha=210.0,
            soil_phosphorus_kgha=18.0,
            soil_potassium_kgha=140.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.equation_id == "EQ-MAIZE-01"
        assert res.target_yield_q_ha == 70.0
        assert res.nitrogen.recommended_dose_kgha == 180.60
        assert res.phosphorus.recommended_dose_kgha == 88.66
        assert res.potassium.recommended_dose_kgha == 65.10
        assert res.nitrogen.status == NutrientDoseStatus.APPLICATION_REQUIRED

    def test_hybrid_maize_calculation_m2_fym_ignored(self, engine):
        """
        Calculation M-2: Target 6.0 t/ha (60 q/ha), SN=280, SP=32, SK=220, FYM=10.
        In accordance with Stage 16.3 audit, FYM is NOT subtracted for Hybrid Maize:
        FN = 3.84*60 - 0.42*280 = 230.40 - 117.60 = 112.80
        FP = 1.57*60 - 1.18*32  = 94.20 - 37.76 = 56.44
        FK = 1.15*60 - 0.11*220 = 69.00 - 24.20 = 44.80
        """
        req = FertilizerNutrientRequest(
            crop="Hybrid Maize",
            state="Karnataka",
            target_yield_t_ha=6.0,
            soil_nitrogen_kgha=280.0,
            soil_phosphorus_kgha=32.0,
            soil_potassium_kgha=220.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,
            fym_applied_t_ha=10.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.nitrogen.recommended_dose_kgha == 112.80
        assert res.phosphorus.recommended_dose_kgha == 56.44
        assert res.potassium.recommended_dose_kgha == 44.80
        # Verify advisory warning generated for applied FYM
        assert any("calibrated strictly for inorganic NPK" in w for w in res.warnings)

    def test_finger_millet_calculation_f1_no_fym(self, engine):
        """
        Calculation F-1: Target 4.0 t/ha (40 q/ha), SN=180, SP=15, SK=130, FYM=0.
        FN = 9.128*40 - 0.678*180 = 365.12 - 122.04 = 243.08
        FP = 1.603*40 - 0.342*15  = 64.12 - 5.13 = 58.99
        FK = 2.330*40 - 0.175*130 = 93.20 - 22.75 = 70.45
        """
        req = FertilizerNutrientRequest(
            crop="Finger Millet",
            state="Karnataka",
            target_yield_t_ha=4.0,
            soil_nitrogen_kgha=180.0,
            soil_phosphorus_kgha=15.0,
            soil_potassium_kgha=130.0,
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.equation_id == "EQ-RAGI-01"
        assert res.nitrogen.recommended_dose_kgha == 243.08
        assert res.phosphorus.recommended_dose_kgha == 58.99
        assert res.potassium.recommended_dose_kgha == 70.45

    def test_finger_millet_calculation_f2_with_fym(self, engine):
        """
        Calculation F-2: Target 3.5 t/ha (35 q/ha), SN=220, SP=25, SK=170, FYM=7.5 t/ha.
        FN = 9.128*35 - 0.678*220 - (6.350 * 7.5) = 319.48 - 149.16 - 47.625 = 122.695 -> 122.70
        FP = 1.603*35 - 0.342*25 - (3.260 * 7.5) = 56.105 - 8.55 - 24.45 = 23.105 -> 23.11
        FK = 2.330*35 - 0.175*170 - 0 = 81.55 - 29.75 = 51.80
        """
        req = FertilizerNutrientRequest(
            crop="Finger Millet (Ragi)",
            state="Karnataka",
            target_yield_t_ha=3.5,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=170.0,
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=7.5,
        )
        res = engine.calculate_nutrient_demand(req)
        assert abs(res.nitrogen.recommended_dose_kgha - 122.70) <= 0.02
        assert abs(res.phosphorus.recommended_dose_kgha - 23.11) <= 0.02
        assert res.potassium.recommended_dose_kgha == 51.80

    def test_aerobic_rice_calculation_r1_no_fym(self, engine):
        """
        Calculation R-1: Target 6.0 t/ha (60 q/ha), SN=200, SP=20, SK=150, FYM=0.
        FN = 5.166*60 - 0.799*200 = 309.96 - 159.80 = 150.16
        FP = 1.636*60 - 0.256*20  = 98.16 - 5.12 = 93.04
        FK = 2.310*60 - 0.493*150 = 138.60 - 73.95 = 64.65
        """
        req = FertilizerNutrientRequest(
            crop="Aerobic Rice",
            state="Karnataka",
            target_yield_t_ha=6.0,
            soil_nitrogen_kgha=200.0,
            soil_phosphorus_kgha=20.0,
            soil_potassium_kgha=150.0,
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.equation_id == "EQ-RICE-01"
        assert res.nitrogen.recommended_dose_kgha == 150.16
        assert res.phosphorus.recommended_dose_kgha == 93.04
        assert res.potassium.recommended_dose_kgha == 64.65

    def test_aerobic_rice_calculation_r2_with_fym(self, engine):
        """
        Calculation R-2: Target 5.0 t/ha (50 q/ha), SN=250, SP=30, SK=190, FYM=5.0 t/ha.
        FN = 5.166*50 - 0.799*250 - (9.670 * 5) = 258.30 - 199.75 - 48.35 = 10.20
        FP = 1.636*50 - 0.256*30 - (0.770 * 5) = 81.80 - 7.68 - 3.85 = 70.27
        FK = 2.310*50 - 0.493*190 - (1.140 * 5) = 115.50 - 93.67 - 5.70 = 16.13
        """
        req = FertilizerNutrientRequest(
            crop="Aerobic Rice",
            state="Karnataka",
            target_yield_t_ha=5.0,
            soil_nitrogen_kgha=250.0,
            soil_phosphorus_kgha=30.0,
            soil_potassium_kgha=190.0,
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=5.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.nitrogen.recommended_dose_kgha == 10.20
        assert res.phosphorus.recommended_dose_kgha == 70.27
        assert res.potassium.recommended_dose_kgha == 16.13


# ===========================================================================
# 3. SOIL-TEST METHOD VALIDATION & MISMATCH TESTS
# ===========================================================================

class TestSoilMethodValidation:
    def test_hybrid_maize_rejects_olsen_phosphorus(self, engine):
        """Maize was calibrated on Bray-1. Passing Olsen must raise SoilMethodMismatchError."""
        req = FertilizerNutrientRequest(
            crop="Hybrid Maize",
            state="Karnataka",
            target_yield_t_ha=6.0,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=180.0,
            phosphorus_method=PhosphorusMethod.OLSEN_P,  # WRONG!
        )
        with pytest.raises(SoilMethodMismatchError) as exc_info:
            engine.calculate_nutrient_demand(req)
        err = exc_info.value
        assert err.code == "SOIL_METHOD_MISMATCH"
        assert "bray_p1" in err.message
        assert err.details["required_method"] == "bray_p1"
        assert err.details["provided_method"] == "olsen_p"

    def test_finger_millet_rejects_bray_phosphorus(self, engine):
        """Ragi was calibrated on Olsen. Passing Bray-1 must raise SoilMethodMismatchError."""
        req = FertilizerNutrientRequest(
            crop="Finger Millet",
            state="Karnataka",
            target_yield_t_ha=3.5,
            soil_nitrogen_kgha=200.0,
            soil_phosphorus_kgha=20.0,
            soil_potassium_kgha=150.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,  # WRONG!
        )
        with pytest.raises(SoilMethodMismatchError) as exc_info:
            engine.calculate_nutrient_demand(req)
        err = exc_info.value
        assert err.details["required_method"] == "olsen_p"
        assert err.details["provided_method"] == "bray_p1"

    def test_aerobic_rice_rejects_bray_phosphorus(self, engine):
        """Aerobic rice was calibrated on Olsen. Passing Bray-1 must raise SoilMethodMismatchError."""
        req = FertilizerNutrientRequest(
            crop="Aerobic Rice",
            state="Karnataka",
            target_yield_t_ha=5.0,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=180.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,  # WRONG!
        )
        with pytest.raises(SoilMethodMismatchError) as exc_info:
            engine.calculate_nutrient_demand(req)
        assert exc_info.value.code == "SOIL_METHOD_MISMATCH"


# ===========================================================================
# 4. AGRONOMIC BOUNDARY & SAFETY TESTS
# ===========================================================================

class TestAgronomicSafetyGuards:
    def test_unsupported_crop_rejected(self, engine):
        """Crops without Grade A STCR calibration must be rejected with UnsupportedCropError."""
        unsupported = ["Wheat", "Cotton", "Sugarcane", "Apple", "Soybean"]
        for crop in unsupported:
            req = FertilizerNutrientRequest(
                crop=crop,
                state="Karnataka",
                target_yield_t_ha=4.0,
                soil_nitrogen_kgha=200.0,
                soil_phosphorus_kgha=20.0,
                soil_potassium_kgha=150.0,
                phosphorus_method=PhosphorusMethod.OLSEN_P,
            )
            with pytest.raises(UnsupportedCropError) as exc_info:
                engine.calculate_nutrient_demand(req)
            assert exc_info.value.code == "UNSUPPORTED_CROP"
            assert crop in exc_info.value.message

    def test_unsupported_region_rejected(self, engine):
        """Requests outside Karnataka must be rejected."""
        req = FertilizerNutrientRequest(
            crop="Hybrid Maize",
            state="Maharashtra",  # UNSUPPORTED!
            target_yield_t_ha=6.0,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=180.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,
        )
        with pytest.raises(UnsupportedRegionError) as exc_info:
            engine.calculate_nutrient_demand(req)
        assert exc_info.value.code == "UNSUPPORTED_REGION"

    def test_target_yield_below_minimum_rejected(self, engine):
        """Yield target below biological threshold must be rejected."""
        # Maize minimum is 5.0 t/ha (50 q/ha)
        req = FertilizerNutrientRequest(
            crop="Hybrid Maize",
            state="Karnataka",
            target_yield_t_ha=4.0,  # Below 5.0!
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=180.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,
        )
        with pytest.raises(YieldTargetBoundaryError) as exc_info:
            engine.calculate_nutrient_demand(req)
        assert exc_info.value.code == "YIELD_TARGET_OUT_OF_BOUNDS"
        assert exc_info.value.details["min_yield_t_ha"] == 5.0

    def test_target_yield_above_maximum_rejected(self, engine):
        """Yield target above physiological ceiling must be rejected."""
        # Ragi maximum is 4.5 t/ha (45 q/ha)
        req = FertilizerNutrientRequest(
            crop="Finger Millet",
            state="Karnataka",
            target_yield_t_ha=5.5,  # Above 4.5!
            soil_nitrogen_kgha=200.0,
            soil_phosphorus_kgha=20.0,
            soil_potassium_kgha=150.0,
            phosphorus_method=PhosphorusMethod.OLSEN_P,
        )
        with pytest.raises(YieldTargetBoundaryError) as exc_info:
            engine.calculate_nutrient_demand(req)
        assert exc_info.value.details["max_yield_t_ha"] == 4.5


# ===========================================================================
# 5. ZERO-DOSE & STATUS DISCRIMINATION TESTS (REMEDIATED STAGE 17.3)
# ===========================================================================

class TestZeroDoseStatusLogic:
    def test_calculated_zero_dose_status(self, engine):
        """
        When soil test is within experimental calibration range and raw dose <= 0,
        the status must be CALCULATED_ZERO_DOSE (not unvalidated omission sufficiency).
        """
        # Aerobic Rice: K cal range 140-380. Set T=3.5 (35 q/ha), SK=350 (within cal range):
        # FK = 2.31*35 - 0.493*350 = 80.85 - 172.55 = -91.70!
        req = FertilizerNutrientRequest(
            crop="Aerobic Rice",
            state="Karnataka",
            target_yield_t_ha=3.5,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=350.0,  # 350 <= 380 (within calibration range!)
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.potassium.raw_calculated_dose_kgha < 0.0
        assert res.potassium.recommended_dose_kgha == 0.0
        assert res.potassium.status == NutrientDispositionStatus.CALCULATED_ZERO_DOSE
        # Backward compatibility check with legacy enum
        assert res.potassium.status == NutrientDoseStatus.CALCULATED_ZERO_DOSE
        assert res.potassium.status == NutrientDoseStatus.OMISSION_VALIDATED_SUFFICIENT
        # Verify no false claims of "scientifically verified sufficiency"
        assert "scientifically verified to satisfy crop uptake" not in res.potassium.status_message
        assert "mathematical outcome of the linear STCR model" in res.potassium.status_message
        assert "UAS Bengaluru" in res.potassium.status_message

    def test_out_of_calibration_extrapolation_status(self, engine):
        """
        When soil test exceeds the published calibration ceiling,
        the status must be UNCALIBRATED_EXTRAPOLATION, clamped to 0.0.
        """
        # Maize: P cal ceiling is 60.0 kg/ha. Set SP = 120.0 kg/ha:
        req = FertilizerNutrientRequest(
            crop="Hybrid Maize",
            state="Karnataka",
            target_yield_t_ha=6.0,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=120.0,  # > 60.0 kg/ha!
            soil_potassium_kgha=180.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.phosphorus.raw_calculated_dose_kgha < 0.0
        assert res.phosphorus.recommended_dose_kgha == 0.0
        assert res.phosphorus.status == NutrientDispositionStatus.UNCALIBRATED_EXTRAPOLATION
        # Backward compatibility check
        assert res.phosphorus.status == NutrientDoseStatus.UNCALIBRATED_EXTRAPOLATION
        assert res.phosphorus.status == NutrientDoseStatus.OUT_OF_CALIBRATION_EXCESS
        assert "exceeds the maximum experimental calibration ceiling" in res.phosphorus.status_message
        assert any("exceeds the verified STCR calibration ceiling" in w for w in res.warnings)


# ===========================================================================
# 6. INPUT SANITY & PYDANTIC VALIDATION TESTS
# ===========================================================================

class TestInputValidation:
    def test_negative_target_yield_rejected(self):
        with pytest.raises(ValidationError):
            FertilizerNutrientRequest(
                crop="Hybrid Maize",
                state="Karnataka",
                target_yield_t_ha=-5.0,
                soil_nitrogen_kgha=200.0,
                soil_phosphorus_kgha=20.0,
                soil_potassium_kgha=150.0,
                phosphorus_method=PhosphorusMethod.BRAY_P1,
            )

    def test_negative_soil_nutrient_rejected(self):
        with pytest.raises(ValidationError):
            FertilizerNutrientRequest(
                crop="Hybrid Maize",
                state="Karnataka",
                target_yield_t_ha=6.0,
                soil_nitrogen_kgha=-50.0,  # Negative!
                soil_phosphorus_kgha=20.0,
                soil_potassium_kgha=150.0,
                phosphorus_method=PhosphorusMethod.BRAY_P1,
            )

    def test_invalid_phosphorus_method_enum_rejected(self):
        with pytest.raises(ValidationError):
            FertilizerNutrientRequest(
                crop="Hybrid Maize",
                state="Karnataka",
                target_yield_t_ha=6.0,
                soil_nitrogen_kgha=200.0,
                soil_phosphorus_kgha=20.0,
                soil_potassium_kgha=150.0,
                phosphorus_method="spectrophotometer_xyz",  # Invalid enum!
            )


# ===========================================================================
# 7. STAGE 17.3 FORENSIC REMEDIATION TESTS
# ===========================================================================

class TestZeroDoseRemediationStage17_3:
    """
    Direct verification of Stage 17.3 forensic remediation requirements:
    - Status taxonomy (APPLICATION_REQUIRED, CALCULATED_ZERO_DOSE, UNCALIBRATED_EXTRAPOLATION)
    - Zero/negative doses as mathematical outcomes, not proof of nutrient omission
    - FYM substitution vs native soil reserves differentiation
    - Calibration maximum as experimental boundary, not biological sufficiency
    - Aerobic rice potassium handling at 3.5 t/ha and 164 kg/ha
    - Preservation of exact Stage 16.3 mathematical coefficients
    """

    def test_positive_calculated_dose_status(self, engine):
        req = FertilizerNutrientRequest(
            crop="Hybrid Maize",
            state="Karnataka",
            target_yield_t_ha=7.0,
            soil_nitrogen_kgha=210.0,
            soil_phosphorus_kgha=18.0,
            soil_potassium_kgha=140.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.nitrogen.status == NutrientDispositionStatus.APPLICATION_REQUIRED
        assert res.phosphorus.status == NutrientDispositionStatus.APPLICATION_REQUIRED
        assert res.potassium.status == NutrientDispositionStatus.APPLICATION_REQUIRED
        assert res.nitrogen.recommended_dose_kgha == 180.60
        assert "recommended to achieve the target yield" in res.nitrogen.status_message

    def test_exact_zero_calculated_dose_rice_k(self, engine):
        """Rice K at T=3.5 t/ha (35 q/ha), SK=164 kg/ha gives FK = 80.85 - 80.852 = -0.002 ~ 0.0 kg/ha."""
        req = FertilizerNutrientRequest(
            crop="Aerobic Rice",
            state="Karnataka",
            target_yield_t_ha=3.5,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=164.0,  # Within cal range [140, 380]
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.potassium.status == NutrientDispositionStatus.CALCULATED_ZERO_DOSE
        assert res.potassium.recommended_dose_kgha == 0.0
        assert res.potassium.raw_calculated_dose_kgha in (0.0, -0.0)
        assert "mathematical outcome of the linear STCR model" in res.potassium.status_message
        assert "not proof that fertilizer can safely be omitted" in res.potassium.status_message
        assert "UAS Bengaluru" in res.potassium.status_message
        assert "verified high fertility" not in res.potassium.status_message
        assert "scientifically verified to satisfy" not in res.potassium.status_message

    def test_negative_calculated_dose_within_calibration(self, engine):
        """Rice K at T=3.5 t/ha, SK=300 kg/ha gives FK = 80.85 - 147.90 = -67.05 kg/ha."""
        req = FertilizerNutrientRequest(
            crop="Aerobic Rice",
            state="Karnataka",
            target_yield_t_ha=3.5,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=300.0,  # 300 <= 380
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.potassium.status == NutrientDispositionStatus.CALCULATED_ZERO_DOSE
        assert res.potassium.recommended_dose_kgha == 0.0
        assert res.potassium.raw_calculated_dose_kgha == -67.05
        assert "empirical experimental boundary, not a biological critical sufficiency threshold" in res.potassium.status_message

    def test_soil_test_at_exact_calibration_maximum(self, engine):
        """Ragi K at T=2.5 t/ha (25 q/ha), SK=350.0 kg/ha (exact cal_max) gives FK = 58.25 - 61.25 = -3.00 kg/ha."""
        req = FertilizerNutrientRequest(
            crop="Finger Millet",
            state="Karnataka",
            target_yield_t_ha=2.5,
            soil_nitrogen_kgha=200.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=350.0,  # Exactly at cal_max (350.0)
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        # Exactly at cal_max is inside the calibrated envelope:
        assert res.potassium.status == NutrientDispositionStatus.CALCULATED_ZERO_DOSE
        assert res.potassium.recommended_dose_kgha == 0.0
        assert res.potassium.raw_calculated_dose_kgha == -3.00

    def test_soil_test_above_calibration_maximum(self, engine):
        """Ragi K at T=2.5 t/ha, SK=360.0 kg/ha (> cal_max 350.0) must be UNCALIBRATED_EXTRAPOLATION."""
        req = FertilizerNutrientRequest(
            crop="Finger Millet",
            state="Karnataka",
            target_yield_t_ha=2.5,
            soil_nitrogen_kgha=200.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=360.0,  # > 350.0
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=0.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.potassium.status == NutrientDispositionStatus.UNCALIBRATED_EXTRAPOLATION
        assert res.potassium.recommended_dose_kgha == 0.0
        assert "uncalibrated linear extrapolation artifact" in res.potassium.status_message
        assert any("exceeds the verified STCR calibration ceiling" in w for w in res.warnings)

    def test_ragi_phosphorus_fym_substitution(self, engine):
        """
        Ragi P: T=2.5 t/ha (25 q/ha), SP=25 kg/ha, FYM=10 t/ha.
        Without FYM: FP = 1.603*25 - 0.342*25 = 40.075 - 8.55 = +31.525 kg/ha (positive requirement from soil).
        FYM credit: 3.260 * 10 = 32.60 kg/ha.
        Net raw FP: 31.525 - 32.60 = -1.075 kg/ha.
        Must distinguish FYM organic credit substitution from native soil sufficiency.
        """
        req = FertilizerNutrientRequest(
            crop="Finger Millet",
            state="Karnataka",
            target_yield_t_ha=2.5,
            soil_nitrogen_kgha=200.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=150.0,
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=10.0,
        )
        res = engine.calculate_nutrient_demand(req)
        assert res.phosphorus.status == NutrientDispositionStatus.CALCULATED_ZERO_DOSE
        assert res.phosphorus.recommended_dose_kgha == 0.0
        assert res.phosphorus.raw_calculated_dose_kgha in (-1.07, -1.08)
        assert "organic nutrient credits from applied FYM (10.0 t/ha)" in res.phosphorus.status_message
        assert "input substitution balance, not proof of native soil" in res.phosphorus.status_message

    def test_all_three_crops_and_all_nine_nutrients(self, engine):
        """Verify calculation outputs across Maize, Ragi, and Rice across all 3 macronutrients."""
        crops_data = [
            ("Hybrid Maize", PhosphorusMethod.BRAY_P1, 6.0, 250.0, 25.0, 200.0, 0.0),
            ("Finger Millet", PhosphorusMethod.OLSEN_P, 3.5, 220.0, 25.0, 180.0, 5.0),
            ("Aerobic Rice", PhosphorusMethod.OLSEN_P, 4.5, 240.0, 30.0, 200.0, 5.0),
        ]
        for crop, p_method, target_t, sn, sp, sk, fym in crops_data:
            req = FertilizerNutrientRequest(
                crop=crop,
                state="Karnataka",
                target_yield_t_ha=target_t,
                soil_nitrogen_kgha=sn,
                soil_phosphorus_kgha=sp,
                soil_potassium_kgha=sk,
                phosphorus_method=p_method,
                fym_applied_t_ha=fym,
            )
            res = engine.calculate_nutrient_demand(req)
            assert res.crop == crop
            assert res.nitrogen.recommended_dose_kgha >= 0.0
            assert res.phosphorus.recommended_dose_kgha >= 0.0
            assert res.potassium.recommended_dose_kgha >= 0.0
            assert isinstance(res.nitrogen.status, NutrientDispositionStatus)
            assert isinstance(res.phosphorus.status, NutrientDispositionStatus)
            assert isinstance(res.potassium.status, NutrientDispositionStatus)

    def test_equation_coefficients_strictly_preserved(self):
        """Verify that Stage 16.3 verified equation coefficients are completely unchanged."""
        m = EQ_MAIZE_01
        assert (m.nitrogen_coeff.a, m.nitrogen_coeff.b, m.nitrogen_coeff.c_per_tonne_fym) == (3.84, 0.42, 0.0)
        assert (m.phosphorus_coeff.a, m.phosphorus_coeff.b, m.phosphorus_coeff.c_per_tonne_fym) == (1.57, 1.18, 0.0)
        assert (m.potassium_coeff.a, m.potassium_coeff.b, m.potassium_coeff.c_per_tonne_fym) == (1.15, 0.11, 0.0)

        r = EQ_RAGI_01
        assert (r.nitrogen_coeff.a, r.nitrogen_coeff.b, r.nitrogen_coeff.c_per_tonne_fym) == (9.128, 0.678, 6.350)
        assert (r.phosphorus_coeff.a, r.phosphorus_coeff.b, r.phosphorus_coeff.c_per_tonne_fym) == (1.603, 0.342, 3.260)
        assert (r.potassium_coeff.a, r.potassium_coeff.b, r.potassium_coeff.c_per_tonne_fym) == (2.330, 0.175, 0.0)

        rc = EQ_RICE_01
        assert (rc.nitrogen_coeff.a, rc.nitrogen_coeff.b, rc.nitrogen_coeff.c_per_tonne_fym) == (5.166, 0.799, 9.670)
        assert (rc.phosphorus_coeff.a, rc.phosphorus_coeff.b, rc.phosphorus_coeff.c_per_tonne_fym) == (1.636, 0.256, 0.770)
        assert (rc.potassium_coeff.a, rc.potassium_coeff.b, rc.potassium_coeff.c_per_tonne_fym) == (2.310, 0.493, 1.140)
