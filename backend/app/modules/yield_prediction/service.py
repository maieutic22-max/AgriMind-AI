"""
Crop Yield Prediction ML Service
Module: Crop Yield Prediction (Member 2)
Separate from Crop Recommendation.

Handles:
1. Model bundle loading via cached singleton pattern.
2. Canonical feature name and value normalization (crops, states, seasons).
3. Data-domain boundary checks and agronomic interpretation.
4. Transparent communication of timing limitations (pre-sowing vs in-season).
5. Safe zero-leakage inference execution.
"""

import os
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple
import numpy as np
import pandas as pd
import joblib

from app.schemas.yield_prediction import (
    CropYieldPredictRequest,
    CropYieldResponse,
    CropYieldData,
    YieldInputsSummary,
    SupportedFeaturesResponse
)
from app.core.logging import logger


class ModelLoadError(Exception):
    """Raised when the ML model artifact cannot be found or deserialized."""
    pass


class UnsupportedCropError(ValueError):
    """Raised when the specified crop is not in the trained feature space."""
    pass


class UnsupportedStateError(ValueError):
    """Raised when the specified state is not in the trained geographic feature space."""
    pass


class UnsupportedSeasonError(ValueError):
    """Raised when the specified season is not recognized."""
    pass


# Exact 53 crops recognized by the trained OneHotEncoder pipeline
CANONICAL_CROPS = [
    "Arecanut", "Arhar (Pigeon Pea)", "Bajra (Pearl Millet)", "Banana", "Barley",
    "Black pepper", "Cardamom", "Cashewnut", "Castor Seed", "Coriander",
    "Cotton", "Cowpea(Lobia)", "Dry Chillies", "Garlic", "Ginger",
    "Gram (Chickpea)", "Groundnut", "Guar seed", "Horse-gram", "Jowar (Sorghum)",
    "Jute", "Khesari", "Linseed", "Maize", "Masoor", "Mesta", "Moong", "Moth",
    "Niger Seed", "Oilseeds total", "Onion", "Other Cereals", "Other Kharif Pulses",
    "Other Oilseeds", "Other Rabi Pulses", "Peas & beans (Pulses)", "Potato",
    "Ragi (Finger Millet)", "Rapeseed & Mustard", "Rice", "Safflower", "Sannhamp",
    "Sesamum", "Small Millets", "Soyabean", "Sugarcane", "Sunflower",
    "Sweet potato", "Tapioca", "Tobacco", "Turmeric", "Urad", "Wheat"
]

# Canonical lookup mapping (lowercase -> canonical name)
CROP_LOOKUP = {c.lower(): c for c in CANONICAL_CROPS}

# Common user / regional synonyms
CROP_SYNONYMS = {
    "arhar": "Arhar (Pigeon Pea)",
    "pigeon pea": "Arhar (Pigeon Pea)",
    "pigeonpea": "Arhar (Pigeon Pea)",
    "tur": "Arhar (Pigeon Pea)",
    "bajra": "Bajra (Pearl Millet)",
    "pearl millet": "Bajra (Pearl Millet)",
    "chickpea": "Gram (Chickpea)",
    "gram": "Gram (Chickpea)",
    "chana": "Gram (Chickpea)",
    "jowar": "Jowar (Sorghum)",
    "sorghum": "Jowar (Sorghum)",
    "ragi": "Ragi (Finger Millet)",
    "finger millet": "Ragi (Finger Millet)",
    "mustard": "Rapeseed & Mustard",
    "rapeseed": "Rapeseed & Mustard",
    "sarson": "Rapeseed & Mustard",
    "green gram": "Moong",
    "mung": "Moong",
    "mungbean": "Moong",
    "black gram": "Urad",
    "urad bean": "Urad",
    "paddy": "Rice",
    "ground nut": "Groundnut",
    "peanut": "Groundnut",
    "soybean": "Soyabean",
    "cotton(lint)": "Cotton",
    "chilies": "Dry Chillies",
    "chilli": "Dry Chillies",
    "sweetpotato": "Sweet potato"
}

# 30 Indian states and union territories in the trained dataset
CANONICAL_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
    "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
    "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Sikkim",
    "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
]
STATE_LOOKUP = {s.lower(): s for s in CANONICAL_STATES}
STATE_SYNONYMS = {
    "orissa": "Odisha",
    "pondicherry": "Puducherry",
    "jammu & kashmir": "Jammu and Kashmir",
    "j&k": "Jammu and Kashmir",
    "up": "Uttar Pradesh",
    "mp": "Madhya Pradesh",
    "ap": "Andhra Pradesh",
    "wb": "West Bengal",
    "uk": "Uttarakhand",
    "nct of delhi": "Delhi"
}

# 6 Cropping seasons
CANONICAL_SEASONS = [
    "Autumn", "Kharif", "Rabi", "Summer", "Whole Year", "Winter"
]
SEASON_LOOKUP = {s.lower(): s for s in CANONICAL_SEASONS}
SEASON_SYNONYMS = {
    "monsoon": "Kharif",
    "post-monsoon": "Rabi",
    "winter": "Winter",
    "zaid": "Summer",
    "summer": "Summer",
    "annual": "Whole Year",
    "year-round": "Whole Year"
}

# Typical yield ranges in t/ha for grounded non-contradictory interpretation
CROP_TYPICAL_YIELDS = {
    "Sugarcane": (45.0, 95.0, "high-biomass perennial sugar crop"),
    "Banana": (25.0, 65.0, "heavy-biomass horticultural fruit"),
    "Potato": (12.0, 30.0, "high-yielding tuber crop"),
    "Tapioca": (15.0, 35.0, "high-yielding root starch crop"),
    "Sweet potato": (8.0, 20.0, "starchy tuber vegetable"),
    "Onion": (10.0, 25.0, "allium bulb vegetable"),
    "Ginger": (4.0, 12.0, "rhizomatous spice crop"),
    "Turmeric": (3.5, 9.0, "rhizomatous spice crop"),
    "Garlic": (3.0, 8.0, "bulbous allium spice"),
    "Rice": (1.8, 4.5, "wetland or irrigated staple cereal"),
    "Wheat": (2.0, 5.0, "irrigated temperate staple cereal"),
    "Maize": (1.8, 4.5, "versatile coarse grain cereal"),
    "Bajra (Pearl Millet)": (1.0, 2.8, "drought-tolerant semi-arid millet"),
    "Jowar (Sorghum)": (0.8, 2.2, "semi-arid dryland coarse cereal"),
    "Ragi (Finger Millet)": (1.0, 2.5, "nutritious dryland millet"),
    "Small Millets": (0.5, 1.5, "hardy minor millet"),
    "Cotton": (1.0, 2.8, "fiber commercial cash crop"),
    "Groundnut": (1.0, 2.5, "oilseed legume"),
    "Soyabean": (0.9, 2.2, "protein and oilseed legume"),
    "Moong": (0.4, 1.2, "short-duration pulse legume"),
    "Urad": (0.4, 1.2, "protein pulse legume"),
    "Gram (Chickpea)": (0.7, 1.8, "major Rabi pulse crop"),
    "Arhar (Pigeon Pea)": (0.6, 1.6, "long-duration dryland pulse"),
    "Masoor": (0.5, 1.4, "cool-season lentil pulse"),
    "Rapeseed & Mustard": (0.8, 1.8, "oilseed brassica"),
    "Sunflower": (0.6, 1.6, "oilseed cash crop"),
    "Sesamum": (0.3, 0.9, "traditional oilseed")
}


class CropYieldService:
    """
    Singleton ML Service for Crop Yield Prediction.
    Loads and caches 'ml/models/crop_yield_prediction_model.joblib'.
    """
    _instance: Optional["CropYieldService"] = None

    def __init__(self, model_path: Optional[str] = None):
        if CropYieldService._instance is not None:
            raise RuntimeError("CropYieldService is a singleton. Use get_instance().")
        self._model_path = model_path or self._resolve_model_path()
        self._bundle: Optional[Dict[str, Any]] = None
        self._pipeline = None
        self._load_count = 0
        self._load_model()

    @classmethod
    def get_instance(cls, model_path: Optional[str] = None) -> "CropYieldService":
        if cls._instance is None:
            cls._instance = cls(model_path=model_path)
        return cls._instance

    @classmethod
    def reset_instance(cls) -> None:
        """Resets the cached singleton instance for testing or reloading."""
        cls._instance = None

    def _resolve_model_path(self) -> str:
        """Locates the crop yield prediction model artifact."""
        env_path = os.getenv("CROP_YIELD_MODEL_PATH")
        if env_path:
            return os.path.abspath(env_path)

        current_dir = os.path.dirname(os.path.abspath(__file__))
        candidates = [
            # Relative from backend/app/modules/yield_prediction
            os.path.abspath(os.path.join(current_dir, "..", "..", "..", "..", "ml", "models", "crop_yield_prediction_model.joblib")),
            # Current working directory at root
            os.path.abspath(os.path.join(os.getcwd(), "ml", "models", "crop_yield_prediction_model.joblib")),
            # Current working directory inside backend/
            os.path.abspath(os.path.join(os.getcwd(), "..", "ml", "models", "crop_yield_prediction_model.joblib")),
        ]

        for cand in candidates:
            if os.path.exists(cand):
                return cand

        return candidates[0]

    def _load_model(self) -> None:
        """Loads and deserializes the model pipeline bundle into memory."""
        if not os.path.exists(self._model_path):
            logger.error(f"Crop yield prediction model artifact missing at: {self._model_path}")
            raise ModelLoadError(
                f"Yield model artifact not found at '{self._model_path}'. "
                "Ensure Stage 11 model training has completed."
            )

        try:
            logger.info(f"Loading Crop Yield Prediction Model from: {self._model_path}")
            self._bundle = joblib.load(self._model_path)
            self._load_count += 1

            required_keys = {"pipeline", "model_name", "feature_names"}
            missing_keys = required_keys - set(self._bundle.keys())
            if missing_keys:
                raise ValueError(f"Corrupted model bundle. Missing required keys: {missing_keys}")

            self._pipeline = self._bundle["pipeline"]
            logger.info(
                f"Successfully loaded {self._bundle.get('model_name', 'Yield Model')} "
                f"(load count: {self._load_count})."
            )
        except Exception as e:
            logger.error(f"Failed to deserialize yield model bundle at {self._model_path}: {e}", exc_info=True)
            raise ModelLoadError(f"Failed to load crop yield model: {str(e)}") from e

    @property
    def is_loaded(self) -> bool:
        return self._bundle is not None and self._pipeline is not None

    @property
    def load_count(self) -> int:
        return self._load_count

    @property
    def model_name(self) -> str:
        return self._bundle.get("model_name", "XGBoost Regressor") if self._bundle else "Unknown"

    @staticmethod
    def normalize_crop(crop_input: str) -> str:
        """Normalizes user crop name to the canonical trained class name."""
        clean = crop_input.strip()
        lower = clean.lower()

        if lower in CROP_LOOKUP:
            return CROP_LOOKUP[lower]
        if lower in CROP_SYNONYMS:
            return CROP_SYNONYMS[lower]

        # Partial matching check
        for syn_k, canonical in CROP_SYNONYMS.items():
            if syn_k in lower or lower in syn_k:
                return canonical
        for canonical in CANONICAL_CROPS:
            if lower in canonical.lower():
                return canonical

        raise UnsupportedCropError(
            f"Unsupported crop '{crop_input}'. Supported crops include: "
            f"{', '.join(CANONICAL_CROPS[:12])}... ({len(CANONICAL_CROPS)} total)."
        )

    @staticmethod
    def normalize_state(state_input: str) -> str:
        """Normalizes user state to the canonical Indian state name."""
        clean = state_input.strip()
        lower = clean.lower()

        if lower in STATE_LOOKUP:
            return STATE_LOOKUP[lower]
        if lower in STATE_SYNONYMS:
            return STATE_SYNONYMS[lower]

        for canonical in CANONICAL_STATES:
            if lower in canonical.lower():
                return canonical

        raise UnsupportedStateError(
            f"Unsupported state '{state_input}'. Supported states include: "
            f"{', '.join(CANONICAL_STATES[:10])}... ({len(CANONICAL_STATES)} total)."
        )

    @staticmethod
    def normalize_season(season_input: str) -> str:
        """Normalizes user season to the canonical cropping season."""
        clean = season_input.strip()
        lower = clean.lower()

        if lower in SEASON_LOOKUP:
            return SEASON_LOOKUP[lower]
        if lower in SEASON_SYNONYMS:
            return SEASON_SYNONYMS[lower]

        raise UnsupportedSeasonError(
            f"Unsupported season '{season_input}'. Must be one of: {', '.join(CANONICAL_SEASONS)}."
        )

    @staticmethod
    def validate_domain_boundaries(
        rainfall: float,
        fertilizer: float,
        pesticide: float,
        year: int
    ) -> Tuple[str, List[str]]:
        """Evaluates inputs against empirical training boundaries and logs non-blocking warnings."""
        warnings: List[str] = []
        is_out = False

        if rainfall < 300.0:
            warnings.append(
                f"Annual rainfall ({rainfall:.1f} mm) is below historical 5th percentile (300 mm). "
                "Expect severe moisture stress unless supplementary irrigation is provided."
            )
            is_out = True
        elif rainfall > 4500.0:
            warnings.append(
                f"Annual rainfall ({rainfall:.1f} mm) exceeds historical 98th percentile (4500 mm). "
                "Potential waterlogging or inundation risks may dampen actual yields."
            )
            is_out = True

        if fertilizer > 300.0:
            warnings.append(
                f"Fertilizer rate ({fertilizer:.1f} kg/ha) significantly exceeds typical Indian regional baselines "
                "(median ~137 kg/ha). Diminishing biological returns may apply."
            )
            is_out = True

        if pesticide > 1.5:
            warnings.append(
                f"Pesticide rate ({pesticide:.2f} kg/ha) is substantially higher than national agricultural average (~0.27 kg/ha)."
            )
            is_out = True

        if year > 2025:
            warnings.append(
                f"Crop year {year} represents an out-of-sample forward extrapolation beyond historical training data."
            )

        status = "out_of_domain" if is_out else "in_domain"
        return status, warnings

    def _generate_interpretation(self, crop: str, state: str, season: str, predicted_yield: float) -> str:
        """Generates a grounded, scientifically sound interpretation of the prediction."""
        profile = CROP_TYPICAL_YIELDS.get(crop)
        if profile:
            low, high, desc = profile
            if predicted_yield < low:
                comparison = f"below the normal historical range for this crop ({low:.1f} - {high:.1f} t/ha), likely reflecting moisture or input constraints."
            elif predicted_yield > high:
                comparison = f"above typical regional averages ({low:.1f} - {high:.1f} t/ha), indicating favorable rainfall and intensive agronomic management."
            else:
                comparison = f"well within the expected agronomic range ({low:.1f} - {high:.1f} t/ha) for this {desc}."
        else:
            comparison = "consistent with historical state-level statistical benchmarks."

        return (
            f"Estimated yield for {crop} in {state} during {season} season is {predicted_yield:.2f} tonnes per hectare (t/ha). "
            f"This estimate is {comparison}"
        )

    def predict(self, request: CropYieldPredictRequest) -> CropYieldResponse:
        """
        Executes leak-proof ML yield prediction for a single validated request.
        """
        if not self.is_loaded:
            self._load_model()

        # 1. Normalize Categorical Features
        canonical_crop = self.normalize_crop(request.crop)
        canonical_state = self.normalize_state(request.state)
        canonical_season = self.normalize_season(request.season)

        # 2. Check Empirical Domain Boundaries
        domain_status, warnings = self.validate_domain_boundaries(
            rainfall=request.annual_rainfall,
            fertilizer=request.fertilizer_rate_kg_ha,
            pesticide=request.pesticide_rate_kg_ha,
            year=request.crop_year
        )

        # 3. Assemble Input DataFrame with exact column names expected by ColumnTransformer
        input_data = pd.DataFrame([{
            "Crop": canonical_crop,
            "State": canonical_state,
            "Season": canonical_season,
            "Crop_Year": request.crop_year,
            "Annual_Rainfall": request.annual_rainfall,
            "Fertilizer_Rate_kg_ha": request.fertilizer_rate_kg_ha,
            "Pesticide_Rate_kg_ha": request.pesticide_rate_kg_ha
        }])

        # 4. Predict
        try:
            raw_prediction = float(self._pipeline.predict(input_data)[0])
        except Exception as e:
            logger.error(f"Inference execution failed: {e}", exc_info=True)
            raise RuntimeError(f"ML Pipeline inference failed: {str(e)}") from e

        # Harvested yield cannot be negative in physical agriculture
        predicted_yield = max(0.01, round(raw_prediction, 2))

        # 5. Build Agronomic Interpretation & Timing Limitation
        interpretation = self._generate_interpretation(
            crop=canonical_crop,
            state=canonical_state,
            season=canonical_season,
            predicted_yield=predicted_yield
        )

        timing_limitation = (
            "Agro-climatic yield estimation based on cumulative seasonal precipitation and input application rates. "
            "For pre-sowing decisions, provide projected seasonal rainfall normals and planned fertilizer/pesticide rates. "
            "This model estimates expected physiological yield and does not account for localized catastrophic loss events (e.g. hail, flash floods)."
        )

        # 6. Assemble Response
        inputs_summary = YieldInputsSummary(
            crop=canonical_crop,
            state=canonical_state,
            season=canonical_season,
            crop_year=request.crop_year,
            annual_rainfall_mm=request.annual_rainfall,
            fertilizer_rate_kg_ha=request.fertilizer_rate_kg_ha,
            pesticide_rate_kg_ha=request.pesticide_rate_kg_ha
        )

        data_payload = CropYieldData(
            crop=canonical_crop,
            state=canonical_state,
            season=canonical_season,
            crop_year=request.crop_year,
            predicted_yield=predicted_yield,
            unit="tonnes per hectare",
            model_name=self.model_name,
            model_version="1.0.0",
            domain_status=domain_status,
            warnings=warnings,
            interpretation=interpretation,
            timing_limitation=timing_limitation,
            inputs_summary=inputs_summary
        )

        meta_envelope = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "version": "v1",
            "target_variable": "Yield (tonnes per hectare)",
            "leakage_prevention": "Production strictly banned from inputs; rates computed per hectare",
            "model_type": "Gradient Boosted Decision Trees (XGBoost)"
        }

        return CropYieldResponse(
            status="success",
            data=data_payload,
            meta=meta_envelope
        )

    @staticmethod
    def get_supported_features() -> SupportedFeaturesResponse:
        """Returns metadata regarding all supported categories and numerical ranges."""
        return SupportedFeaturesResponse(
            total_crops=len(CANONICAL_CROPS),
            crops=CANONICAL_CROPS,
            total_states=len(CANONICAL_STATES),
            states=CANONICAL_STATES,
            seasons=CANONICAL_SEASONS,
            numerical_ranges={
                "annual_rainfall_mm": {"min": 300.0, "typical_mean": 1435.6, "max": 6552.7},
                "fertilizer_rate_kg_ha": {"min": 94.7, "typical_mean": 137.1, "max": 193.6},
                "pesticide_rate_kg_ha": {"min": 0.09, "typical_mean": 0.27, "max": 0.38},
                "crop_year": {"min": 1997, "max": 2030}
            }
        )


def get_crop_yield_service() -> CropYieldService:
    """Dependency injection provider for the singleton CropYieldService."""
    return CropYieldService.get_instance()
