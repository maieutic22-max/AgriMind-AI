"""
Crop Recommendation ML Service
Module: Crop Intelligence (Member 2)
Handles model artifact loading (cached singleton), strict feature alignment,
multi-class probabilistic inference, transparent suitability classification,
and non-contradictory grounded agronomic interpretation.
"""

import os
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
import numpy as np
import pandas as pd
import joblib

from app.schemas.crops import (
    CropRecommendationRequest,
    CropRecommendationResponse,
    CropRecommendationData,
    CropSuitabilityItem
)
from app.modules.crop_intelligence.weather_service import WeatherResolverService
from app.modules.crop_intelligence.soil_service import SoilResolverService
from app.core.logging import logger

FEATURE_NAMES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]

# Agronomic knowledge envelope boundaries verified from dataset and ICAR packages of practices
CROP_AGRONOMIC_PROFILES: Dict[str, Dict[str, Any]] = {
    "rice": {
        "min_rain": 180.0, "max_rain": 300.0, "min_temp": 20.0, "max_temp": 28.0,
        "desc": "High-water wetland cereal demanding sustained moisture (>180 mm) and warm humid weather."
    },
    "jute": {
        "min_rain": 150.0, "max_rain": 200.0, "min_temp": 23.0, "max_temp": 35.0,
        "desc": "Warm-season bast fiber crop requiring high humidity (>75%) and ample rainfall."
    },
    "chickpea": {
        "min_rain": 60.0, "max_rain": 95.0, "min_temp": 17.0, "max_temp": 20.0,
        "desc": "Cool-season post-monsoon pulse vulnerable to high humidity and waterlogging."
    },
    "kidneybeans": {
        "min_rain": 60.0, "max_rain": 150.0, "min_temp": 15.0, "max_temp": 25.0,
        "desc": "Mild-climate pulse sensitive to waterlogging; thrives in deep fertile loams."
    },
    "pigeonpeas": {
        "min_rain": 90.0, "max_rain": 200.0, "min_temp": 18.0, "max_temp": 38.0,
        "desc": "Semi-arid legume adapted to warm climates with deep root system."
    },
    "mothbeans": {
        "min_rain": 30.0, "max_rain": 75.0, "min_temp": 24.0, "max_temp": 32.0,
        "desc": "Highly drought-tolerant arid pulse requiring low rainfall and hot temperatures."
    },
    "mungbean": {
        "min_rain": 35.0, "max_rain": 60.0, "min_temp": 27.0, "max_temp": 30.0,
        "desc": "Short-duration pulse requiring warm temperatures and moderate rainfall."
    },
    "blackgram": {
        "min_rain": 60.0, "max_rain": 75.0, "min_temp": 25.0, "max_temp": 35.0,
        "desc": "Warm-season pulse preferring loamy soils with moderate moisture."
    },
    "lentil": {
        "min_rain": 35.0, "max_rain": 55.0, "min_temp": 18.0, "max_temp": 30.0,
        "desc": "Cool dry Rabi pulse requiring low atmospheric humidity."
    },
    "pomegranate": {
        "min_rain": 100.0, "max_rain": 115.0, "min_temp": 18.0, "max_temp": 25.0,
        "desc": "Subtropical fruit requiring hot dry summers and sunny weather; sensitive to excessive rainfall."
    },
    "banana": {
        "min_rain": 90.0, "max_rain": 120.0, "min_temp": 25.0, "max_temp": 30.0,
        "desc": "Heavy feeder crop requiring fertile soil with high potassium and consistent warmth."
    },
    "mango": {
        "min_rain": 85.0, "max_rain": 100.0, "min_temp": 27.0, "max_temp": 36.0,
        "desc": "Tropical tree crop needing distinct dry periods during flowering and warm weather."
    },
    "grapes": {
        "min_rain": 65.0, "max_rain": 75.0, "min_temp": 8.0, "max_temp": 42.0,
        "desc": "High potassium-demanding fruit preferring semi-arid conditions and low rainfall during ripening."
    },
    "watermelon": {
        "min_rain": 40.0, "max_rain": 60.0, "min_temp": 24.0, "max_temp": 27.0,
        "desc": "Warm, sunny, dry-weather crop; high rainfall causes fruit splitting and disease."
    },
    "muskmelon": {
        "min_rain": 20.0, "max_rain": 30.0, "min_temp": 27.0, "max_temp": 30.0,
        "desc": "Arid cucurbit requiring low humidity and hot dry sunshine during development."
    },
    "apple": {
        "min_rain": 100.0, "max_rain": 125.0, "min_temp": 21.0, "max_temp": 24.0,
        "desc": "Temperate tree crop requiring chilling temperatures and high potassium."
    },
    "orange": {
        "min_rain": 100.0, "max_rain": 120.0, "min_temp": 10.0, "max_temp": 35.0,
        "desc": "Citrus crop needing well-drained loams and moderate rainfall."
    },
    "papaya": {
        "min_rain": 140.0, "max_rain": 250.0, "min_temp": 23.0, "max_temp": 44.0,
        "desc": "Fast-growing tropical crop requiring continuous warmth and good drainage."
    },
    "coconut": {
        "min_rain": 130.0, "max_rain": 230.0, "min_temp": 25.0, "max_temp": 29.0,
        "desc": "Coastal plantation crop flourishing in humid tropical climates with regular rainfall."
    },
    "cotton": {
        "min_rain": 60.0, "max_rain": 100.0, "min_temp": 22.0, "max_temp": 26.0,
        "desc": "Deep-rooted commercial crop thriving in warm semi-arid climates with moderate rainfall."
    },
    "coffee": {
        "min_rain": 115.0, "max_rain": 200.0, "min_temp": 23.0, "max_temp": 28.0,
        "desc": "Subtropical highland crop preferring canopy shade, moderate precipitation, and humid air."
    },
    "maize": {
        "min_rain": 60.0, "max_rain": 110.0, "min_temp": 18.0, "max_temp": 27.0,
        "desc": "Warm-season cereal requiring good drainage, balanced NPK, and moderate precipitation."
    }
}


class ModelLoadError(Exception):
    """Raised when the trained machine learning model artifact cannot be found or loaded."""
    pass


class CropRecommendationService:
    """
    Service responsible for loading the trained crop recommendation model,
    maintaining it in memory, validating feature vector alignment, and executing inference.
    """

    _instance: Optional["CropRecommendationService"] = None

    def __init__(self, model_path: Optional[str] = None):
        self._model_path = model_path or self._resolve_model_path()
        self._bundle: Optional[Dict[str, Any]] = None
        self._load_count = 0
        self._load_model()

    @classmethod
    def get_instance(cls, model_path: Optional[str] = None) -> "CropRecommendationService":
        """Singleton accessor ensuring the model artifact is loaded only once across the application."""
        if cls._instance is None:
            cls._instance = cls(model_path=model_path)
        return cls._instance

    @classmethod
    def reset_instance(cls):
        """Reset singleton for unit testing and failure recovery tests."""
        cls._instance = None

    def _resolve_model_path(self) -> str:
        """Resolve absolute path to the crop recommendation model artifact."""
        env_path = os.getenv("CROP_MODEL_PATH")
        if env_path and os.path.exists(env_path):
            return os.path.abspath(env_path)

        # Standard repository relative locations
        current_dir = os.path.dirname(os.path.abspath(__file__))
        candidates = [
            # from backend/app/modules/crop_intelligence
            os.path.abspath(os.path.join(current_dir, "..", "..", "..", "..", "ml", "models", "crop_recommendation_model.joblib")),
            # if running with working directory at root
            os.path.abspath(os.path.join(os.getcwd(), "ml", "models", "crop_recommendation_model.joblib")),
            # if running from inside backend/
            os.path.abspath(os.path.join(os.getcwd(), "..", "ml", "models", "crop_recommendation_model.joblib")),
        ]

        for cand in candidates:
            if os.path.exists(cand):
                return cand

        return candidates[0]

    def _load_model(self):
        """Loads and caches the model artifact bundle in memory."""
        if not os.path.exists(self._model_path):
            logger.error(f"Crop recommendation model artifact missing at: {self._model_path}")
            raise ModelLoadError(
                f"Model artifact not found at '{self._model_path}'. "
                "Please run 'python ml/training/train_crop_recommendation.py' to generate the artifact."
            )

        try:
            logger.info(f"Loading Crop Recommendation Model from: {self._model_path}")
            self._bundle = joblib.load(self._model_path)
            self._load_count += 1

            required_keys = {"model", "label_encoder", "feature_names", "classes"}
            missing_keys = required_keys - set(self._bundle.keys())
            if missing_keys:
                raise ValueError(f"Corrupted model bundle. Missing keys: {missing_keys}")

            logger.info(
                f"Successfully loaded {self._bundle.get('model_name', 'Model')} "
                f"with {len(self._bundle['classes'])} crop classes (load count: {self._load_count})."
            )
        except Exception as e:
            logger.error(f"Failed to deserialize model artifact at {self._model_path}: {e}")
            raise ModelLoadError(f"Failed to load crop recommendation model: {str(e)}") from e

    @property
    def is_loaded(self) -> bool:
        return self._bundle is not None

    @property
    def load_count(self) -> int:
        return self._load_count

    @property
    def model_name(self) -> str:
        return self._bundle.get("model_name", "Random Forest Classifier") if self._bundle else "Unknown"

    @property
    def classes(self) -> List[str]:
        return self._bundle.get("classes", []) if self._bundle else []

    @staticmethod
    def _determine_suitability(score: float) -> str:
        """
        Classifies model voting proportion into defensible agronomic suitability tiers:
        - High Suitability: >= 0.50 (Majority consensus across ensemble decision trees)
        - Moderate Suitability: 0.20 - 0.49 (Viable alternative with substantial tree voting)
        - Low Suitability: 0.01 - 0.19 (Marginal tree voting; secondary candidate)
        - Not Recommended: < 0.01 (Zero or negligible tree support; conditions diverge)
        """
        if score >= 0.50:
            return "High Suitability"
        elif score >= 0.20:
            return "Moderate Suitability"
        elif score >= 0.01:
            return "Low Suitability"
        else:
            return "Not Recommended"

    def _generate_grounded_reason(
        self,
        crop_id: str,
        score: float,
        req: CropRecommendationRequest
    ) -> str:
        """
        Generates an agronomic explanation that is strictly non-contradictory.
        Never claims input conditions closely match when the model score is zero or negligible.
        """
        crop_lower = crop_id.lower().strip()
        crop_title = crop_id.replace("_", " ").title()
        profile = CROP_AGRONOMIC_PROFILES.get(crop_lower)

        # Case 1: Unrecommended / Zero-Score Candidate (score < 0.01)
        if score < 0.01:
            if profile:
                # Check specific divergence against known profile bounds
                if req.rainfall > profile["max_rain"] + 20:
                    return (
                        f"Not recommended (0.00% model score). Input rainfall ({req.rainfall:.1f} mm) "
                        f"substantially exceeds optimal limits for {crop_title} ({profile['max_rain']:.0f} mm max). "
                        f"{profile['desc']}"
                    )
                elif req.rainfall < profile["min_rain"] - 20:
                    return (
                        f"Not recommended (0.00% model score). Input rainfall ({req.rainfall:.1f} mm) "
                        f"is insufficient for {crop_title} ({profile['min_rain']:.0f} mm minimum needed). "
                        f"{profile['desc']}"
                    )
                elif req.temperature > profile["max_temp"] + 5:
                    return (
                        f"Not recommended (0.00% model score). Ambient temperature ({req.temperature:.1f}°C) "
                        f"is too hot for {crop_title}. {profile['desc']}"
                    )
                elif req.temperature < profile["min_temp"] - 5:
                    return (
                        f"Not recommended (0.00% model score). Ambient temperature ({req.temperature:.1f}°C) "
                        f"is too cold for {crop_title}. {profile['desc']}"
                    )
                else:
                    return (
                        f"Not recommended (0.00% model score). Combined soil chemistry (N-P-K, pH) "
                        f"diverges from training patterns for {crop_title}. {profile['desc']}"
                    )
            return (
                f"Not recommended (0.00% model score). Supplied soil and environmental parameters "
                f"diverge significantly from the cultivation requirements for {crop_title}."
            )

        # Case 2: Primary Recommendation (score >= 0.50)
        percentage = round(score * 100.0, 1)
        if score >= 0.50:
            desc_text = f" {profile['desc']}" if profile else ""
            return (
                f"Primary recommendation ({percentage}% ensemble agreement). "
                f"Input rainfall ({req.rainfall:.1f} mm), temperature ({req.temperature:.1f}°C), "
                f"and soil pH ({req.ph:.1f}) align strongly with favorable cultivation conditions for {crop_title}.{desc_text}"
            )

        # Case 3: Secondary Viable Candidate (0.01 <= score < 0.50)
        desc_text = f" {profile['desc']}" if profile else ""
        return (
            f"Alternative viable candidate ({percentage}% ensemble agreement). "
            f"Partially aligns with regional agro-climatic conditions, but shows lower overall consensus "
            f"compared to the primary recommendation.{desc_text}"
        )

    def recommend(self, request: CropRecommendationRequest) -> CropRecommendationResponse:
        """
        Execute inference for a given crop recommendation request.
        Supports both:
        1. Farmer Mode (Auto-Resolution): If weather or soil parameters are missing,
           automatically resolves them via live Open-Meteo API and regional Soil Health Card baselines.
        2. Expert Mode (Explicit Manual): Uses caller's exact numerical values.
        Preserves exact feature order: [N, P, K, temperature, humidity, ph, rainfall].
        Handles ties deterministically and transparently.
        """
        if not self.is_loaded:
            raise ModelLoadError("Crop recommendation model is not loaded.")

        resolved_sources: Dict[str, str] = {}
        auto_resolved_count = 0

        # Auto-resolve weather if any climatic parameter is omitted
        temp = request.temperature
        humidity = request.humidity
        rainfall = request.rainfall

        if temp is None or humidity is None or rainfall is None:
            weather_info = WeatherResolverService.resolve_weather(
                district=request.district,
                lat=request.latitude,
                lon=request.longitude
            )
            if temp is None:
                temp = weather_info["temperature"]
                auto_resolved_count += 1
            if humidity is None:
                humidity = weather_info["humidity"]
                auto_resolved_count += 1
            if rainfall is None:
                rainfall = weather_info["rainfall"]
                auto_resolved_count += 1
            resolved_sources["weather"] = weather_info["source"]

        # Auto-resolve soil chemistry if any NPK or pH parameter is omitted
        n = request.nitrogen
        p = request.phosphorus
        k = request.potassium
        ph = request.ph

        if n is None or p is None or k is None or ph is None:
            soil_info = SoilResolverService.resolve_soil(
                district=request.district,
                soil_type=request.soil_type
            )
            if n is None:
                n = soil_info["nitrogen"]
                auto_resolved_count += 1
            if p is None:
                p = soil_info["phosphorus"]
                auto_resolved_count += 1
            if k is None:
                k = soil_info["potassium"]
                auto_resolved_count += 1
            if ph is None:
                ph = soil_info["ph"]
                auto_resolved_count += 1
            resolved_sources["soil"] = soil_info["source"]

        resolution_mode = "auto_resolved" if auto_resolved_count > 0 else "manual_override"

        # Complete effective request used for agronomic grounding and validation
        effective_request = CropRecommendationRequest(
            nitrogen=n,
            phosphorus=p,
            potassium=k,
            temperature=temp,
            humidity=humidity,
            ph=ph,
            rainfall=rainfall,
            district=request.district,
            state=request.state,
            latitude=request.latitude,
            longitude=request.longitude,
            soil_type=request.soil_type,
            farm_id=request.farm_id,
            field_id=request.field_id
        )

        # 1. Strictly align features to model signature as a named DataFrame
        feature_df = pd.DataFrame([{
            "N": float(n),
            "P": float(p),
            "K": float(k),
            "temperature": float(temp),
            "humidity": float(humidity),
            "ph": float(ph),
            "rainfall": float(rainfall)
        }], columns=FEATURE_NAMES)

        model = self._bundle["model"]
        classes = self._bundle["classes"]

        # 2. Model inference via predict_proba
        probabilities = model.predict_proba(feature_df)[0]

        # 3. Create candidate list with deterministic tie-breaking (by -score, then alphabetical crop_id)
        candidates = []
        for class_idx, crop_id in enumerate(classes):
            prob = float(probabilities[class_idx])
            candidates.append({
                "class_idx": class_idx,
                "crop_id": crop_id,
                "score": round(prob, 4)
            })

        # Sort: descending score, ascending alphabetical crop_id for ties
        candidates.sort(key=lambda c: (-c["score"], c["crop_id"]))

        # Count score occurrences to detect ties
        score_counts: Dict[float, int] = {}
        for c in candidates:
            score_counts[c["score"]] = score_counts.get(c["score"], 0) + 1

        # 4. Build ranked items
        ranked_items: List[CropSuitabilityItem] = []
        for rank_idx, c in enumerate(candidates, start=1):
            crop_id = c["crop_id"]
            crop_name = crop_id.replace("_", " ").title()
            score = c["score"]
            percentage = round(score * 100.0, 2)
            is_tied = score_counts[score] > 1

            # Determine suitability using defensible thresholds
            suitability = self._determine_suitability(score)

            # Generate grounded, non-contradictory explanation
            reason = self._generate_grounded_reason(crop_id, score, effective_request)

            # Formulate transparent score note
            if is_tied and score < 0.01:
                score_note = (
                    "Model score is 0.00% (tied with other unrecommended crops). "
                    "Display order among zero-score candidates is alphabetical and does not indicate relative viability."
                )
            elif is_tied:
                score_note = (
                    f"Ensemble voting proportion ({percentage}%). "
                    "Tied with other candidates sharing equal tree consensus; does not guarantee harvest yield."
                )
            else:
                score_note = (
                    f"Ensemble tree voting proportion ({percentage}%). "
                    "Reflects relative training pattern match, not a calibrated harvest yield guarantee."
                )

            item = CropSuitabilityItem(
                rank=rank_idx,
                crop_id=crop_id,
                crop_name=crop_name,
                model_score=score,
                model_score_percentage=percentage,
                confidence_score=score,
                confidence_percentage=percentage,
                suitability=suitability,
                is_tied=is_tied,
                agronomic_reason=reason,
                model_score_note=score_note
            )
            ranked_items.append(item)

        top_crop = ranked_items[0]
        top_3 = ranked_items[:3]
        top_5 = ranked_items[:5]

        # Echo input parameters
        inputs_dict = {
            "nitrogen": float(n),
            "phosphorus": float(p),
            "potassium": float(k),
            "temperature": float(temp),
            "humidity": float(humidity),
            "ph": float(ph),
            "rainfall": float(rainfall)
        }

        now_utc = datetime.now(timezone.utc).isoformat()
        recommendation_id = f"rec_{uuid.uuid4()}"

        data_payload = CropRecommendationData(
            recommendation_id=recommendation_id,
            evaluated_at=now_utc,
            model_name=self.model_name,
            model_version="1.0.0",
            resolution_mode=resolution_mode,
            resolved_sources=resolved_sources,
            input_parameters=inputs_dict,
            top_crop=top_crop,
            top_3_recommendations=top_3,
            top_5_recommendations=top_5
        )

        meta_envelope = {
            "timestamp": now_utc,
            "version": "v1",
            "model_type": "RandomForestClassifier",
            "features_evaluated": FEATURE_NAMES,
            "suitability_thresholds": {
                "High Suitability": "model_score >= 0.50",
                "Moderate Suitability": "0.20 <= model_score < 0.50",
                "Low Suitability": "0.01 <= model_score < 0.20",
                "Not Recommended": "model_score < 0.01"
            }
        }

        return CropRecommendationResponse(
            status="success",
            data=data_payload,
            meta=meta_envelope
        )


def get_crop_recommendation_service() -> CropRecommendationService:
    """Dependency injection helper returning the cached CropRecommendationService singleton."""
    return CropRecommendationService.get_instance()
