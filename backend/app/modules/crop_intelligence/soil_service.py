"""
Soil Knowledge Base & Regional Soil Health Card Resolver
Module: Crop Intelligence (Member 2)
Provides baseline nutrient distributions (N, P, K, pH) derived from
Government of India Soil Health Card (SHC) district data and
ICAR qualitative soil classification profiles.
"""

from typing import Dict, Any, Optional

# Standard qualitative soil types with realistic agronomic baselines
SOIL_TYPE_PROFILES: Dict[str, Dict[str, Any]] = {
    "black": {
        "name": "Black Cotton Soil (Regur)",
        "description": "Clay-rich, moisture-retentive basaltic soil; naturally high in Potassium, moderate in Phosphorus, low in Nitrogen.",
        "nitrogen": 68.0,
        "phosphorus": 38.0,
        "potassium": 195.0,
        "ph": 7.8,
        "texture": "Clay / Heavy Loam"
    },
    "red": {
        "name": "Red & Laterite Soil",
        "description": "Iron-rich, permeable acidic soil; low in Nitrogen and Phosphorus, moderate in Potassium.",
        "nitrogen": 52.0,
        "phosphorus": 24.0,
        "potassium": 125.0,
        "ph": 6.2,
        "texture": "Sandy Clay / Porous Loam"
    },
    "alluvial": {
        "name": "Alluvial River Loam",
        "description": "Highly fertile sedimentary river basin soil; balanced macronutrients and neutral pH.",
        "nitrogen": 98.0,
        "phosphorus": 48.0,
        "potassium": 160.0,
        "ph": 7.1,
        "texture": "Silt Loam"
    },
    "sandy": {
        "name": "Sandy & Arid Soil",
        "description": "Coarse, rapid-draining soil with low organic matter; requires targeted nutrient management.",
        "nitrogen": 36.0,
        "phosphorus": 18.0,
        "potassium": 75.0,
        "ph": 7.9,
        "texture": "Coarse Sand"
    },
    "clay_loam": {
        "name": "Clay Loam Soil",
        "description": "Balanced high-nutrient agricultural loam with strong water retention and neutral-to-mildly alkaline pH.",
        "nitrogen": 86.0,
        "phosphorus": 44.0,
        "potassium": 165.0,
        "ph": 7.3,
        "texture": "Clay Loam"
    }
}

# District-wise median soil health card baselines (Government of India SHC averages)
DISTRICT_SOIL_BASELINES: Dict[str, Dict[str, Any]] = {
    "pune": {"nitrogen": 72.0, "phosphorus": 42.0, "potassium": 210.0, "ph": 7.6, "primary_soil": "black"},
    "nashik": {"nitrogen": 68.0, "phosphorus": 40.0, "potassium": 220.0, "ph": 7.5, "primary_soil": "black"},
    "ahmednagar": {"nitrogen": 55.0, "phosphorus": 35.0, "potassium": 180.0, "ph": 7.9, "primary_soil": "black"},
    "satara": {"nitrogen": 78.0, "phosphorus": 45.0, "potassium": 195.0, "ph": 7.3, "primary_soil": "red"},
    "sangli": {"nitrogen": 62.0, "phosphorus": 38.0, "potassium": 230.0, "ph": 7.7, "primary_soil": "black"},
    "solapur": {"nitrogen": 50.0, "phosphorus": 30.0, "potassium": 170.0, "ph": 8.0, "primary_soil": "black"},
    "kolhapur": {"nitrogen": 85.0, "phosphorus": 48.0, "potassium": 185.0, "ph": 6.9, "primary_soil": "clay_loam"},
    "nagpur": {"nitrogen": 65.0, "phosphorus": 36.0, "potassium": 190.0, "ph": 7.6, "primary_soil": "black"},
    "aurangabad": {"nitrogen": 58.0, "phosphorus": 32.0, "potassium": 175.0, "ph": 7.8, "primary_soil": "black"},
    "amravati": {"nitrogen": 62.0, "phosphorus": 34.0, "potassium": 185.0, "ph": 7.7, "primary_soil": "black"},

    "ludhiana": {"nitrogen": 105.0, "phosphorus": 52.0, "potassium": 160.0, "ph": 7.2, "primary_soil": "alluvial"},
    "amritsar": {"nitrogen": 110.0, "phosphorus": 50.0, "potassium": 155.0, "ph": 7.3, "primary_soil": "alluvial"},
    "karnal": {"nitrogen": 102.0, "phosphorus": 48.0, "potassium": 165.0, "ph": 7.4, "primary_soil": "alluvial"},
    "hisar": {"nitrogen": 48.0, "phosphorus": 24.0, "potassium": 95.0, "ph": 8.1, "primary_soil": "sandy"},

    "varanasi": {"nitrogen": 95.0, "phosphorus": 45.0, "potassium": 145.0, "ph": 7.2, "primary_soil": "alluvial"},
    "gorakhpur": {"nitrogen": 92.0, "phosphorus": 42.0, "potassium": 140.0, "ph": 7.1, "primary_soil": "alluvial"},
    "lucknow": {"nitrogen": 88.0, "phosphorus": 44.0, "potassium": 150.0, "ph": 7.3, "primary_soil": "alluvial"},
    "patna": {"nitrogen": 96.0, "phosphorus": 46.0, "potassium": 150.0, "ph": 7.2, "primary_soil": "alluvial"},

    "guntur": {"nitrogen": 75.0, "phosphorus": 40.0, "potassium": 190.0, "ph": 7.7, "primary_soil": "black"},
    "kurnool": {"nitrogen": 55.0, "phosphorus": 30.0, "potassium": 160.0, "ph": 7.8, "primary_soil": "red"},
    "warangal": {"nitrogen": 68.0, "phosphorus": 35.0, "potassium": 175.0, "ph": 7.4, "primary_soil": "red"},
    "hyderabad": {"nitrogen": 64.0, "phosphorus": 34.0, "potassium": 165.0, "ph": 7.5, "primary_soil": "red"},

    "belagavi": {"nitrogen": 76.0, "phosphorus": 44.0, "potassium": 180.0, "ph": 7.1, "primary_soil": "black"},
    "dharwad": {"nitrogen": 70.0, "phosphorus": 38.0, "potassium": 185.0, "ph": 7.4, "primary_soil": "black"},
    "mandya": {"nitrogen": 82.0, "phosphorus": 46.0, "potassium": 155.0, "ph": 6.8, "primary_soil": "red"},
    "coimbatore": {"nitrogen": 65.0, "phosphorus": 32.0, "potassium": 140.0, "ph": 7.3, "primary_soil": "red"},
    "thanjavur": {"nitrogen": 94.0, "phosphorus": 48.0, "potassium": 165.0, "ph": 7.0, "primary_soil": "alluvial"},

    "surat": {"nitrogen": 80.0, "phosphorus": 42.0, "potassium": 195.0, "ph": 7.6, "primary_soil": "black"},
    "rajkot": {"nitrogen": 52.0, "phosphorus": 28.0, "potassium": 145.0, "ph": 8.0, "primary_soil": "sandy"},
    "indore": {"nitrogen": 70.0, "phosphorus": 38.0, "potassium": 200.0, "ph": 7.6, "primary_soil": "black"},
    "bhopal": {"nitrogen": 74.0, "phosphorus": 40.0, "potassium": 190.0, "ph": 7.5, "primary_soil": "black"},

    "burdwan": {"nitrogen": 105.0, "phosphorus": 52.0, "potassium": 170.0, "ph": 6.8, "primary_soil": "alluvial"},
    "hooghly": {"nitrogen": 100.0, "phosphorus": 50.0, "potassium": 165.0, "ph": 6.9, "primary_soil": "alluvial"},
    "guwahati": {"nitrogen": 90.0, "phosphorus": 42.0, "potassium": 150.0, "ph": 6.5, "primary_soil": "alluvial"},
}


class SoilResolverService:
    """
    Resolves soil chemistry features (Nitrogen, Phosphorus, Potassium, and pH)
    from visual soil types and regional Soil Health Card district data.
    """

    @classmethod
    def get_supported_soil_types(cls) -> Dict[str, Dict[str, Any]]:
        """Returns standard visual soil types for farmer selection."""
        return SOIL_TYPE_PROFILES

    @classmethod
    def get_supported_districts(cls) -> Dict[str, Dict[str, Any]]:
        """Returns configured district soil baselines."""
        return DISTRICT_SOIL_BASELINES

    @classmethod
    def resolve_soil(
        cls,
        district: Optional[str] = None,
        soil_type: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Resolves (nitrogen, phosphorus, potassium, ph) based on district and/or soil_type.
        """
        district_key = district.lower().strip() if district else None
        soil_key = soil_type.lower().strip() if soil_type else None

        district_data = DISTRICT_SOIL_BASELINES.get(district_key) if district_key else None
        soil_data = SOIL_TYPE_PROFILES.get(soil_key) if soil_key else None

        # Case 1: Both district and specific soil type provided -> Blend district base with texture modifiers
        if district_data and soil_data:
            nitrogen = round((district_data["nitrogen"] * 0.6) + (soil_data["nitrogen"] * 0.4), 1)
            phosphorus = round((district_data["phosphorus"] * 0.6) + (soil_data["phosphorus"] * 0.4), 1)
            potassium = round((district_data["potassium"] * 0.6) + (soil_data["potassium"] * 0.4), 1)
            ph = round((district_data["ph"] * 0.6) + (soil_data["ph"] * 0.4), 1)
            source = f"District SHC Benchmark ({district_key.title()}) + {soil_data['name']}"

        # Case 2: Only district provided -> Use district primary soil baseline
        elif district_data:
            nitrogen = float(district_data["nitrogen"])
            phosphorus = float(district_data["phosphorus"])
            potassium = float(district_data["potassium"])
            ph = float(district_data["ph"])
            source = f"District Soil Health Card Median ({district_key.title()})"

        # Case 3: Only soil type provided -> Use generic soil type profile
        elif soil_data:
            nitrogen = float(soil_data["nitrogen"])
            phosphorus = float(soil_data["phosphorus"])
            potassium = float(soil_data["potassium"])
            ph = float(soil_data["ph"])
            source = f"Standard Agronomic Baseline ({soil_data['name']})"

        # Case 4: Neither provided -> Default to balanced national agricultural loam
        else:
            default_soil = SOIL_TYPE_PROFILES["alluvial"]
            nitrogen = float(default_soil["nitrogen"])
            phosphorus = float(default_soil["phosphorus"])
            potassium = float(default_soil["potassium"])
            ph = float(default_soil["ph"])
            source = "National Agricultural Baseline (Balanced Loam)"

        return {
            "nitrogen": nitrogen,
            "phosphorus": phosphorus,
            "potassium": potassium,
            "ph": ph,
            "source": source,
            "soil_type_detected": soil_key or (district_data["primary_soil"] if district_data else "alluvial")
        }
