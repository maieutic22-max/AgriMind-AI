import math
from datetime import datetime, date, timedelta, timezone
from typing import Dict, Any, List, Optional, Tuple, Union
from app.modules.digital_twin.weather_service import WeatherService

# -----------------------------------------------------------------------------------
# Scientifically Justified Crop Parameters (ICAR / State Agricultural Universities / FAO)
# -----------------------------------------------------------------------------------
CROP_AGRONOMIC_MODELS: Dict[str, Dict[str, Any]] = {
    "Maize": {
        "scientific_name": "Zea mays L.",
        "t_base": 10.0,
        "t_upper": 30.0,
        "total_gdd_maturity": 1500.0,
        "typical_duration_days": 105,
        "is_provisional": False,
        "source_reference": "McMaster & Wilhelm (1997) / Ritchie et al. (1993) Corn Growth and Development, Iowa State University Extension",
        "stages": [
            {"name": "Planting & Germination", "gdd_min": 0, "gdd_max": 75, "visual_stage": "Preparation", "desc": "Seed imbibition, radicle and coleoptile emergence beneath soil surface."},
            {"name": "Seedling Emergence (VE-V2)", "gdd_min": 75, "gdd_max": 200, "visual_stage": "Seedling", "desc": "First true leaves unfurl; nodal root system begins development."},
            {"name": "Vegetative Growth (V3-V8)", "gdd_min": 200, "gdd_max": 650, "visual_stage": "Vegetative", "desc": "Rapid stalk elongation, leaf collar development, and nutrient uptake."},
            {"name": "Tasseling & Silking (VT-R1)", "gdd_min": 650, "gdd_max": 950, "visual_stage": "Flowering", "desc": "Pollen shedding from tassels; silks emerge from ear shoots for pollination."},
            {"name": "Grain Filling & Blister (R2-R4)", "gdd_min": 950, "gdd_max": 1300, "visual_stage": "Flowering", "desc": "Kernel development through blister, milk, and dough stages."},
            {"name": "Physiological Maturity (R6)", "gdd_min": 1300, "gdd_max": 1500, "visual_stage": "Maturity", "desc": "Black layer formation at kernel base; maximum dry matter accumulation."},
            {"name": "Harvest Ready", "gdd_min": 1500, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Grain moisture drops below 18-20%; ready for harvesting machinery."},
        ],
    },
    "Soybean": {
        "scientific_name": "Glycine max (L.) Merr.",
        "t_base": 10.0,
        "t_upper": 30.0,
        "total_gdd_maturity": 1400.0,
        "typical_duration_days": 95,
        "is_provisional": False,
        "source_reference": "Fehr & Caviness (1977) Stages of Soybean Development / FAO Irrigation and Drainage Paper 56",
        "stages": [
            {"name": "Germination & Emergence (VE)", "gdd_min": 0, "gdd_max": 90, "visual_stage": "Seedling", "desc": "Cotyledons emerge through soil and turn green."},
            {"name": "Vegetative Development (V1-V4)", "gdd_min": 90, "gdd_max": 400, "visual_stage": "Vegetative", "desc": "Trifoliate leaves develop and atmospheric nitrogen fixation nodes form."},
            {"name": "Flowering (R1-R2)", "gdd_min": 400, "gdd_max": 750, "visual_stage": "Flowering", "desc": "Purple or white flowers bloom along the main stem nodes."},
            {"name": "Pod Formation (R3-R4)", "gdd_min": 750, "gdd_max": 1050, "visual_stage": "Flowering", "desc": "Elongation of pods along stems; highly sensitive to moisture stress."},
            {"name": "Seed Filling (R5-R6)", "gdd_min": 1050, "gdd_max": 1300, "visual_stage": "Flowering", "desc": "Beans completely fill pod cavity; leaves begin yellowing."},
            {"name": "Physiological Maturity (R7-R8)", "gdd_min": 1300, "gdd_max": 1400, "visual_stage": "Maturity", "desc": "95% of pods turn mature brown; ready for desiccation and harvest."},
            {"name": "Harvest Window", "gdd_min": 1400, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Crop harvested and grain threshing commenced."},
        ],
    },
    "Rice": {
        "scientific_name": "Oryza sativa L.",
        "t_base": 10.0,
        "t_upper": 35.0,
        "total_gdd_maturity": 1850.0,
        "typical_duration_days": 120,
        "is_provisional": False,
        "source_reference": "IRRI (International Rice Research Institute) Standard Evaluation System for Rice & FAO Irrigation and Drainage Paper 56",
        "stages": [
            {"name": "Nursery & Germination", "gdd_min": 0, "gdd_max": 120, "visual_stage": "Preparation", "desc": "Sprouting in nursery bed or direct seeded in wet puddled soil."},
            {"name": "Seedling & Transplanting", "gdd_min": 120, "gdd_max": 320, "visual_stage": "Seedling", "desc": "Young saplings transplanted into puddled field basins."},
            {"name": "Tillering Stage", "gdd_min": 320, "gdd_max": 750, "visual_stage": "Vegetative", "desc": "Rapid production of vegetative tillers and secondary root formation."},
            {"name": "Panicle Initiation & Booting", "gdd_min": 750, "gdd_max": 1150, "visual_stage": "Vegetative", "desc": "Panicle primordium differentiates inside the flag leaf sheath."},
            {"name": "Heading & Flowering (Anthesis)", "gdd_min": 1150, "gdd_max": 1450, "visual_stage": "Flowering", "desc": "Panicles emerge from flag leaves and spikelets flower."},
            {"name": "Grain Filling (Milk & Dough)", "gdd_min": 1450, "gdd_max": 1750, "visual_stage": "Flowering", "desc": "Starch accumulates inside the hulls; panicles arch downward."},
            {"name": "Physiological Maturity", "gdd_min": 1750, "gdd_max": 1850, "visual_stage": "Maturity", "desc": "Grains harden and turn golden yellow; field water drained."},
            {"name": "Harvest Ready", "gdd_min": 1850, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Panicles reaped and field stubble remains."},
        ],
    },
    "Wheat": {
        "scientific_name": "Triticum aestivum L.",
        "t_base": 4.5,
        "t_upper": 28.0,
        "total_gdd_maturity": 1700.0,
        "typical_duration_days": 115,
        "is_provisional": False,
        "source_reference": "Zadoks, Chang & Konzak (1974) Decimal Code for the Growth Stages of Cereals / FAO Irrigation and Drainage Paper 56",
        "stages": [
            {"name": "Germination & Emergence", "gdd_min": 0, "gdd_max": 140, "visual_stage": "Seedling", "desc": "Coleoptile pierces soil surface in cool winter temperatures."},
            {"name": "Crown Root & Tillering", "gdd_min": 140, "gdd_max": 480, "visual_stage": "Vegetative", "desc": "Crown roots anchor plant; multiple tillers sprout per plant."},
            {"name": "Stem Elongation (Jointing)", "gdd_min": 480, "gdd_max": 820, "visual_stage": "Vegetative", "desc": "True internodes elongate; plant height increases rapidly."},
            {"name": "Booting & Heading", "gdd_min": 820, "gdd_max": 1150, "visual_stage": "Vegetative", "desc": "Ear emerges from the swollen flag leaf sheath."},
            {"name": "Flowering (Anthesis)", "gdd_min": 1150, "gdd_max": 1350, "visual_stage": "Flowering", "desc": "Anthers emerge from spikelets; pollination occurs."},
            {"name": "Grain Filling (Milky to Hard Dough)", "gdd_min": 1350, "gdd_max": 1600, "visual_stage": "Flowering", "desc": "Kernel fills with carbohydrate reserves; wheat heads turn golden."},
            {"name": "Ripening & Maturity", "gdd_min": 1600, "gdd_max": 1700, "visual_stage": "Maturity", "desc": "Grain hardens to under 14% moisture."},
            {"name": "Harvest", "gdd_min": 1700, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Combine harvesting completed."},
        ],
    },
    "Sugarcane": {
        "scientific_name": "Saccharum officinarum L.",
        "t_base": 12.0,
        "t_upper": 35.0,
        "total_gdd_maturity": 3200.0,
        "typical_duration_days": 330,
        "is_provisional": False,
        "source_reference": "FAO Irrigation and Drainage Paper 56 / Inman-Bamber (1994) Sugarcane Phenology and Thermal Time",
        "stages": [
            {"name": "Germination & Sprouting", "gdd_min": 0, "gdd_max": 280, "visual_stage": "Seedling", "desc": "Sett buds sprout and shoot roots emerge along furrows."},
            {"name": "Tillering & Formative Phase", "gdd_min": 280, "gdd_max": 900, "visual_stage": "Vegetative", "desc": "Tillers multiply, establishing a dense cane stand."},
            {"name": "Grand Growth Phase", "gdd_min": 900, "gdd_max": 2500, "visual_stage": "Vegetative", "desc": "Active internode elongation, leaf canopy closure, and cane thickness increase."},
            {"name": "Ripening & Sucrose Accumulation", "gdd_min": 2500, "gdd_max": 3200, "visual_stage": "Maturity", "desc": "Growth slows; sucrose synthesized in leaves accumulates in stalks."},
            {"name": "Harvest & Crushing Window", "gdd_min": 3200, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Cane cut at ground level for sugar mill processing."},
        ],
    },
    "Cotton": {
        "scientific_name": "Gossypium hirsutum L.",
        "t_base": 15.0,
        "t_upper": 32.0,
        "total_gdd_maturity": 2100.0,
        "typical_duration_days": 155,
        "is_provisional": False,
        "source_reference": "Constable & Bange (2015) Cotton Growth and Development / University of California IPM Cotton GDD Model",
        "stages": [
            {"name": "Emergence & Cotyledon", "gdd_min": 0, "gdd_max": 110, "visual_stage": "Seedling", "desc": "Heart-shaped cotyledons emerge; taproot establishes deep soil anchor."},
            {"name": "Vegetative Branching", "gdd_min": 110, "gdd_max": 500, "visual_stage": "Vegetative", "desc": "Monopodial vegetative and sympodial fruiting branches differentiate."},
            {"name": "Squaring (Flower Bud Formation)", "gdd_min": 500, "gdd_max": 900, "visual_stage": "Vegetative", "desc": "Pyramidal floral buds (squares) develop on fruiting branches."},
            {"name": "Flowering & Pollination", "gdd_min": 900, "gdd_max": 1350, "visual_stage": "Flowering", "desc": "Creamy-white flowers bloom, turn pink/red after pollination."},
            {"name": "Boll Development & Filling", "gdd_min": 1350, "gdd_max": 1850, "visual_stage": "Flowering", "desc": "Green cotton bolls swell; lint fibers elongate rapidly inside."},
            {"name": "Boll Maturation & Bursting", "gdd_min": 1850, "gdd_max": 2100, "visual_stage": "Maturity", "desc": "Mature bolls crack open, exposing fluffy white seed cotton."},
            {"name": "Picking / Harvest", "gdd_min": 2100, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "First and second manual or mechanical cotton pickings."},
        ],
    },
    "Groundnut": {
        "scientific_name": "Arachis hypogaea L.",
        "t_base": 10.0,
        "t_upper": 32.0,
        "total_gdd_maturity": 1650.0,
        "typical_duration_days": 110,
        "is_provisional": False,
        "source_reference": "ICRISAT Groundnut Phenology Model & FAO Irrigation and Drainage Paper 56",
        "stages": [
            {"name": "Germination & Emergence", "gdd_min": 0, "gdd_max": 90, "visual_stage": "Seedling", "desc": "Cotyledons expand; central upright stem emerges."},
            {"name": "Vegetative Canopy Spread", "gdd_min": 90, "gdd_max": 380, "visual_stage": "Vegetative", "desc": "Lateral branches spread into a dense green ground canopy."},
            {"name": "Flowering (Anthesis)", "gdd_min": 380, "gdd_max": 620, "visual_stage": "Flowering", "desc": "Bright yellow flowers bloom close to the crown."},
            {"name": "Pegging (Geocarpic Insertion)", "gdd_min": 620, "gdd_max": 920, "visual_stage": "Flowering", "desc": "Fertilized ovaries form needle-like pegs that curve downward and penetrate soil."},
            {"name": "Pod Formation & Kernel Filling", "gdd_min": 920, "gdd_max": 1450, "visual_stage": "Flowering", "desc": "Subterranean pegs swell into reticulated pods; kernels fill."},
            {"name": "Physiological Maturity", "gdd_min": 1450, "gdd_max": 1650, "visual_stage": "Maturity", "desc": "Internal pod wall turns dark brown/black; ready for uprooting."},
            {"name": "Harvest & Pod Curing", "gdd_min": 1650, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Plants uprooted, inverted for sun-drying and pod threshing."},
        ],
    },
    "Vegetables": {
        "scientific_name": "Horticultural Crops",
        "t_base": 10.0,
        "t_upper": 30.0,
        "total_gdd_maturity": 1350.0,
        "typical_duration_days": 80,
        "is_provisional": True,
        "source_reference": "PROVISIONAL: Generic horticultural baseline (FAO-56 & ICAR Vegetable Production Guidelines; requires specific crop calibration)",
        "stages": [
            {"name": "Transplanting / Seedling", "gdd_min": 0, "gdd_max": 130, "visual_stage": "Seedling", "desc": "Seedling establishment on raised beds.", "vulnerability": "Transplant shock; root-zone moisture critical."},
            {"name": "Vegetative Canopy Development", "gdd_min": 130, "gdd_max": 450, "visual_stage": "Vegetative", "desc": "Bushy vegetative branch expansion and leaf surface growth.", "vulnerability": "Nitrogen demand peak; weed competition."},
            {"name": "Flowering & Fruit Set", "gdd_min": 450, "gdd_max": 750, "visual_stage": "Flowering", "desc": "Floral clusters open and fruit set initiates.", "vulnerability": "Flower drop under heat stress > 35°C."},
            {"name": "Fruit Enlargement", "gdd_min": 750, "gdd_max": 1150, "visual_stage": "Flowering", "desc": "Rapid expansion of green produce.", "vulnerability": "Calcium deficiency (blossom end rot) if moisture fluctuates."},
            {"name": "Harvest Maturity", "gdd_min": 1150, "gdd_max": 1350, "visual_stage": "Maturity", "desc": "Optimal size and color for market picking.", "vulnerability": "Sunscald and over-ripening."},
            {"name": "Final Harvest", "gdd_min": 1350, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Multiple pickings completed; crop cycle ended.", "vulnerability": "Post-harvest senescence."},
        ],
    },
    "Tomato": {
        "scientific_name": "Solanum lycopersicum L.",
        "t_base": 10.0,
        "t_upper": 30.0,
        "total_gdd_maturity": 1350.0,
        "typical_duration_days": 95,
        "is_provisional": False,
        "source_reference": "ICAR-IIHR (Indian Institute of Horticultural Research) & FAO 56",
        "stages": [
            {"name": "Nursery & Transplanting", "gdd_min": 0, "gdd_max": 110, "visual_stage": "Preparation", "desc": "Acclimatization of raised bed seedlings in open field beds.", "vulnerability": "Damping-off and transplant shock."},
            {"name": "Early Vegetative Growth", "gdd_min": 110, "gdd_max": 340, "visual_stage": "Seedling", "desc": "Primary branching and deep taproot system establishment.", "vulnerability": "Foliar blight under high humidity."},
            {"name": "Canopy Expansion & First Clusters", "gdd_min": 340, "gdd_max": 620, "visual_stage": "Vegetative", "desc": "Rapid shoot elongation and emergence of first floral trusses.", "vulnerability": "Boron and nitrogen imbalance."},
            {"name": "Anthesis & Flowering", "gdd_min": 620, "gdd_max": 880, "visual_stage": "Flowering", "desc": "Yellow floral clusters blossom; active bee/vibratory pollination.", "vulnerability": "Pollen sterility if night temperature exceeds 22°C."},
            {"name": "Fruit Set & Berry Enlargement", "gdd_min": 880, "gdd_max": 1180, "visual_stage": "Flowering", "desc": "Fruit sizing from green marble to mature green stage.", "vulnerability": "Blossom end rot and fruit cracking under irregular watering."},
            {"name": "Breaker & Red Ripening", "gdd_min": 1180, "gdd_max": 1350, "visual_stage": "Maturity", "desc": "Lycopene synthesis; transition from breaker to deep red firmness.", "vulnerability": "Fruit fly and anthracnose risk."},
            {"name": "Multiple Pickings Harvest", "gdd_min": 1350, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Scheduled manual pickings every 3-4 days for wholesale dispatch.", "vulnerability": "Post-harvest shelf-life reduction if handled wet."},
        ],
    },
    "Chilli": {
        "scientific_name": "Capsicum annuum L.",
        "t_base": 12.0,
        "t_upper": 32.0,
        "total_gdd_maturity": 1450.0,
        "typical_duration_days": 115,
        "is_provisional": False,
        "source_reference": "ICAR-IIVR (Indian Institute of Vegetable Research) & SAU Package of Practices",
        "stages": [
            {"name": "Nursery & Field Transplanting", "gdd_min": 0, "gdd_max": 120, "visual_stage": "Preparation", "desc": "Transplanting healthy saplings onto ridges/raised beds.", "vulnerability": "Root rot in waterlogged furrows."},
            {"name": "Establishment & Branching", "gdd_min": 120, "gdd_max": 380, "visual_stage": "Seedling", "desc": "Multiple dichotomous branching and crown leaf expansion.", "vulnerability": "Thrips and leaf curl virus vector activity."},
            {"name": "Vegetative Development", "gdd_min": 380, "gdd_max": 700, "visual_stage": "Vegetative", "desc": "Dense dark-green canopy development with active root node support.", "vulnerability": "Moisture deficit causing stunted branching."},
            {"name": "Anthesis & Flowering", "gdd_min": 700, "gdd_max": 950, "visual_stage": "Flowering", "desc": "White star flowers bloom at dichotomous forks.", "vulnerability": "Severe flower drop if atmospheric temperature > 34°C."},
            {"name": "Green Pod Elongation", "gdd_min": 950, "gdd_max": 1250, "visual_stage": "Flowering", "desc": "Fruit elongation and capsaicin accumulation inside pods.", "vulnerability": "Fruit borer feeding on tender pods."},
            {"name": "Red Ripening & Desiccation", "gdd_min": 1250, "gdd_max": 1450, "visual_stage": "Maturity", "desc": "Chlorophyll degrades, capsanthin develops deep red hue.", "vulnerability": "Anthracnose die-back lesions under sudden rain."},
            {"name": "Multiple Pickings Harvest", "gdd_min": 1450, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Sequential manual picking of green or red mature pods.", "vulnerability": "Sun drying mold risk in open threshing yards."},
        ],
    },
    "Mustard": {
        "scientific_name": "Brassica juncea (L.) Czern.",
        "t_base": 5.0,
        "t_upper": 28.0,
        "total_gdd_maturity": 1350.0,
        "typical_duration_days": 105,
        "is_provisional": False,
        "source_reference": "ICAR-DRMR (Directorate of Rapeseed-Mustard Research), Bharatpur",
        "stages": [
            {"name": "Germination & Emergence", "gdd_min": 0, "gdd_max": 90, "visual_stage": "Seedling", "desc": "Epigeal germination; broad cotyledonary leaves expand.", "vulnerability": "Crusting of surface soil preventing seedling breakthrough."},
            {"name": "Rosette & Leaf Expansion", "gdd_min": 90, "gdd_max": 380, "visual_stage": "Vegetative", "desc": "Compact rosette of basal leaves synthesizing winter reserves.", "vulnerability": "Mustard sawfly and flea beetle leaf damage."},
            {"name": "Stem Elongation (Bolting)", "gdd_min": 380, "gdd_max": 680, "visual_stage": "Vegetative", "desc": "Central flowering stalk rapidly bolts upward.", "vulnerability": "Aphid colony establishment during cloudy weather."},
            {"name": "Yellow Inflorescence & Flowering", "gdd_min": 680, "gdd_max": 950, "visual_stage": "Flowering", "desc": "Brilliant yellow 4-petal racemes bloom in succession.", "vulnerability": "Frost damage and aphid infestation during anthesis."},
            {"name": "Siliqua (Pod) Formation & Grain Fill", "gdd_min": 950, "gdd_max": 1220, "visual_stage": "Flowering", "desc": "Elongated beaked siliquae develop containing oil-rich seeds.", "vulnerability": "Terminal heat stress shrinking seed size."},
            {"name": "Physiological Maturity & Pod Curing", "gdd_min": 1220, "gdd_max": 1350, "visual_stage": "Maturity", "desc": "Siliquae turn straw-yellow; seed coat darkens to reddish brown.", "vulnerability": "Pod shattering if harvest is delayed in dry wind."},
            {"name": "Harvest & Threshing", "gdd_min": 1350, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Early morning sickle harvesting and sun curing on threshing floor.", "vulnerability": "Bird predation and seed scattering losses."},
        ],
    },
    "Chickpea": {
        "scientific_name": "Cicer arietinum L.",
        "t_base": 5.0,
        "t_upper": 30.0,
        "total_gdd_maturity": 1250.0,
        "typical_duration_days": 100,
        "is_provisional": False,
        "source_reference": "ICAR-IIPR (Indian Institute of Pulses Research), Kanpur & ICRISAT",
        "stages": [
            {"name": "Germination & Emergence", "gdd_min": 0, "gdd_max": 100, "visual_stage": "Seedling", "desc": "Hypogeal germination; delicate pinnate leaflets emerge.", "vulnerability": "Collar rot in saturated soil beds."},
            {"name": "Vegetative Branching & Nodulation", "gdd_min": 100, "gdd_max": 420, "visual_stage": "Vegetative", "desc": "Primary and secondary branches proliferate; Rhizobium nodules form.", "vulnerability": "Weed smothering during slow early growth."},
            {"name": "Flowering & Anthesis", "gdd_min": 420, "gdd_max": 720, "visual_stage": "Flowering", "desc": "Papilionaceous pink or white flowers bloom in leaf axils.", "vulnerability": "Pod borer (Helicoverpa armigera) moth oviposition."},
            {"name": "Pod Formation & Seed Development", "gdd_min": 720, "gdd_max": 1050, "visual_stage": "Flowering", "desc": "Swollen pods develop containing 1-2 developing grams.", "vulnerability": "Ascochyta blight and pod borer larvae boring into pods."},
            {"name": "Pod Desiccation & Maturity", "gdd_min": 1050, "gdd_max": 1250, "visual_stage": "Maturity", "desc": "Leaves shed naturally; pods dry and seeds rattle inside.", "vulnerability": "Premature drying under sudden high spring winds."},
            {"name": "Harvest Window", "gdd_min": 1250, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Whole plant uprooting or mechanical combine harvesting.", "vulnerability": "Rain during field drying causing seed discoloration."},
        ],
    },
}

CROP_ALIASES: Dict[str, str] = {
    "corn": "Maize",
    "makka": "Maize",
    "maize": "Maize",
    "soy": "Soybean",
    "soyabean": "Soybean",
    "soybean": "Soybean",
    "paddy": "Rice",
    "dhan": "Rice",
    "rice": "Rice",
    "gehun": "Wheat",
    "wheat": "Wheat",
    "sugar cane": "Sugarcane",
    "cane": "Sugarcane",
    "ganna": "Sugarcane",
    "sugarcane": "Sugarcane",
    "kapas": "Cotton",
    "cotton": "Cotton",
    "peanut": "Groundnut",
    "mungfali": "Groundnut",
    "groundnut": "Groundnut",
    "tamatar": "Tomato",
    "tomato": "Tomato",
    "mirchi": "Chilli",
    "chilli": "Chilli",
    "chili": "Chilli",
    "capsicum": "Chilli",
    "pepper": "Chilli",
    "sarson": "Mustard",
    "rapeseed": "Mustard",
    "mustard": "Mustard",
    "chana": "Chickpea",
    "gram": "Chickpea",
    "chickpea": "Chickpea",
    "vegetable": "Vegetables",
    "vegetables": "Vegetables",
    "veggies": "Vegetables",
}


def get_crop_model(crop_name: Optional[str]) -> Tuple[str, Dict[str, Any], bool]:
    """
    Resolves a crop name to its scientifically calibrated agronomic phenology model.
    Returns (canonical_name, model_dict, is_provisional).
    If no calibrated model exists, creates a scientifically grounded provisional model.
    """
    if not crop_name or not crop_name.strip():
        name = "Maize"
        return name, CROP_AGRONOMIC_MODELS[name], False

    clean_name = crop_name.strip()

    # 1. Exact match
    if clean_name in CROP_AGRONOMIC_MODELS:
        m = CROP_AGRONOMIC_MODELS[clean_name]
        return clean_name, m, m.get("is_provisional", False)

    # 2. Alias lookup
    clean_lower = clean_name.lower()
    if clean_lower in CROP_ALIASES:
        canonical = CROP_ALIASES[clean_lower]
        m = CROP_AGRONOMIC_MODELS[canonical]
        return canonical, m, m.get("is_provisional", False)

    # 3. Substring match
    for canonical_name, m in CROP_AGRONOMIC_MODELS.items():
        if canonical_name.lower() in clean_lower or clean_lower in canonical_name.lower():
            return canonical_name, m, m.get("is_provisional", False)

    # 4. Provisional horticultural baseline fallback for uncatalogued crops
    provisional_model = {
        "scientific_name": f"{clean_name} spp. (Provisional)",
        "t_base": 10.0,
        "t_upper": 32.0,
        "total_gdd_maturity": 1450.0,
        "typical_duration_days": 105,
        "is_provisional": True,
        "source_reference": "Provisional Agronomic Baseline (FAO Thermal Degree-Day General Guidelines)",
        "stages": [
            {"name": "Sowing & Germination", "gdd_min": 0, "gdd_max": 90, "visual_stage": "Preparation", "desc": "Seed imbibition, radicle emergence beneath soil surface.", "vulnerability": "Seed decay if field is waterlogged."},
            {"name": "Seedling Emergence", "gdd_min": 90, "gdd_max": 250, "visual_stage": "Seedling", "desc": "Emergence of first true vegetative leaves.", "vulnerability": "Damping-off and cutworm damage."},
            {"name": "Vegetative Growth & Canopy Spread", "gdd_min": 250, "gdd_max": 650, "visual_stage": "Vegetative", "desc": "Canopy development and active root proliferation.", "vulnerability": "Nitrogen demand and early weed suppression."},
            {"name": "Flowering & Reproductive Initiation", "gdd_min": 650, "gdd_max": 1000, "visual_stage": "Flowering", "desc": "Bloom opening and pollination.", "vulnerability": "Heat stress and moisture deficit causing flower drop."},
            {"name": "Yield Formation & Fruit / Grain Development", "gdd_min": 1000, "gdd_max": 1300, "visual_stage": "Flowering", "desc": "Cell enlargement and biomass accumulation in harvestable organs.", "vulnerability": "Irregular watering causing yield deformity."},
            {"name": "Physiological Maturity", "gdd_min": 1300, "gdd_max": 1450, "visual_stage": "Maturity", "desc": "Accumulation of dry matter finishes; foliage begins natural senescence.", "vulnerability": "Pre-harvest lodging or rot in wet weather."},
            {"name": "Harvest Window", "gdd_min": 1450, "gdd_max": 99999, "visual_stage": "Harvested", "desc": "Optimal harvest window for marketing or storage.", "vulnerability": "Post-maturity weathering losses."},
        ],
    }
    return clean_name, provisional_model, True


class GrowthPredictionService:
    @staticmethod
    def calculate_daily_gdd(
        t_max: Optional[float],
        t_min: Optional[float],
        t_base: float,
        t_upper: float,
    ) -> Optional[float]:
        """
        Calculates single-day thermal Growing Degree Days (GDD, °C·day) according to
        the Standard Agronomic Mean Temperature Method with Upper Cutoff (McMaster & Wilhelm 1997 Method 1).

        Scientific Method Specification:
        1. Input Validation: If t_max or t_min is None or non-numeric, return None (missing data).
        2. Physical Sanity Bounds: Ensure temperatures are within credible Earth biological limits [-50°C, 65°C].
        3. Inverted Ordering Correction: If t_max < t_min, swap them: t_max, t_min = t_min, t_max.
        4. Sub-Base Zero Condition: If t_max <= t_base, the maximum ambient temperature did not reach
           the vegetative activation threshold, so no thermal growth occurs: GDD = 0.0.
        5. Upper Temperature Cutoff: Crop metabolic acceleration plateaus at t_upper.
           t_max_adj = min(t_max, t_upper)
           t_min_adj = min(t_min, t_upper)
        6. Arithmetic Mean:
           t_mean = (t_max_adj + t_min_adj) / 2.0
           Crucial Scientific Rule: t_min is NOT artificially clamped to t_base prior to averaging,
           which avoids sub-base temperature inflation during cold mornings.
        7. Thermal Accumulation:
           daily_gdd = max(0.0, t_mean - t_base)
           
        Pure Thermal Principle:
           Growing Degree Days is strictly an integral of air temperature (°C·day). Water stress and soil
           texture are NOT multiplied into thermal accumulation, which would alter physical ambient heat units.
        """
        if t_max is None or t_min is None:
            return None
        try:
            t_max_f = float(t_max)
            t_min_f = float(t_min)
        except (ValueError, TypeError):
            return None

        # Sanity bounds check
        if not (-50.0 <= t_max_f <= 65.0) or not (-50.0 <= t_min_f <= 65.0):
            return None

        # Inverted order correction
        if t_max_f < t_min_f:
            t_max_f, t_min_f = t_min_f, t_max_f

        # Zero growth if highest temp of the day did not reach base
        if t_max_f <= t_base:
            return 0.0

        # Upper temperature cutoff (metabolic plateau)
        t_max_adj = min(t_max_f, t_upper)
        t_min_adj = min(t_min_f, t_upper)

        # Standard daily mean without artificial lower clamping
        t_mean = (t_max_adj + t_min_adj) / 2.0

        return max(0.0, round(t_mean - t_base, 2))

    @staticmethod
    def calculate_plot_growth(
        plot_id: str,
        plot_name: str,
        crop_type: Optional[str],
        crop_variety: Optional[str],
        planting_date: Optional[datetime],
        latitude: Optional[float],
        longitude: Optional[float],
        irrigation_type: Optional[str] = "Drip Irrigation",
        soil_type: Optional[str] = "Medium Black Clay Loam",
        is_simulation: bool = False,
    ) -> Dict[str, Any]:
        """
        Calculates realistic crop phenological progress using pure thermal GDD:
        1. Historical GDD: Accumulated day-by-day from actual Open-Meteo Historical Archive API data.
        2. Current Day: Derived from today's forecasted daily Tmax and Tmin.
        3. Short-Term Forecast: Derived from Open-Meteo 7-day daily forecast temperatures.
        4. Long-Term Projection: Projected forward to maturity using crop-specific seasonal GDD rates.
        Thermal accumulation is decoupled from water and soil stress factors.
        """
        today = date.today()
        live_weather = WeatherService.get_farm_weather(latitude, longitude)

        # 0. Check crop type
        if not crop_type or crop_type.strip() == "":
            return {
                "plot_id": plot_id,
                "plot_name": plot_name,
                "crop_type": "Unspecified Crop",
                "crop_variety": crop_variety or "Unspecified Cultivar",
                "scientific_name": "N/A",
                "planting_date": "Not recorded",
                "has_real_planting_date": False,
                "is_available": False,
                "is_illustrative_3d": True,
                "unavailability_reason": "Crop type not configured for this plot",
                "days_after_planting": 0,
                "thermal_parameters": {
                    "base_temperature_c": 10.0,
                    "upper_temperature_c": 30.0,
                    "accumulated_gdd": 0.0,
                    "historical_gdd": 0.0,
                    "historical_days_analyzed": 0,
                    "required_maturity_gdd": 0.0,
                    "daily_gdd_rate": 0.0,
                    "forecast_7d_gdd": 0.0,
                    "is_available": False,
                },
                "growth_progress_pct": 0.0,
                "current_growth_stage": "Crop Type Required",
                "visual_3d_stage": "Vegetative",
                "stage_description": "Crop type is not specified for this plot. Configure crop type in Plot Settings to calculate thermal GDD accumulation and phenological stages.",
                "predicted_milestone_dates": {},
                "harvest_window": {
                    "start_date": "Unavailable",
                    "end_date": "Unavailable",
                    "days_until_harvest": 0,
                    "total_crop_duration_days": 0,
                    "harvest_readiness": "PENDING_CROP_SELECTION",
                },
                "timeline_milestones": [],
                "weather_summary": {
                    "temperature": live_weather.get("current", {}).get("temperature", 25.0),
                    "condition": live_weather.get("current", {}).get("condition", "Fair"),
                    "humidity": live_weather.get("current", {}).get("humidity_pct", 50),
                    "precipitation_mm": live_weather.get("current", {}).get("precipitation_mm", 0.0),
                    "wind_speed_kmh": live_weather.get("current", {}).get("wind_speed_kmh", 0.0),
                    "data_source": live_weather.get("data_source", "Weather Telemetry"),
                    "is_fallback": live_weather.get("is_fallback", False),
                },
                "data_sources": {
                    "historical_weather_source": "None (Pending Crop Configuration)",
                    "historical_days_count": 0,
                    "is_historical_fallback": False,
                    "forecast_weather_source": live_weather.get("data_source", "Open-Meteo"),
                    "phenology_model_reference": "None",
                    "confidence_tier": "UNAVAILABLE_NO_CROP",
                },
                "agronomic_insights": [
                    {
                        "category": "Setup Required",
                        "severity": "WARNING",
                        "title": "Crop Type Required",
                        "detail": "Select a crop type in Plot Settings to calculate growth stages, thermal GDD, and water requirements.",
                    }
                ],
                "transparency": {
                    "gdd_formula": "McMaster & Wilhelm (1997) Method 1",
                    "temperature_limits": "Tbase = 10.0°C, Tupper = 30.0°C",
                    "maturity_threshold": "N/A",
                    "growth_calculation_mode": "Unavailable (Awaiting Crop Selection)",
                },
            }

        crop_name = crop_type if crop_type in CROP_AGRONOMIC_MODELS else "Maize"
        model = CROP_AGRONOMIC_MODELS[crop_name]

        t_base = model["t_base"]
        t_upper = model["t_upper"]
        total_gdd_maturity = model["total_gdd_maturity"]

        # Handle planting date - DO NOT fabricate synthetic GDD in production
        if not planting_date and not is_simulation:
            return {
                "plot_id": plot_id,
                "plot_name": plot_name,
                "crop_type": crop_type,
                "crop_variety": crop_variety or "Unspecified Cultivar",
                "scientific_name": model["scientific_name"],
                "planting_date": "Not recorded",
                "has_real_planting_date": False,
                "is_available": False,
                "is_illustrative_3d": True,
                "unavailability_reason": "Sowing date not recorded for this plot",
                "days_after_planting": 0,
                "thermal_parameters": {
                    "base_temperature_c": t_base,
                    "upper_temperature_c": t_upper,
                    "accumulated_gdd": 0.0,
                    "historical_gdd": 0.0,
                    "historical_days_analyzed": 0,
                    "required_maturity_gdd": total_gdd_maturity,
                    "daily_gdd_rate": 0.0,
                    "forecast_7d_gdd": 0.0,
                    "is_available": False,
                },
                "growth_progress_pct": 0.0,
                "current_growth_stage": "Growth Estimate Unavailable",
                "visual_3d_stage": "Vegetative",
                "stage_description": "Sowing date not recorded. Record planting date in Agricultural Configuration to calculate thermal GDD accumulation and unlock real-time phenological tracking.",
                "predicted_milestone_dates": {},
                "harvest_window": {
                    "start_date": "Unavailable",
                    "end_date": "Unavailable",
                    "days_until_harvest": 0,
                    "total_crop_duration_days": 0,
                    "harvest_readiness": "PENDING_SOWING",
                },
                "timeline_milestones": [],
                "weather_summary": {
                    "temperature": live_weather.get("current", {}).get("temperature", 28.5),
                    "condition": live_weather.get("current", {}).get("condition", "Clear Sky"),
                    "humidity": live_weather.get("current", {}).get("humidity_pct", 60),
                    "precipitation_mm": live_weather.get("current", {}).get("precipitation_mm", 0.0),
                    "wind_speed_kmh": live_weather.get("current", {}).get("wind_speed_kmh", 10.0),
                    "data_source": live_weather.get("data_source", "Open-Meteo High-Resolution Forecast API"),
                    "is_fallback": live_weather.get("is_fallback", False),
                },
                "data_sources": {
                    "historical_weather_source": "None (Pending Sowing Date)",
                    "historical_days_count": 0,
                    "is_historical_fallback": False,
                    "forecast_weather_source": live_weather.get("data_source", "Open-Meteo Forecast API"),
                    "phenology_model_reference": f"ICAR & SAU GDD Phenology ({crop_name})",
                    "confidence_tier": "UNAVAILABLE_NO_SOWING_DATE",
                },
                "agronomic_insights": [
                    {
                        "category": "Setup Required",
                        "severity": "WARNING",
                        "title": "Sowing Date Required",
                        "detail": "Record the actual sowing date in Plot Settings to calculate thermal GDD accumulation and phenological tracking.",
                    }
                ],
                "transparency": {
                    "gdd_formula": "McMaster & Wilhelm (1997) Method 1",
                    "temperature_limits": f"Tbase = {t_base}°C, Tupper = {t_upper}°C",
                    "maturity_threshold": f"{total_gdd_maturity}°C-days",
                    "growth_calculation_mode": "Unavailable (Awaiting User Planting Date)",
                },
            }

        if not planting_date and is_simulation:
            # Explicit simulation mode only
            sim_planting_date = today - timedelta(days=35)
            p_date = sim_planting_date
            planting_date_str = sim_planting_date.isoformat()
            days_after_planting = 35
            has_real_planting_date = False
        else:
            p_date = planting_date.date() if isinstance(planting_date, datetime) else date.fromisoformat(str(planting_date).split("T")[0])
            days_after_planting = max(0, (today - p_date).days)
            planting_date_str = p_date.isoformat()
            has_real_planting_date = True

        # 1. Fetch live and forecast weather
        live_weather = WeatherService.get_farm_weather(latitude, longitude)
        forecast_days = live_weather.get("forecast_days", [])

        # 2. Retrieve actual historical daily temperatures from planting date to yesterday
        accumulated_historical_gdd = 0.0
        historical_days_count = 0
        historical_weather_source = "Open-Meteo Historical Archive API"
        is_historical_fallback = False

        if days_after_planting > 0:
            yesterday = today - timedelta(days=1)
            hist_weather = WeatherService.get_historical_weather(
                latitude=latitude,
                longitude=longitude,
                start_date=planting_date_str,
                end_date=yesterday.isoformat(),
            )
            records = hist_weather.get("records", [])
            historical_days_count = len(records)
            historical_weather_source = hist_weather.get("data_source", "Open-Meteo Archive")
            is_historical_fallback = hist_weather.get("is_fallback", False)

            for rec in records:
                daily_gdd = GrowthPredictionService.calculate_daily_gdd(
                    t_max=rec.get("temperature_max"),
                    t_min=rec.get("temperature_min"),
                    t_base=t_base,
                    t_upper=t_upper,
                )
                if daily_gdd is None:
                    daily_gdd = 15.0  # fallback interpolation for missing historical day
                accumulated_historical_gdd += daily_gdd

        # 3. Add today's estimated GDD using daily forecast Tmax/Tmin
        today_gdd = 0.0
        today_forecast = None
        if forecast_days:
            today_str = today.isoformat()
            for fd in forecast_days:
                if fd.get("date") == today_str:
                    today_forecast = fd
                    break
            if not today_forecast and forecast_days:
                today_forecast = forecast_days[0]

        if today_forecast and "temperature_max" in today_forecast and "temperature_min" in today_forecast:
            calc_today = GrowthPredictionService.calculate_daily_gdd(
                t_max=today_forecast.get("temperature_max"),
                t_min=today_forecast.get("temperature_min"),
                t_base=t_base,
                t_upper=t_upper,
            )
            today_gdd = calc_today if calc_today is not None else 0.0
        else:
            curr_temp = live_weather.get("current", {}).get("temperature", 28.5)
            calc_today = GrowthPredictionService.calculate_daily_gdd(
                t_max=float(curr_temp) + 4.0,
                t_min=float(curr_temp) - 4.0,
                t_base=t_base,
                t_upper=t_upper,
            )
            today_gdd = calc_today if calc_today is not None else 0.0

        total_accumulated_gdd = round(accumulated_historical_gdd + today_gdd, 1)
        progress_pct = min(100.0, round((total_accumulated_gdd / total_gdd_maturity) * 100.0, 1))

        # 4. Find current developmental stage matching pure accumulated GDD
        current_stage = model["stages"][0]
        for stg in model["stages"]:
            if stg["gdd_min"] <= total_accumulated_gdd < stg["gdd_max"]:
                current_stage = stg
                break
        if total_accumulated_gdd >= total_gdd_maturity:
            current_stage = model["stages"][-1]

        # 5. Short-term forecast GDD (next 7 days) - pure thermal degrees
        forecast_daily_gdds = []
        if forecast_days:
            for d in forecast_days[:7]:
                daily_gdd = GrowthPredictionService.calculate_daily_gdd(
                    t_max=d.get("temperature_max"),
                    t_min=d.get("temperature_min"),
                    t_base=t_base,
                    t_upper=t_upper,
                )
                forecast_daily_gdds.append(daily_gdd if daily_gdd is not None else 15.0)
            avg_forecast_daily_gdd = sum(forecast_daily_gdds) / max(1, len(forecast_daily_gdds))
        else:
            avg_forecast_daily_gdd = 15.0

        short_term_forecast_gdd = round(sum(forecast_daily_gdds), 1)

        # 6. Harvest Date Projection (Distinguishing Forecast vs Climatological Projection)
        remaining_gdd = max(0.0, total_gdd_maturity - total_accumulated_gdd)

        if remaining_gdd <= 0:
            harvest_date_obj = today
            days_to_harvest = 0
        elif remaining_gdd <= short_term_forecast_gdd and forecast_daily_gdds:
            running_gdd = 0.0
            days_to_harvest = 7
            for i, fgdd in enumerate(forecast_daily_gdds):
                running_gdd += fgdd
                if running_gdd >= remaining_gdd:
                    days_to_harvest = i + 1
                    break
            harvest_date_obj = today + timedelta(days=days_to_harvest)
        else:
            remaining_after_7d = remaining_gdd - short_term_forecast_gdd
            additional_days = math.ceil(remaining_after_7d / max(1.0, avg_forecast_daily_gdd))
            days_to_harvest = len(forecast_daily_gdds) + additional_days
            harvest_date_obj = today + timedelta(days=days_to_harvest)

        harvest_start = harvest_date_obj
        harvest_end = harvest_start + timedelta(days=12)

        # 7. Calculate predicted milestone calendar dates for all stages
        predicted_dates = {}
        for stg in model["stages"]:
            if stg["gdd_max"] < 99999:
                target_gdd = stg["gdd_max"]
                if target_gdd <= total_accumulated_gdd:
                    days_past = math.floor(target_gdd / max(1.0, (total_accumulated_gdd / max(1, days_after_planting))))
                    milestone_dt = p_date + timedelta(days=days_past)
                else:
                    gdd_needed = target_gdd - total_accumulated_gdd
                    if gdd_needed <= short_term_forecast_gdd and forecast_daily_gdds:
                        running = 0.0
                        d_offset = 7
                        for idx, fg in enumerate(forecast_daily_gdds):
                            running += fg
                            if running >= gdd_needed:
                                d_offset = idx + 1
                                break
                        milestone_dt = today + timedelta(days=d_offset)
                    else:
                        extra_gdd = gdd_needed - short_term_forecast_gdd
                        extra_days = math.ceil(extra_gdd / max(1.0, avg_forecast_daily_gdd))
                        milestone_dt = today + timedelta(days=len(forecast_daily_gdds) + extra_days)
                predicted_dates[stg["name"]] = milestone_dt.isoformat()

        # 8. Build chronological timeline milestones for interactive slider
        timeline_milestones = []
        for i, stg in enumerate(model["stages"]):
            if stg["gdd_min"] < total_gdd_maturity + 100:
                mid_gdd = (stg["gdd_min"] + min(stg["gdd_max"], total_gdd_maturity)) / 2.0
                day_offset = math.ceil(mid_gdd / max(1.0, avg_forecast_daily_gdd))
                milestone_date = (p_date + timedelta(days=day_offset)).isoformat()
                is_completed = total_accumulated_gdd >= stg["gdd_max"]
                is_curr = stg["name"] == current_stage["name"]

                timeline_milestones.append({
                    "stage_index": i,
                    "stage_name": stg["name"],
                    "visual_stage": stg["visual_stage"],
                    "day_number": day_offset,
                    "calendar_date": milestone_date,
                    "gdd_required": mid_gdd,
                    "is_completed": is_completed,
                    "is_current": is_curr,
                    "timing_tier": "HISTORICAL" if is_completed else ("CURRENT" if is_curr else "PROJECTED"),
                })

        # 9. Agronomic weather insights
        agronomic_insights = GrowthPredictionService._generate_agronomic_insights(
            crop_name=crop_name,
            current_stage=current_stage["name"],
            weather=live_weather,
            soil_type=soil_type,
            irrigation_type=irrigation_type
        )

        return {
            "plot_id": plot_id,
            "plot_name": plot_name,
            "crop_type": crop_type or crop_name,
            "crop_variety": crop_variety or "Unspecified Cultivar",
            "scientific_name": model["scientific_name"],
            "planting_date": planting_date_str,
            "has_real_planting_date": has_real_planting_date,
            "is_available": True,
            "is_illustrative_3d": not has_real_planting_date,
            "days_after_planting": days_after_planting,
            "thermal_parameters": {
                "base_temperature_c": t_base,
                "upper_temperature_c": t_upper,
                "accumulated_gdd": total_accumulated_gdd,
                "historical_gdd": round(accumulated_historical_gdd, 1),
                "historical_days_analyzed": historical_days_count,
                "required_maturity_gdd": total_gdd_maturity,
                "daily_gdd_rate": round(avg_forecast_daily_gdd, 2),
                "forecast_7d_gdd": short_term_forecast_gdd,
            },
            "growth_progress_pct": progress_pct,
            "current_growth_stage": current_stage["name"],
            "visual_3d_stage": current_stage["visual_stage"],
            "stage_description": current_stage["desc"],
            "predicted_milestone_dates": predicted_dates,
            "harvest_window": {
                "start_date": harvest_start.isoformat(),
                "end_date": harvest_end.isoformat(),
                "days_until_harvest": days_to_harvest,
                "total_crop_duration_days": days_after_planting + days_to_harvest,
            },
            "timeline_milestones": timeline_milestones,
            "weather_summary": {
                "temperature": live_weather.get("current", {}).get("temperature", 28.5),
                "condition": live_weather.get("current", {}).get("condition", "Clear Sky"),
                "humidity": live_weather.get("current", {}).get("humidity_pct", 60),
                "precipitation_mm": live_weather.get("current", {}).get("precipitation_mm", 0.0),
                "wind_speed_kmh": live_weather.get("current", {}).get("wind_speed_kmh", 10.0),
                "data_source": live_weather.get("data_source", "Open-Meteo High-Resolution Forecast API"),
                "is_fallback": live_weather.get("is_fallback", False),
            },
            "data_sources": {
                "historical_weather_source": historical_weather_source,
                "historical_days_count": historical_days_count,
                "is_historical_fallback": is_historical_fallback,
                "forecast_weather_source": live_weather.get("data_source", "Open-Meteo Forecast API"),
                "phenology_model_reference": f"ICAR & State Agricultural Universities GDD Phenology ({crop_name})",
                "confidence_tier": (
                    "HIGH (Observed Open-Meteo Historical Archive + 7-Day Atmospheric Model)"
                    if not is_historical_fallback and not live_weather.get("is_fallback", False)
                    else "ESTIMATED (Offline Regional Climatology Baseline)"
                ),
            },
            "agronomic_insights": agronomic_insights,
            "transparency": {
                "methodology": "Multi-Tiered Thermal Time Phenology: Historical Weather Archive + 7-Day Forecast + Climatological Projection",
                "agronomic_reference": "ICAR Indian Agricultural Research Institute & FAO Irrigation and Drainage Paper 56",
                "disclaimer": "Model-based estimate. Actual field development may vary due to soil nutrition, micro-climate, pest pressure, and irrigation uniformity.",
            },
        }

    @staticmethod
    def _generate_agronomic_insights(
        crop_name: str,
        current_stage: str,
        weather: Dict[str, Any],
        soil_type: Optional[str],
        irrigation_type: Optional[str],
    ) -> List[Dict[str, str]]:
        curr = weather.get("current", {})
        temp = curr.get("temperature", 28.0)
        humidity = curr.get("humidity_pct", 60)
        wind = curr.get("wind_speed_kmh", 10.0)
        forecast_days = weather.get("forecast_days", [])

        insights = []

        # 1. Rain & Irrigation Conservation Advisory
        rain_next_48h = sum(float(d.get("precipitation_mm", 0)) for d in forecast_days[:2])
        if rain_next_48h > 5.0:
            insights.append({
                "category": "Irrigation Advisory",
                "severity": "info",
                "title": f"Rainfall Forecasted (~{rain_next_48h:.1f} mm in 48h)",
                "description": f"Postpone scheduled {irrigation_type or 'irrigation'} to conserve ground water and prevent soil waterlogging.",
            })
        else:
            insights.append({
                "category": "Irrigation Advisory",
                "severity": "normal",
                "title": "Optimal Soil Moisture Maintenance",
                "description": f"Negligible rainfall predicted in next 48h. Maintain standard {irrigation_type or 'drip irrigation'} cycles.",
            })

        # 2. Thermal / Heat Stress Risk
        if temp > 35.0:
            insights.append({
                "category": "Thermal Alert",
                "severity": "warning",
                "title": f"High Temperature Exposure ({temp}°C)",
                "description": f"Elevated temperature can impair pollination during {current_stage}. Ensure root-zone moisture to facilitate evaporative cooling.",
            })

        # 3. Disease & Fungal Warning
        if humidity > 80 and rain_next_48h > 8.0:
            insights.append({
                "category": "Crop Protection",
                "severity": "warning",
                "title": "Fungal & Blight Early Warning",
                "description": f"High relative humidity ({humidity}%) combined with precipitation creates favorable conditions for foliar fungal diseases in {crop_name}. Scout field.",
            })

        # 4. Agrochemical Spraying Condition
        if wind < 15.0:
            insights.append({
                "category": "Field Operation",
                "severity": "favorable",
                "title": f"Favorable Spraying Window (Wind: {wind} km/h)",
                "description": "Wind drift risk is minimal. Suitable conditions for foliar nutrient sprays or bio-pesticide applications.",
            })
        else:
            insights.append({
                "category": "Field Operation",
                "severity": "caution",
                "title": f"High Wind Drift Risk ({wind} km/h)",
                "description": "Foliar spraying should be delayed until wind speeds subside below 15 km/h to prevent chemical drift.",
            })

        return insights

    @staticmethod
    def simulate_crop_growth(
        crop_type: str,
        crop_variety: Optional[str] = None,
        planting_date: Optional[Any] = None,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
        irrigation_type: Optional[str] = "Drip Irrigation",
        soil_type: Optional[str] = "Medium Black Clay Loam",
        area_acres: Optional[float] = None,
        scenario_id: Optional[str] = None,
        scenario_name: Optional[str] = None,
        farm_id: Optional[str] = None,
        plot_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Scientific Agricultural Growth Simulation Engine for Hypothetical Scenarios.
        - Calculates phenological progress using crop-specific Growing Degree Days (GDD).
        - Multi-tier data synthesis: Historical Archive (past) + Live Observation (today) +
          7-Day High-Resolution NWP (near-term) + Regional Thermal Climatology (projection).
        - Handles past, today, future, and unspecified planting dates with rigorous transparency.
        - Guaranteed read-only calculation: does NOT mutate farm or plot records.
        """
        canonical_crop, model, is_provisional = get_crop_model(crop_type)
        t_base = model["t_base"]
        t_upper = model["t_upper"]
        total_gdd_maturity = model["total_gdd_maturity"]
        stages = model["stages"]

        today = date.today()
        warnings: List[str] = []
        assumptions: List[str] = []

        # 1. Parse and categorize planting date
        has_real_planting_date = False
        if planting_date is not None:
            if isinstance(planting_date, datetime):
                p_date = planting_date.date()
                has_real_planting_date = True
            elif isinstance(planting_date, date):
                p_date = planting_date
                has_real_planting_date = True
            elif isinstance(planting_date, str) and planting_date.strip():
                try:
                    clean_str = planting_date.strip().split("T")[0]
                    p_date = date.fromisoformat(clean_str)
                    has_real_planting_date = True
                except Exception:
                    p_date = today
                    warnings.append(f"Invalid planting date format '{planting_date}'. Defaulted to today.")
            else:
                p_date = today
        else:
            p_date = today

        if not has_real_planting_date:
            warnings.append("No explicit sowing date provided. Simulating relative growth timeline assuming sowing date is today.")

        delta_days = (p_date - today).days
        is_past = delta_days < 0
        is_today = delta_days == 0
        is_future = delta_days > 0

        days_after_planting = abs(delta_days) if is_past else 0
        days_until_planting = delta_days if is_future else 0

        if is_future:
            warnings.append(
                f"Planting is scheduled in the future on {p_date.isoformat()} ({days_until_planting} days away). "
                "Growth progression before sowing date is zero; milestones beyond 7-day atmospheric forecast use regional thermal climatology."
            )

        # 2. Water and Soil Environmental Profiles (Decoupled from Pure Thermal GDD)
        irrig_lower = (irrigation_type or "").lower()
        if "drip" in irrig_lower:
            water_desc = "Optimal drip irrigation profile configured."
        elif "sprinkler" in irrig_lower:
            water_desc = "Sprinkler irrigation system configured."
        elif any(w in irrig_lower for w in ("canal", "furrow", "flood")):
            water_desc = "Canal/furrow surface irrigation profile configured."
        elif any(w in irrig_lower for w in ("rainfed", "dryland")):
            water_desc = "Rainfed dryland profile configured (dependent on precipitation)."
            warnings.append(
                "Rainfed dryland scenario: Pure thermal GDD accumulation is computed independently of precipitation. "
                "Crop water deficit impacts are reserved for Member 2's water requirement module."
            )
        else:
            water_desc = f"{irrigation_type or 'Standard'} irrigation configured."

        soil_lower = (soil_type or "").lower()
        if any(s in soil_lower for s in ("black", "clay loam", "deep black")):
            soil_desc = "High water holding capacity clay/black soil."
        elif any(s in soil_lower for s in ("alluvial", "silt")):
            soil_desc = "Moderate-to-high moisture retention alluvial silt."
        elif any(s in soil_lower for s in ("sandy", "laterite", "red")):
            soil_desc = "Light textured/sandy soil with rapid drainage."
        else:
            soil_desc = f"{soil_type or 'Standard'} soil profile."

        # Pure thermal GDD principle: stress factors do NOT multiply into thermal units
        water_factor = 1.00
        soil_factor = 1.00
        combined_stress_factor = 1.00

        # 3. Weather telemetry retrieval
        live_weather = WeatherService.get_farm_weather(latitude, longitude)
        forecast_days = live_weather.get("forecast_days", [])
        is_weather_fallback = live_weather.get("is_fallback", False)
        weather_fallback_reason = live_weather.get("fallback_reason")

        if is_weather_fallback:
            warnings.append(f"Real-time GPS telemetry unavailable ({weather_fallback_reason or 'No GPS'}). Regional baseline climatology applied.")
        if is_provisional:
            warnings.append(f"Provisional horticultural thermal model applied for '{canonical_crop}'. Formal ICAR trial validation pending.")

        assumptions.extend([
            "Thermal time phenology calculated via pure Growing Degree Days (GDD) with crop-specific base and ceiling temperatures.",
            "GDD uses Standard Agronomic Mean Temperature Method with Upper Cutoff (McMaster & Wilhelm 1997 Method 1), decoupled from water/soil stress.",
            "Near-term 7-day milestones use Open-Meteo High-Resolution Numerical Weather Prediction; beyond 7 days, localized thermal climatology is projected.",
        ])

        # 4. Thermal Degree-Day (GDD) Calculations
        accumulated_historical_gdd = 0.0
        historical_days_count = 0
        historical_source = "None (Sowing date not in past)"
        is_hist_fallback = False

        if is_past and days_after_planting > 0:
            yesterday = today - timedelta(days=1)
            hist_weather = WeatherService.get_historical_weather(
                latitude=latitude,
                longitude=longitude,
                start_date=p_date.isoformat(),
                end_date=yesterday.isoformat(),
            )
            records = hist_weather.get("records", [])
            historical_days_count = len(records)
            historical_source = hist_weather.get("data_source", "Open-Meteo Historical Archive API")
            is_hist_fallback = hist_weather.get("is_fallback", False)

            for rec in records:
                daily_gdd = GrowthPredictionService.calculate_daily_gdd(
                    t_max=rec.get("temperature_max"),
                    t_min=rec.get("temperature_min"),
                    t_base=t_base,
                    t_upper=t_upper,
                )
                if daily_gdd is None:
                    daily_gdd = 15.0  # fallback interpolation for missing historical day
                    warnings.append(f"Missing historical temperature record on {rec.get('date', 'past day')}; regional climatological mean interpolated.")
                accumulated_historical_gdd += daily_gdd

        today_gdd = 0.0
        today_gdd_source = "None (Future Sowing)"
        today_t_max = None
        today_t_min = None

        if not is_future:
            today_forecast = None
            today_str = today.isoformat()
            if forecast_days:
                for fd in forecast_days:
                    if fd.get("date") == today_str:
                        today_forecast = fd
                        break
                if not today_forecast and forecast_days:
                    today_forecast = forecast_days[0]

            if today_forecast and "temperature_max" in today_forecast and "temperature_min" in today_forecast:
                today_t_max = today_forecast.get("temperature_max")
                today_t_min = today_forecast.get("temperature_min")
                calc_today = GrowthPredictionService.calculate_daily_gdd(
                    t_max=today_t_max,
                    t_min=today_t_min,
                    t_base=t_base,
                    t_upper=t_upper,
                )
                if calc_today is not None:
                    today_gdd = calc_today
                    today_gdd_source = "Forecast Daily Tmax/Tmin (Estimated)"

            if today_gdd_source == "None (Future Sowing)" or today_t_max is None:
                curr_temp = live_weather.get("current", {}).get("temperature", 28.5)
                today_t_max = float(curr_temp) + 4.0
                today_t_min = float(curr_temp) - 4.0
                today_gdd = GrowthPredictionService.calculate_daily_gdd(
                    t_max=today_t_max,
                    t_min=today_t_min,
                    t_base=t_base,
                    t_upper=t_upper,
                ) or 0.0
                today_gdd_source = "Current Ambient Diurnal Estimate"

        total_accumulated_gdd = round(accumulated_historical_gdd + today_gdd, 1) if not is_future else 0.0

        # Short-term 7-day forecast GDDs (pure thermal accumulation)
        forecast_daily_gdds: List[float] = []
        if forecast_days:
            for d in forecast_days[:7]:
                daily_gdd = GrowthPredictionService.calculate_daily_gdd(
                    t_max=d.get("temperature_max"),
                    t_min=d.get("temperature_min"),
                    t_base=t_base,
                    t_upper=t_upper,
                )
                forecast_daily_gdds.append(daily_gdd if daily_gdd is not None else 15.0)
            avg_forecast_daily_gdd = sum(forecast_daily_gdds) / max(1, len(forecast_daily_gdds))
        else:
            avg_forecast_daily_gdd = 15.0

        # 5. Current phenological status & 3D visual stage
        if is_future:
            growth_status = "PLANNED_PRE_SOWING"
            progress_pct = 0.0
            current_stage_name = "Planned Sowing (Pre-Emergence)"
            visual_3d_stage = "Preparation"
            stage_description = (
                f"Hypothetical sowing scheduled for {p_date.isoformat()} ({days_until_planting} days away). "
                "Field bed preparation, seed treatment, and pre-sowing irrigation recommended."
            )
        else:
            progress_pct = min(100.0, round((total_accumulated_gdd / total_gdd_maturity) * 100.0, 1))
            if total_accumulated_gdd >= total_gdd_maturity:
                current_stage = stages[-1]
                growth_status = "HARVEST_READY"
            else:
                current_stage = stages[0]
                for stg in stages:
                    if stg["gdd_min"] <= total_accumulated_gdd < stg["gdd_max"]:
                        current_stage = stg
                        break
                growth_status = "ACTIVE_GROWTH"

            current_stage_name = current_stage["name"]
            visual_3d_stage = current_stage["visual_stage"]
            stage_description = current_stage.get("desc", "")

        # 6. Harvest Window Projection
        if is_future:
            days_from_sowing = math.ceil(total_gdd_maturity / max(1.0, avg_forecast_daily_gdd))
            harvest_start = p_date + timedelta(days=days_from_sowing)
            harvest_end = harvest_start + timedelta(days=12)
            days_until_harvest = (harvest_start - today).days
            total_crop_duration = days_from_sowing
            harvest_readiness = "PENDING_SOWING"
        else:
            remaining_gdd = max(0.0, total_gdd_maturity - total_accumulated_gdd)
            if remaining_gdd <= 0:
                harvest_start = today
                harvest_end = today + timedelta(days=10)
                days_until_harvest = 0
                total_crop_duration = days_after_planting
                harvest_readiness = "HARVEST_WINDOW_ACTIVE"
            else:
                if remaining_gdd <= sum(forecast_daily_gdds) and forecast_daily_gdds:
                    running = 0.0
                    d_count = len(forecast_daily_gdds)
                    for idx, fg in enumerate(forecast_daily_gdds):
                        running += fg
                        if running >= remaining_gdd:
                            d_count = idx + 1
                            break
                    days_to_harvest = d_count
                else:
                    extra_gdd = remaining_gdd - sum(forecast_daily_gdds)
                    extra_days = math.ceil(extra_gdd / max(1.0, avg_forecast_daily_gdd))
                    days_to_harvest = len(forecast_daily_gdds) + extra_days

                harvest_start = today + timedelta(days=days_to_harvest)
                harvest_end = harvest_start + timedelta(days=12)
                days_until_harvest = days_to_harvest
                total_crop_duration = days_after_planting + days_to_harvest
                harvest_readiness = "GROWING"

        # 7. Detailed Stage Milestones Timeline with Exact Crop-Specific Days
        timeline_milestones: List[Dict[str, Any]] = []
        for i, stg in enumerate(stages):
            g_min = float(stg["gdd_min"])
            g_max = float(min(stg["gdd_max"], total_gdd_maturity + 100))

            if is_future:
                days_to_start = math.floor(g_min / max(1.0, avg_forecast_daily_gdd))
                days_to_end = math.ceil(min(g_max, total_gdd_maturity) / max(1.0, avg_forecast_daily_gdd))
                st_date = p_date + timedelta(days=days_to_start)
                end_date = p_date + timedelta(days=days_to_end)
                is_completed = False
                is_curr = False
                timing_tier = "ATMOSPHERIC_FORECAST" if (st_date - today).days <= 7 else "CLIMATOLOGICAL_PROJECTION"
                start_day = days_to_start
                end_day = days_to_end
            else:
                if g_max <= total_accumulated_gdd:
                    is_completed = True
                    is_curr = False
                    timing_tier = "HISTORICAL_OBSERVED"
                    hist_rate = max(1.0, total_accumulated_gdd / max(1, days_after_planting))
                    d_s = math.floor(g_min / hist_rate)
                    d_e = math.ceil(g_max / hist_rate)
                    st_date = p_date + timedelta(days=d_s)
                    end_date = p_date + timedelta(days=d_e)
                    start_day = d_s
                    end_day = d_e
                elif g_min <= total_accumulated_gdd < g_max:
                    is_completed = False
                    is_curr = True
                    timing_tier = "LIVE_OBSERVED"
                    hist_rate = max(1.0, total_accumulated_gdd / max(1, days_after_planting))
                    d_s = math.floor(g_min / hist_rate)
                    st_date = p_date + timedelta(days=d_s)
                    gdd_needed = g_max - total_accumulated_gdd
                    d_rem = math.ceil(gdd_needed / max(1.0, avg_forecast_daily_gdd))
                    end_date = today + timedelta(days=d_rem)
                    start_day = d_s
                    end_day = days_after_planting + d_rem
                else:
                    is_completed = False
                    is_curr = False
                    gdd_to_s = max(0.0, g_min - total_accumulated_gdd)
                    gdd_to_e = max(0.0, min(g_max, total_gdd_maturity) - total_accumulated_gdd)
                    d_s = math.ceil(gdd_to_s / max(1.0, avg_forecast_daily_gdd))
                    d_e = math.ceil(gdd_to_e / max(1.0, avg_forecast_daily_gdd))
                    st_date = today + timedelta(days=d_s)
                    end_date = today + timedelta(days=d_e)
                    timing_tier = "ATMOSPHERIC_FORECAST" if d_s <= 7 else "CLIMATOLOGICAL_PROJECTION"
                    start_day = days_after_planting + d_s
                    end_day = days_after_planting + d_e

            timeline_milestones.append({
                "stage_index": i,
                "stage_name": stg["name"],
                "visual_stage": stg["visual_stage"],
                "gdd_min": g_min,
                "gdd_max": g_max if g_max < 99999 else total_gdd_maturity,
                "start_day": start_day,
                "end_day": end_day,
                "estimated_start_date": st_date.isoformat(),
                "estimated_end_date": end_date.isoformat(),
                "duration_days": max(1, (end_date - st_date).days),
                "is_completed": is_completed,
                "is_current": is_curr,
                "timing_tier": timing_tier,
                "desc": stg.get("desc", ""),
                "agronomic_focus": stg.get("vulnerability", "Standard field crop monitoring"),
            })

        # 8. 3D Digital Twin Visual Mapping
        known_3d_crops = [
            "Maize", "Soybean", "Rice", "Wheat", "Sugarcane", "Cotton", "Groundnut", "Vegetables", "Tomato", "Chilli"
        ]
        has_native_asset = canonical_crop in known_3d_crops

        three_d_preview_payload = {
            "crop_type": canonical_crop,
            "visual_3d_stage": visual_3d_stage,
            "current_growth_stage": current_stage_name,
            "progress_pct": progress_pct,
            "accumulated_gdd": total_accumulated_gdd,
            "required_maturity_gdd": total_gdd_maturity,
            "days_after_planting": days_after_planting,
            "days_until_harvest": days_until_harvest,
            "growth_status": growth_status,
            "has_native_3d_asset": has_native_asset,
            "asset_fallback_note": None if has_native_asset else f"Rendered via general horticultural vegetation asset for '{canonical_crop}'.",
            "is_hypothetical_simulation": True,
            "simulation_disclaimer": "Preview only. Real farm records in database remain unmodified.",
        }

        # 9. Explicit Pending ML Indicators (Member 2 Strict Responsibility)
        from app.modules.digital_twin.scenario_service import _get_pending_ml_predictions
        ml_status = _get_pending_ml_predictions()

        return {
            "scenario_id": scenario_id,
            "scenario_name": scenario_name or f"Simulation: {canonical_crop}",
            "farm_id": farm_id,
            "plot_id": plot_id,
            "crop_type": canonical_crop,
            "crop_variety": crop_variety or f"{canonical_crop} Standard Variety",
            "scientific_name": model["scientific_name"],
            "planting_date": p_date.isoformat(),
            "has_real_planting_date": has_real_planting_date,
            "days_after_planting": days_after_planting,
            "days_until_planting": days_until_planting,
            "growth_status": growth_status,
            "thermal_parameters": {
                "base_temperature_c": t_base,
                "upper_temperature_c": t_upper,
                "accumulated_gdd": total_accumulated_gdd,
                "historical_gdd": round(accumulated_historical_gdd, 1),
                "today_estimated_gdd": round(today_gdd, 1),
                "today_gdd_status": today_gdd_source,
                "historical_days_analyzed": historical_days_count,
                "required_maturity_gdd": total_gdd_maturity,
                "daily_gdd_rate": round(avg_forecast_daily_gdd, 2),
                "forecast_7d_gdd": round(sum(forecast_daily_gdds), 1),
                "gdd_calculation_method": "Standard Agronomic Mean Temperature Method with Upper Cutoff (McMaster & Wilhelm 1997 Method 1)",
                "water_stress_factor": 1.0,
                "soil_factor": 1.0,
                "combined_stress_factor": 1.0,
                "water_condition_summary": f"{water_desc} (Pure thermal GDD is independent of water stress; crop water deficit modeling is managed by Member 2).",
                "soil_condition_summary": f"{soil_desc} (Soil physical conditions evaluated independently of thermal degree accumulation).",
                "water_stress_status": "UNAVAILABLE_PENDING_MEMBER2_MODEL",
                "soil_moisture_status": "UNAVAILABLE_PENDING_SENSOR_MODEL",
            },
            "growth_progress_pct": progress_pct,
            "current_growth_stage": current_stage_name,
            "visual_3d_stage": visual_3d_stage,
            "stage_description": stage_description,
            "harvest_window": {
                "start_date": harvest_start.isoformat(),
                "end_date": harvest_end.isoformat(),
                "days_until_harvest": days_until_harvest,
                "total_crop_duration_days": total_crop_duration,
                "harvest_readiness": harvest_readiness,
            },
            "timeline_milestones": timeline_milestones,
            "weather_summary": {
                "temperature": live_weather.get("current", {}).get("temperature", 28.5),
                "condition": live_weather.get("current", {}).get("condition", "Clear Sky"),
                "humidity": live_weather.get("current", {}).get("humidity_pct", 60),
                "precipitation_mm": live_weather.get("current", {}).get("precipitation_mm", 0.0),
                "wind_speed_kmh": live_weather.get("current", {}).get("wind_speed_kmh", 10.0),
                "data_source": live_weather.get("data_source", "Open-Meteo High-Resolution Forecast API"),
                "is_fallback": live_weather.get("is_fallback", False),
            },
            "weather_coverage": {
                "historical_source": historical_source,
                "historical_days": historical_days_count,
                "forecast_source": live_weather.get("data_source", "Open-Meteo High-Resolution Forecast API"),
                "forecast_days": len(forecast_days),
                "projection_method": "Atmospheric NWP (Days 1-7) + Regional Climatological Rate (> 7 Days)",
                "is_fallback": is_weather_fallback,
                "fallback_reason": weather_fallback_reason,
            },
            "warnings": warnings,
            "assumptions": assumptions,
            "data_sources": {
                "phenology_model_reference": model.get("source_reference", f"PROVISIONAL: Parameter calibration required for '{canonical_crop}'."),
                "is_provisional": is_provisional,
                "confidence_tier": (
                    "HIGH (Observed Open-Meteo Telemetry + 7-Day Atmospheric Model)"
                    if not is_weather_fallback and not is_hist_fallback and not is_provisional
                    else "ESTIMATED (Regional Climatology & Provisional Model Assumptions)"
                ),
            },
            "ml_predictions": ml_status,
            "three_d_preview_payload": three_d_preview_payload,
        }


growth_prediction_service = GrowthPredictionService
