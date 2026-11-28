"""
STCR Equation Registry for Fertilizer Recommendation Engine.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 17)
Specification: Stores ONLY the three Grade A peer-reviewed STCR equations verified in Stage 16.3.
Strictly prohibits arbitrary or unverified equations.
"""

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple, Callable
from app.schemas.fertilizer import PhosphorusMethod, NitrogenMethod, PotassiumMethod


@dataclass(frozen=True)
class NutrientEquationCoefficients:
    """Coefficients for a single nutrient equation: FD = a*T - b*STV - c*OM."""
    a: float  # Multiplier for target yield in q/ha
    b: float  # Multiplier for soil test value in kg/ha
    c_per_kg_om: float  # Multiplier when OM is entered in kg/ha (0.0 if not supported)
    c_per_tonne_fym: float  # Multiplier when FYM is entered in t/ha (c_per_kg_om * 1000.0)


@dataclass(frozen=True)
class STCREquationDefinition:
    """Immutable definition of a verified STCR targeted yield equation system."""
    equation_id: str
    crop_name: str
    botanical_name: str
    state: str
    zone: str
    soil_order: str
    yield_bounds_q_ha: Tuple[float, float]
    yield_bounds_t_ha: Tuple[float, float]
    nitrogen_coeff: NutrientEquationCoefficients
    phosphorus_coeff: NutrientEquationCoefficients
    potassium_coeff: NutrientEquationCoefficients
    required_nitrogen_method: NitrogenMethod
    required_phosphorus_method: PhosphorusMethod
    required_potassium_method: PotassiumMethod
    n_calibration_range_kgha: Tuple[float, float]
    p_calibration_range_kgha: Tuple[float, float]
    k_calibration_range_kgha: Tuple[float, float]
    supports_fym: bool
    citation: str
    journal: str
    grade: str = "Grade A"


# ---------------------------------------------------------------------------
# DEFINITIVE GRADE A VERIFIED EQUATION DEFINITIONS (STAGE 16.3)
# ---------------------------------------------------------------------------

EQ_MAIZE_01 = STCREquationDefinition(
    equation_id="EQ-MAIZE-01",
    crop_name="Hybrid Maize",
    botanical_name="Zea mays",
    state="Karnataka",
    zone="Zone 6 (Southern Dry Zone)",
    soil_order="Alfisol (Red Sandy Loam)",
    yield_bounds_q_ha=(50.0, 80.0),
    yield_bounds_t_ha=(5.0, 8.0),
    nitrogen_coeff=NutrientEquationCoefficients(
        a=3.84,
        b=0.42,
        c_per_kg_om=0.0,
        c_per_tonne_fym=0.0,  # FYM terms strictly REMOVED in Stage 16.3 audit
    ),
    phosphorus_coeff=NutrientEquationCoefficients(
        a=1.57,
        b=1.18,
        c_per_kg_om=0.0,
        c_per_tonne_fym=0.0,
    ),
    potassium_coeff=NutrientEquationCoefficients(
        a=1.15,
        b=0.11,
        c_per_kg_om=0.0,
        c_per_tonne_fym=0.0,
    ),
    required_nitrogen_method=NitrogenMethod.KMNO4_N,
    required_phosphorus_method=PhosphorusMethod.BRAY_P1,  # Bray's No. 1 is MANDATORY for Mandya Alfisols
    required_potassium_method=PotassiumMethod.NH4OAC_K,
    n_calibration_range_kgha=(180.0, 420.0),
    p_calibration_range_kgha=(15.0, 60.0),
    k_calibration_range_kgha=(130.0, 380.0),
    supports_fym=False,
    citation=(
        "Krishna Murthy, R., Bhavya, N., Govinda, K., Uday Kumar, S. N., "
        "Basavaraja, P. K., and Saqeebulla, H. M. (2020). Influence of different approaches "
        "and forms of fertilizer application on yield and nutrient uptake of hybrid maize. "
        "Journal of Pharmacognosy and Phytochemistry, 9(5), 2384-2388. ZARS Mandya, UAS Bengaluru."
    ),
    journal="Journal of Pharmacognosy and Phytochemistry, 2020; 9(5): 2384-2388",
    grade="Grade A",
)

EQ_RAGI_01 = STCREquationDefinition(
    equation_id="EQ-RAGI-01",
    crop_name="Finger Millet",
    botanical_name="Eleusine coracana",
    state="Karnataka",
    zone="Zone 5 (Eastern Dry Zone)",
    soil_order="Alfisol (Red Sandy Loam)",
    yield_bounds_q_ha=(25.0, 45.0),
    yield_bounds_t_ha=(2.5, 4.5),
    nitrogen_coeff=NutrientEquationCoefficients(
        a=9.128,
        b=0.678,
        c_per_kg_om=0.00635,
        c_per_tonne_fym=6.350,  # 0.00635 * 1000.0
    ),
    phosphorus_coeff=NutrientEquationCoefficients(
        a=1.603,
        b=0.342,
        c_per_kg_om=0.00326,
        c_per_tonne_fym=3.260,  # 0.00326 * 1000.0
    ),
    potassium_coeff=NutrientEquationCoefficients(
        a=2.330,
        b=0.175,
        c_per_kg_om=0.0,
        c_per_tonne_fym=0.0,
    ),
    required_nitrogen_method=NitrogenMethod.KMNO4_N,
    required_phosphorus_method=PhosphorusMethod.OLSEN_P,  # Olsen's extractant MANDATORY
    required_potassium_method=PotassiumMethod.NH4OAC_K,
    n_calibration_range_kgha=(150.0, 380.0),
    p_calibration_range_kgha=(12.0, 55.0),
    k_calibration_range_kgha=(120.0, 350.0),
    supports_fym=True,
    citation=(
        "Basavaraja, P. K., Saqeebulla, H. M., Dey, P., and Patil, S. (2017). "
        "Evaluation of different approaches of fertilizer recommendation on finger millet "
        "(Eleusine coracana L.) yield, nutrient requirement and economics. "
        "International Journal of Farm Sciences, 7(2), 102-107. GKVK, UAS Bengaluru."
    ),
    journal="International Journal of Farm Sciences, 2017; 7(2): 102-107",
    grade="Grade A",
)

EQ_RICE_01 = STCREquationDefinition(
    equation_id="EQ-RICE-01",
    crop_name="Aerobic Rice",
    botanical_name="Oryza sativa",
    state="Karnataka",
    zone="Zone 6 (Southern Dry Zone)",
    soil_order="Alfisol (Clayey Loam)",
    yield_bounds_q_ha=(35.0, 65.0),
    yield_bounds_t_ha=(3.5, 6.5),
    nitrogen_coeff=NutrientEquationCoefficients(
        a=5.166,
        b=0.799,
        c_per_kg_om=0.00967,
        c_per_tonne_fym=9.670,  # 0.00967 * 1000.0
    ),
    phosphorus_coeff=NutrientEquationCoefficients(
        a=1.636,
        b=0.256,
        c_per_kg_om=0.000770,
        c_per_tonne_fym=0.770,  # 0.000770 * 1000.0
    ),
    potassium_coeff=NutrientEquationCoefficients(
        a=2.310,
        b=0.493,
        c_per_kg_om=0.001140,
        c_per_tonne_fym=1.140,  # 0.001140 * 1000.0
    ),
    required_nitrogen_method=NitrogenMethod.KMNO4_N,
    required_phosphorus_method=PhosphorusMethod.OLSEN_P,  # Olsen's extractant MANDATORY
    required_potassium_method=PotassiumMethod.NH4OAC_K,
    n_calibration_range_kgha=(180.0, 400.0),
    p_calibration_range_kgha=(15.0, 65.0),
    k_calibration_range_kgha=(140.0, 380.0),
    supports_fym=True,
    citation=(
        "Basavaraja, P. K., Saqeebulla, H. M., Dey, P., and Prakash, S. S. (2016). "
        "Fertilizer prescription equations for targeted yield of rice (Oryza sativa L.) "
        "and their validation under aerobic condition. International Journal of Agriculture "
        "Sciences, 8(4), 1003-1008. ZARS Mandya, UAS Bengaluru."
    ),
    journal="International Journal of Agriculture Sciences, 2016; 8(4): 1003-1008",
    grade="Grade A",
)


class STCREquationRegistry:
    """
    Registry management class providing strictly controlled lookup for verified STCR equations.
    Guarantees zero unverified crops or invented equations.
    """

    _REGISTRY: Dict[str, STCREquationDefinition] = {
        "EQ-MAIZE-01": EQ_MAIZE_01,
        "EQ-RAGI-01": EQ_RAGI_01,
        "EQ-RICE-01": EQ_RICE_01,
    }

    _CROP_ALIAS_MAP: Dict[str, str] = {
        # Hybrid Maize aliases
        "hybrid maize": "EQ-MAIZE-01",
        "maize": "EQ-MAIZE-01",
        "corn": "EQ-MAIZE-01",
        "zea mays": "EQ-MAIZE-01",
        # Finger Millet aliases
        "finger millet": "EQ-RAGI-01",
        "ragi": "EQ-RAGI-01",
        "finger millet (ragi)": "EQ-RAGI-01",
        "eleusine coracana": "EQ-RAGI-01",
        # Aerobic Rice aliases
        "aerobic rice": "EQ-RICE-01",
        "rice (aerobic)": "EQ-RICE-01",
        "rice": "EQ-RICE-01",
        "paddy (aerobic)": "EQ-RICE-01",
        "oryza sativa": "EQ-RICE-01",
    }

    @classmethod
    def get_by_id(cls, equation_id: str) -> Optional[STCREquationDefinition]:
        """Look up an equation definition by its canonical ID."""
        return cls._REGISTRY.get(equation_id.upper())

    @classmethod
    def find_equation(cls, crop_name: str, state: str = "Karnataka") -> Optional[STCREquationDefinition]:
        """
        Look up a verified equation by crop name and state.
        Returns None if the crop is unsupported or outside verified state calibrations.
        """
        if not state or state.strip().lower() != "karnataka":
            return None

        normalized_crop = crop_name.strip().lower()
        equation_id = cls._CROP_ALIAS_MAP.get(normalized_crop)
        if not equation_id:
            return None
        return cls._REGISTRY.get(equation_id)

    @classmethod
    def list_all_equations(cls) -> List[STCREquationDefinition]:
        """Return a list of all verified equations in the registry."""
        return list(cls._REGISTRY.values())

    @classmethod
    def list_supported_crops(cls) -> List[Dict[str, Any]]:
        """Return metadata for all supported crop systems."""
        return [
            {
                "equation_id": eq.equation_id,
                "crop_name": eq.crop_name,
                "botanical_name": eq.botanical_name,
                "state": eq.state,
                "zone": eq.zone,
                "soil_order": eq.soil_order,
                "yield_range_t_ha": eq.yield_bounds_t_ha,
                "yield_range_q_ha": eq.yield_bounds_q_ha,
                "required_phosphorus_method": eq.required_phosphorus_method.value,
                "supports_fym": eq.supports_fym,
                "citation": eq.citation,
            }
            for eq in cls._REGISTRY.values()
        ]
