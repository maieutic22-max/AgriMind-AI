"""
Fertilizer Nutrient Calculation Engine Service.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 17)
Specification: Calculates soil-test-based nutrient demands strictly using
Stage 16.3 verified STCR equations and safety validation rules.
"""

from typing import List, Dict, Any, Optional, Tuple
from app.schemas.fertilizer import (
    FertilizerNutrientRequest,
    FertilizerNutrientResponse,
    NutrientRequirementItem,
    NutrientDispositionStatus,
    NutrientDoseStatus,
    PhosphorusMethod,
    NitrogenMethod,
    PotassiumMethod,
)
from app.modules.fertilizer_engine.registry import (
    STCREquationRegistry,
    STCREquationDefinition,
)


class FertilizerEngineError(Exception):
    """Base exception for all fertilizer recommendation engine errors."""
    def __init__(self, message: str, code: str = "FERTILIZER_ENGINE_ERROR", details: Optional[Dict[str, Any]] = None):
        super().__init__(message)
        self.message = message
        self.code = code
        self.details = details or {}


class UnsupportedCropError(FertilizerEngineError):
    """Raised when the requested crop is not in the verified Grade A registry."""
    def __init__(self, crop: str):
        supported = [c["crop_name"] for c in STCREquationRegistry.list_supported_crops()]
        super().__init__(
            message=f"Crop '{crop}' is not supported by the verified STCR equation registry.",
            code="UNSUPPORTED_CROP",
            details={
                "requested_crop": crop,
                "supported_crops": supported,
                "reason": (
                    "AgriMind AI enforces zero agronomic fabrication. Only crops with peer-reviewed, "
                    "Grade A STCR calibration equations for Karnataka are supported."
                ),
            },
        )


class UnsupportedRegionError(FertilizerEngineError):
    """Raised when the requested state or agro-climatic region is unsupported."""
    def __init__(self, state: str, crop: str):
        super().__init__(
            message=f"State '{state}' is not supported for crop '{crop}'.",
            code="UNSUPPORTED_REGION",
            details={
                "requested_state": state,
                "requested_crop": crop,
                "supported_state": "Karnataka",
                "reason": (
                    "Currently registered Grade A STCR equations are calibrated exclusively for "
                    "Karnataka agro-climatic zones and Alfisols. Extrapolation to other states is prohibited."
                ),
            },
        )


class SoilMethodMismatchError(FertilizerEngineError):
    """Raised when a soil-test extractant method does not match equation calibration."""
    def __init__(self, nutrient: str, required_method: str, provided_method: str, crop: str, equation_id: str):
        super().__init__(
            message=(
                f"Soil test method mismatch for {nutrient}: Equation '{equation_id}' ({crop}) "
                f"requires '{required_method}', but '{provided_method}' was provided."
            ),
            code="SOIL_METHOD_MISMATCH",
            details={
                "nutrient": nutrient,
                "equation_id": equation_id,
                "crop": crop,
                "required_method": required_method,
                "provided_method": provided_method,
                "explanation": (
                    f"The STCR field calibration for {crop} ({equation_id}) was conducted exclusively using "
                    f"'{required_method}'. Chemical extractants extract distinct nutrient fractions and cannot "
                    "be interchanged without severe dosage distortion."
                ),
            },
        )


class YieldTargetBoundaryError(FertilizerEngineError):
    """Raised when target yield is outside verified experimental calibration bounds."""
    def __init__(self, target_yield_t_ha: float, bounds_t_ha: Tuple[float, float], crop: str, equation_id: str):
        super().__init__(
            message=(
                f"Target yield {target_yield_t_ha} t/ha is outside the verified calibration bounds "
                f"[{bounds_t_ha[0]}, {bounds_t_ha[1]}] t/ha for {crop} ({equation_id})."
            ),
            code="YIELD_TARGET_OUT_OF_BOUNDS",
            details={
                "target_yield_t_ha": target_yield_t_ha,
                "min_yield_t_ha": bounds_t_ha[0],
                "max_yield_t_ha": bounds_t_ha[1],
                "min_yield_q_ha": bounds_t_ha[0] * 10.0,
                "max_yield_q_ha": bounds_t_ha[1] * 10.0,
                "crop": crop,
                "equation_id": equation_id,
                "reason": (
                    "Linear STCR equations are valid only within the experimental yield range tested in "
                    "peer-reviewed field trials. Extrapolation beyond the genetic ceiling induces severe "
                    "toxic over-fertilization."
                ),
            },
        )


class SoilNutrientBoundaryError(FertilizerEngineError):
    """Raised when soil test values exceed physical arable engineering validation limits."""
    def __init__(self, nutrient: str, value: float, bounds: Tuple[float, float]):
        super().__init__(
            message=f"Soil {nutrient} value {value} kg/ha is outside plausible physical arable limits [{bounds[0]}, {bounds[1]}] kg/ha.",
            code="SOIL_NUTRIENT_OUT_OF_BOUNDS",
            details={
                "nutrient": nutrient,
                "value": value,
                "min_allowed": bounds[0],
                "max_allowed": bounds[1],
                "reason": "Input value represents corrupt or non-arable soil test data.",
            },
        )


class FertilizerNutrientEngine:
    """
    Core calculation service for Soil Test Crop Response (STCR) targeted yield nutrient recommendations.
    Enforces strict unit conversions, soil-test method validation, and multi-tier zero-dose status logic.
    """

    _INSTANCE: Optional["FertilizerNutrientEngine"] = None

    # Physical arable engineering limits for API input sanity checks
    PHYSICAL_LIMITS = {
        "nitrogen": (20.0, 750.0),
        "phosphorus": (2.0, 180.0),
        "potassium": (20.0, 900.0),
    }

    @classmethod
    def get_instance(cls) -> "FertilizerNutrientEngine":
        """Singleton accessor."""
        if cls._INSTANCE is None:
            cls._INSTANCE = cls()
        return cls._INSTANCE

    def calculate_nutrient_demand(self, request: FertilizerNutrientRequest) -> FertilizerNutrientResponse:
        """
        Execute STCR nutrient demand calculation adhering to Stage 16.3 verification rules.
        """
        # 1. State / Region Validation
        if not request.state or request.state.strip().lower() != "karnataka":
            raise UnsupportedRegionError(state=request.state, crop=request.crop)

        # 2. Equation Registry Lookup
        equation: Optional[STCREquationDefinition] = STCREquationRegistry.find_equation(
            crop_name=request.crop,
            state=request.state,
        )
        if equation is None:
            raise UnsupportedCropError(crop=request.crop)

        # 3. Soil Test Method Validation
        self._validate_soil_methods(request, equation)

        # 4. Target Yield Conversion and Boundary Checking
        target_yield_t_ha = request.target_yield_t_ha
        min_t, max_t = equation.yield_bounds_t_ha
        if target_yield_t_ha < min_t or target_yield_t_ha > max_t:
            raise YieldTargetBoundaryError(
                target_yield_t_ha=target_yield_t_ha,
                bounds_t_ha=equation.yield_bounds_t_ha,
                crop=equation.crop_name,
                equation_id=equation.equation_id,
            )

        # MANDATORY CONVERSION: t/ha to q/ha (T_q_ha = T_t_ha * 10.0)
        target_yield_q_ha = round(target_yield_t_ha * 10.0, 4)

        # 5. Physical Arable Engineering Limits
        self._validate_physical_soil_limits(request)

        # 6. Farmyard Manure (FYM) Handling
        warnings: List[str] = []
        fym_t_ha = request.fym_applied_t_ha

        if equation.supports_fym:
            fym_effective_om = round(fym_t_ha * 1000.0, 2)  # kg/ha
            fym_effective_unit = "kg/ha (converted from t/ha)"
            fym_n_credit = equation.nitrogen_coeff.c_per_tonne_fym * fym_t_ha
            fym_p_credit = equation.phosphorus_coeff.c_per_tonne_fym * fym_t_ha
            fym_k_credit = equation.potassium_coeff.c_per_tonne_fym * fym_t_ha
        else:
            # HYBRID MAIZE STRICT INORGANICS RULE (STAGE 16.3)
            fym_effective_om = 0.0
            fym_effective_unit = "not_applicable (inorganics only)"
            fym_n_credit = 0.0
            fym_p_credit = 0.0
            fym_k_credit = 0.0
            if fym_t_ha > 0.0:
                warnings.append(
                    f"Equation '{equation.equation_id}' ({equation.crop_name}) is calibrated strictly for inorganic NPK "
                    f"(Krishna Murthy et al., 2020); applied FYM ({fym_t_ha} t/ha) was not subtracted from chemical fertilizer requirements."
                )

        # 7. Execute Mathematical Equations
        # Nitrogen
        raw_fn = (
            equation.nitrogen_coeff.a * target_yield_q_ha
            - equation.nitrogen_coeff.b * request.soil_nitrogen_kgha
            - fym_n_credit
        )
        n_item, n_warn = self._evaluate_nutrient_status(
            nutrient_name="Nitrogen (N)",
            raw_calculated=raw_fn,
            soil_test_value=request.soil_nitrogen_kgha,
            soil_method=request.nitrogen_method.value,
            calibration_range=equation.n_calibration_range_kgha,
            target_yield_t_ha=target_yield_t_ha,
            fym_credit=fym_n_credit,
            fym_applied_t_ha=fym_t_ha if equation.supports_fym else 0.0,
        )
        if n_warn:
            warnings.append(n_warn)

        # Phosphorus (P2O5)
        raw_fp = (
            equation.phosphorus_coeff.a * target_yield_q_ha
            - equation.phosphorus_coeff.b * request.soil_phosphorus_kgha
            - fym_p_credit
        )
        p_item, p_warn = self._evaluate_nutrient_status(
            nutrient_name="Phosphorus (P2O5)",
            raw_calculated=raw_fp,
            soil_test_value=request.soil_phosphorus_kgha,
            soil_method=request.phosphorus_method.value,
            calibration_range=equation.p_calibration_range_kgha,
            target_yield_t_ha=target_yield_t_ha,
            fym_credit=fym_p_credit,
            fym_applied_t_ha=fym_t_ha if equation.supports_fym else 0.0,
        )
        if p_warn:
            warnings.append(p_warn)

        # Potassium (K2O)
        raw_fk = (
            equation.potassium_coeff.a * target_yield_q_ha
            - equation.potassium_coeff.b * request.soil_potassium_kgha
            - fym_k_credit
        )
        k_item, k_warn = self._evaluate_nutrient_status(
            nutrient_name="Potassium (K2O)",
            raw_calculated=raw_fk,
            soil_test_value=request.soil_potassium_kgha,
            soil_method=request.potassium_method.value,
            calibration_range=equation.k_calibration_range_kgha,
            target_yield_t_ha=target_yield_t_ha,
            fym_credit=fym_k_credit,
            fym_applied_t_ha=fym_t_ha if equation.supports_fym else 0.0,
        )
        if k_warn:
            warnings.append(k_warn)

        return FertilizerNutrientResponse(
            crop=equation.crop_name,
            equation_id=equation.equation_id,
            state=equation.state,
            zone=equation.zone,
            soil_order=equation.soil_order,
            target_yield_t_ha=target_yield_t_ha,
            target_yield_q_ha=target_yield_q_ha,
            fym_applied_t_ha=fym_t_ha,
            fym_effective_om_input=fym_effective_om,
            fym_effective_unit=fym_effective_unit,
            nitrogen=n_item,
            phosphorus=p_item,
            potassium=k_item,
            warnings=warnings,
            citation=equation.citation,
        )

    def _validate_soil_methods(self, request: FertilizerNutrientRequest, equation: STCREquationDefinition) -> None:
        """Enforce exact soil-test extractant methods required by the equation."""
        # Nitrogen method check
        if request.nitrogen_method != equation.required_nitrogen_method:
            raise SoilMethodMismatchError(
                nutrient="Nitrogen",
                required_method=equation.required_nitrogen_method.value,
                provided_method=request.nitrogen_method.value,
                crop=equation.crop_name,
                equation_id=equation.equation_id,
            )

        # Phosphorus method check (CRITICAL: Bray-1 vs Olsen)
        if request.phosphorus_method != equation.required_phosphorus_method:
            raise SoilMethodMismatchError(
                nutrient="Phosphorus",
                required_method=equation.required_phosphorus_method.value,
                provided_method=request.phosphorus_method.value,
                crop=equation.crop_name,
                equation_id=equation.equation_id,
            )

        # Potassium method check
        if request.potassium_method != equation.required_potassium_method:
            raise SoilMethodMismatchError(
                nutrient="Potassium",
                required_method=equation.required_potassium_method.value,
                provided_method=request.potassium_method.value,
                crop=equation.crop_name,
                equation_id=equation.equation_id,
            )

    def _validate_physical_soil_limits(self, request: FertilizerNutrientRequest) -> None:
        """Sanity check that soil nutrient values fall within physical arable limits."""
        for nut, (low, high) in self.PHYSICAL_LIMITS.items():
            val = getattr(request, f"soil_{nut}_kgha")
            if val < low or val > high:
                raise SoilNutrientBoundaryError(nutrient=nut.capitalize(), value=val, bounds=(low, high))

    def _evaluate_nutrient_status(
        self,
        nutrient_name: str,
        raw_calculated: float,
        soil_test_value: float,
        soil_method: str,
        calibration_range: Tuple[float, float],
        target_yield_t_ha: float,
        fym_credit: float = 0.0,
        fym_applied_t_ha: float = 0.0,
    ) -> Tuple[NutrientRequirementItem, Optional[str]]:
        """
        Evaluate calculated dose, enforce clamping, and assign distinct agronomic disposition status.
        Remediated in Stage 17.3:
        1. STCR equations calculate nutrient requirements for a specific target yield.
        2. Zero or negative calculated doses are mathematical outcomes of the linear model,
           NOT proof that fertilizer can safely be omitted long-term.
        3. Distinguishes FYM substitution credits from native soil nutrient sufficiency.
        4. Clarifies that the calibration maximum (cal_max) is an empirical experimental boundary,
           never a biological critical sufficiency threshold.
        5. Does not recommend zero fertilizer as a guaranteed safe practice.
        """
        cal_min, cal_max = calibration_range
        warning_msg: Optional[str] = None
        raw_rounded = round(raw_calculated, 2)

        # 1. Uncalibrated Extrapolation (Soil test value exceeds research calibration ceiling)
        if soil_test_value > cal_max:
            status = NutrientDispositionStatus.UNCALIBRATED_EXTRAPOLATION
            recommended_dose = 0.0
            status_message = (
                f"Soil available {nutrient_name} ({soil_test_value} kg/ha) exceeds the maximum "
                f"experimental calibration ceiling ({cal_max} kg/ha) for this STCR equation. "
                f"The calculated value ({raw_rounded} kg/ha) is an uncalibrated linear extrapolation artifact, "
                f"not a verified biological critical sufficiency threshold. Chemical fertilizer application is "
                f"clamped to 0.0 kg/ha to avoid potential toxicity or nutrient imbalance. "
                f"Consult local agricultural university (UAS Bengaluru) or KVK agronomists for high-testing soils."
            )
            warning_msg = (
                f"Soil test value for {nutrient_name} ({soil_test_value} kg/ha) exceeds the verified STCR "
                f"calibration ceiling ({cal_max} kg/ha). Dose clamped to 0.0 kg/ha as uncalibrated extrapolation."
            )

        # 2. Positive Fertilizer Requirement within Valid Range
        elif raw_calculated > 0.0:
            recommended_dose = raw_rounded
            status = NutrientDispositionStatus.APPLICATION_REQUIRED
            status_message = (
                f"Chemical {nutrient_name} fertilizer application of {recommended_dose} kg/ha is recommended "
                f"to achieve the target yield of {target_yield_t_ha} t/ha based on soil test value "
                f"{soil_test_value} kg/ha under STCR calibration."
            )

        # 3. Calculated Zero or Negative Dose within Calibration Range
        else:
            status = NutrientDispositionStatus.CALCULATED_ZERO_DOSE
            recommended_dose = 0.0

            # Distinguish FYM substitution credit vs native soil test calculation
            base_soil_calc = raw_calculated + fym_credit
            if fym_credit > 0.0 and base_soil_calc > 0.0:
                # Negative dose is primarily driven by organic manure deduction
                status_message = (
                    f"STCR equation calculates a non-positive chemical {nutrient_name} requirement "
                    f"({raw_rounded} kg/ha) for target yield {target_yield_t_ha} t/ha, because the required "
                    f"nutrient uptake is fully offset by organic nutrient credits from applied FYM "
                    f"({fym_applied_t_ha} t/ha). Chemical dose is clamped to 0.0 kg/ha. "
                    f"This zero chemical dose represents an input substitution balance, not proof of native soil "
                    f"nutrient sufficiency. Chemical fertilizer should not be omitted if organic manure application "
                    f"is reduced or omitted."
                )
            elif fym_credit > 0.0 and base_soil_calc <= 0.0:
                # Both native soil test and FYM contribute to the negative requirement
                status_message = (
                    f"STCR equation calculates a non-positive chemical {nutrient_name} requirement "
                    f"({raw_rounded} kg/ha) for target yield {target_yield_t_ha} t/ha due to combined native soil "
                    f"test reserves ({soil_test_value} kg/ha) and organic credit from FYM ({fym_applied_t_ha} t/ha). "
                    f"Chemical dose is clamped to 0.0 kg/ha. This is a mathematical result of the linear STCR model "
                    f"for this specific target yield, not proven biological sufficiency or guaranteed safe omission. "
                    f"Consult UAS Bengaluru / local KVK regarding starter or maintenance doses to prevent long-term soil depletion."
                )
            else:
                # Soil test alone resulted in non-positive requirement (no FYM credit or FYM=0)
                status_message = (
                    f"STCR equation calculates a non-positive chemical {nutrient_name} requirement "
                    f"({raw_rounded} kg/ha) for target yield {target_yield_t_ha} t/ha at soil test value "
                    f"{soil_test_value} kg/ha. Chemical dose is clamped to 0.0 kg/ha. "
                    f"This is a mathematical outcome of the linear STCR model for this specific target yield, "
                    f"not proof that fertilizer can safely be omitted long-term. The calibration maximum ({cal_max} kg/ha) "
                    f"represents an empirical experimental boundary, not a biological critical sufficiency threshold. "
                    f"For balanced crop nutrition and sustaining soil reserves, consult UAS Bengaluru / local KVK "
                    f"for maintenance or starter application guidance on medium-to-high fertility soils."
                )

        item = NutrientRequirementItem(
            nutrient=nutrient_name,
            recommended_dose_kgha=recommended_dose,
            raw_calculated_dose_kgha=raw_rounded,
            status=status,
            status_message=status_message,
            soil_test_value_kgha=soil_test_value,
            soil_test_method=soil_method,
            calibration_envelope_kgha=calibration_range,
        )
        return item, warning_msg
