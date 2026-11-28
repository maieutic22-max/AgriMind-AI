"""
Government Schemes & Agricultural Services Service.
Provides verified scheme lookup, eligibility computation using Farmer Memory,
official application guidance, and multi-tenant application tracking.
"""

import uuid
import datetime
import logging
from typing import List, Dict, Any, Optional

from app.database.connection import SessionLocal
from app.database.models.schemes_and_experts import SchemeApplication
from app.modules.ai_assistant.memory_service import memory_service
from app.schemas.schemes import (
    GovernmentSchemeResponse,
    SchemeEligibilityCheckResult,
    SchemeApplicationCreate,
    SchemeApplicationResponse,
    AgriculturalServiceItem
)

logger = logging.getLogger("agrimind.schemes")

# Verified Master Registry of Indian Agricultural Government Schemes
VERIFIED_SCHEMES: List[Dict[str, Any]] = [
    {
        "scheme_id": "PM_KISAN",
        "name": "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
        "short_name": "PM-KISAN",
        "nodal_ministry": "Ministry of Agriculture & Farmers Welfare, Government of India",
        "category": "DIRECT_BENEFIT",
        "description": "Central Sector scheme providing income support to all landholding farmer families across India to supplement financial needs for agricultural inputs and domestic requirements.",
        "financial_benefit": "₹6,000 per year paid in 3 equal installments of ₹2,000 every four months directly into bank accounts via Direct Benefit Transfer (DBT).",
        "eligibility_criteria": [
            "All landholder farmer families with cultivable land in their name.",
            "Valid Aadhaar linked to a bank account with completed e-KYC.",
            "Applicable across all States and Union Territories of India.",
            "Institutional landholders and high-income taxpayers (income tax payees) are excluded."
        ],
        "max_land_holding_acres": None,  # Open to all sizes since 2019 revision
        "eligible_states": ["ALL"],
        "eligible_crops": ["ALL"],
        "required_documents": [
            "Aadhaar Card (Mandatory)",
            "Land Holding Document (RTC / Pahani / Khata / Record of Rights)",
            "Aadhaar-seeded Active Bank Account Passbook",
            "Mobile number registered with Aadhaar for OTP authentication"
        ],
        "application_steps": [
            "1. Visit the official PM-KISAN portal at https://pmkisan.gov.in.",
            "2. Click on 'New Farmer Registration' under the Farmers Corner.",
            "3. Enter your Aadhaar number, State, and complete the mobile OTP verification.",
            "4. Fill in land details (Survey number, Khata, Acreage) as per your Pahani / RTC.",
            "5. Submit for field verification by the local Village Revenue Officer / Agriculture Officer."
        ],
        "official_portal_url": "https://pmkisan.gov.in",
        "helpline_number": "155261 / 011-24300606 (PM-Kisan Toll-Free)",
        "application_deadline": "Open Year-Round (Continuous Enrolment)"
    },
    {
        "scheme_id": "PMKSY_PDMC",
        "name": "Pradhan Mantri Krishi Sinchayee Yojana - Per Drop More Crop (PMKSY-PDMC)",
        "short_name": "PMKSY Micro Irrigation",
        "nodal_ministry": "Department of Agriculture & Farmers Welfare",
        "category": "IRRIGATION",
        "description": "Focuses on enhancing water use efficiency at farm level through Micro Irrigation technologies like Drip and Sprinkler irrigation systems, reducing water waste by up to 50% and increasing crop yields.",
        "financial_benefit": "55% financial subsidy for Small and Marginal farmers (holding up to 5 acres / 2 hectares), and 45% subsidy for other farmers on benchmark cost of drip/sprinkler installation.",
        "eligibility_criteria": [
            "Farmer must have cultivable land holding with an assured water source (borewell, open well, farm pond, canal).",
            "Small & Marginal farmers (up to 5 acres) receive higher 55% subsidy tier.",
            "Electricity connection or solar pump set for operating micro-irrigation pressure system."
        ],
        "max_land_holding_acres": 12.5,
        "eligible_states": ["ALL"],
        "eligible_crops": ["Tomato", "Maize", "Chilli", "Cotton", "Grapes", "Paddy", "Sugarcane", "Horticulture", "Vegetables"],
        "required_documents": [
            "Land Ownership Record (RTC / Pahani / 7/12 extract)",
            "Aadhaar Card copy",
            "Water Source Certificate or self-declaration of assured irrigation",
            "Farm Map showing location of proposed drip lines",
            "Bank passbook copy with IFSC",
            "Small/Marginal Farmer Certificate from Tehsildar (for 55% subsidy)"
        ],
        "application_steps": [
            "1. Register on your State Micro Irrigation portal or visit local Raitha Samparka Kendra (RSK).",
            "2. Select an approved manufacturer/vendor for technical survey and farm design estimate.",
            "3. Submit application with RTC and water source verification.",
            "4. Receive administrative approval work order before installing equipment.",
            "5. Post-installation joint inspection is conducted, and subsidy is released directly to beneficiary bank/vendor."
        ],
        "official_portal_url": "https://pmksy.gov.in",
        "helpline_number": "1800-180-1551 (Kisan Call Centre)",
        "application_deadline": "Continuous / Annual Budget Window"
    },
    {
        "scheme_id": "SMAM",
        "name": "Sub-Mission on Agricultural Mechanization (SMAM)",
        "short_name": "SMAM Machinery Subsidy",
        "nodal_ministry": "Ministry of Agriculture & Farmers Welfare",
        "category": "EQUIPMENT",
        "description": "Promotes modern farm mechanization to overcome labor shortages, timely operations, and reduce cost of cultivation by subsidizing individual machinery and establishing Custom Hiring Centers (CHCs).",
        "financial_benefit": "40% to 50% capital subsidy on tractors, power tillers, rotavators, seed drills, multi-crop threshers, and sprayers. Up to 50% for SC, ST, Small, Marginal, and Women farmers.",
        "eligibility_criteria": [
            "Individual farmers owning cultivable land.",
            "Must not have availed subsidy for the same category of machinery in the last 5 to 7 years.",
            "Preference given to Small and Marginal farmers, SC/ST, and women agricultural operators."
        ],
        "max_land_holding_acres": None,
        "eligible_states": ["ALL"],
        "eligible_crops": ["ALL"],
        "required_documents": [
            "Aadhaar Card",
            "Land Record (RTC / Pahani)",
            "Bank Passbook copy",
            "Caste Certificate (for SC/ST concession)",
            "Quotation from an authorized empanelled agricultural equipment dealer"
        ],
        "application_steps": [
            "1. Visit the Direct Benefit Transfer in Agriculture Mechanization portal at https://agrimachinery.nic.in.",
            "2. Register as a farmer using Aadhaar and mobile number.",
            "3. Select required machine category, dealer quotation, and upload RTC and Aadhaar.",
            "4. Track verification by District Agricultural Engineer / Joint Director of Agriculture.",
            "5. After permit issuance, purchase equipment and claim physical verification inspection for subsidy release."
        ],
        "official_portal_url": "https://agrimachinery.nic.in",
        "helpline_number": "011-23382012 (SMAM Helpdesk)",
        "application_deadline": "Quarterly Lottery / First-Come Basis"
    },
    {
        "scheme_id": "PMFBY",
        "name": "Pradhan Mantri Fasal Bima Yojana (PMFBY)",
        "short_name": "PMFBY Crop Insurance",
        "nodal_ministry": "Ministry of Agriculture & Farmers Welfare",
        "category": "INSURANCE",
        "description": "Comprehensive yield-based and weather-based crop insurance protecting farmers against non-preventable natural risks, drought, flood, pests, diseases, and post-harvest unseasonal rain damages.",
        "financial_benefit": "Farmers pay a uniform nominal premium of only 2% for Kharif food and oilseed crops, 1.5% for Rabi food crops, and 5% for annual commercial/horticultural crops. The remainder is subsidized 100% by Central and State Governments.",
        "eligibility_criteria": [
            "All farmers growing notified crops in notified insurance areas (both loanee and non-loanee farmers).",
            "Must have insurable interest in the cultivated crop.",
            "Enrolment must be completed before the seasonal cut-off date."
        ],
        "max_land_holding_acres": None,
        "eligible_states": ["ALL"],
        "eligible_crops": ["Paddy", "Maize", "Ragi", "Groundnut", "Soybean", "Cotton", "Tomato", "Chilli", "Onion", "Wheat"],
        "required_documents": [
            "Aadhaar Card",
            "Land Record (RTC / Record of Rights)",
            "Sowing Certificate or declaration issued by Village Administrative Officer / Agriculture Assistant",
            "Bank Account Passbook / Kisan Credit Card details"
        ],
        "application_steps": [
            "1. Visit the National Crop Insurance Portal at https://pmfby.gov.in or Common Service Centre (CSC) / Bank.",
            "2. Select season (Kharif/Rabi), Year, State, District, and Crop.",
            "3. Fill land survey numbers, insurable acreage, and pay farmer share premium.",
            "4. Obtain official Insurance Certificate policy acknowledgement with Coverage ID.",
            "5. In case of crop damage, intimate within 72 hours via the Crop Insurance App or 1800-180-1551."
        ],
        "official_portal_url": "https://pmfby.gov.in",
        "helpline_number": "14447 (PMFBY Kisan Toll-Free) / 1800-180-1551",
        "application_deadline": "Seasonal (July 31 for Kharif, Dec 31 for Rabi)"
    },
    {
        "scheme_id": "PKVY",
        "name": "Paramparagat Krishi Vikas Yojana (PKVY)",
        "short_name": "PKVY Organic Farming",
        "nodal_ministry": "Ministry of Agriculture & Farmers Welfare",
        "category": "ORGANIC",
        "description": "Sub-component of National Mission on Sustainable Agriculture (NMSA) promoting traditional, chemical-free organic farming through cluster approach and Participatory Guarantee System (PGS) certification.",
        "financial_benefit": "Financial assistance of ₹50,000 per hectare over 3 years. Out of this, ₹31,000/ha is directly transferred for on-farm organic inputs (vermicompost, bio-fertilizers, botanical extracts, bio-pesticides).",
        "eligibility_criteria": [
            "Farmers forming an organic cluster of 20 or more farmers holding a total contiguous area of at least 20-50 hectares.",
            "Willingness to transition fields completely to certified organic practices without synthetic chemicals.",
            "Open to individual smallholders participating in registered Farmer Producer Organisations (FPOs)."
        ],
        "max_land_holding_acres": 5.0,  # Max subsidized individual benefit up to 2 ha
        "eligible_states": ["ALL"],
        "eligible_crops": ["Millet", "Ragi", "Pulses", "Tomato", "Chilli", "Vegetables", "Spices", "Oilseeds"],
        "required_documents": [
            "Aadhaar Card",
            "Land RTC / Khata certificate",
            "Group / Cluster Membership declaration",
            "Baseline soil test report confirming conversion protocol",
            "Bank passbook"
        ],
        "application_steps": [
            "1. Form or join a cluster of 20+ farmers through local Krishi Vigyan Kendra or Agriculture Dept.",
            "2. Register the cluster on the PGS-India portal (https://pgsindia-ncof.gov.in).",
            "3. Implement three-year organic package of practice under Regional Council guidance.",
            "4. Receive periodic direct transfers for organic inputs and soil testing.",
            "5. Obtain green/blue PGS-India Organic Certification logo for premium marketing."
        ],
        "official_portal_url": "https://pgsindia-ncof.gov.in",
        "helpline_number": "0120-2764906 (National Centre for Organic Farming)",
        "application_deadline": "Cluster-based Annual Enrolment"
    },
    {
        "scheme_id": "KRISHI_BHAGYA",
        "name": "Krishi Bhagya Scheme (Karnataka State)",
        "short_name": "Krishi Bhagya",
        "nodal_ministry": "Department of Agriculture, Government of Karnataka",
        "category": "IRRIGATION",
        "description": "Flagship Karnataka state scheme for sustainable rainfed agriculture through in-situ rainwater harvesting, farm ponds (Krishi Honda), polythene lining, diesel/solar pump lifting, and micro-irrigation.",
        "financial_benefit": "Up to 80% subsidy for General category farmers and up to 90% subsidy for SC/ST farmers for construction of farm ponds, polythene lining, pump sets, and shade net packages.",
        "eligibility_criteria": [
            "Dryland / rainfed agricultural farmers in designated drought-prone taluks of Karnataka.",
            "Must possess registered FRUITS ID (FID) in Karnataka.",
            "Must have minimum 1 acre of cultivable land suitable for pond excavation."
        ],
        "max_land_holding_acres": 10.0,
        "eligible_states": ["Karnataka"],
        "eligible_crops": ["Ragi", "Maize", "Jowar", "Groundnut", "Pulses", "Cotton", "Vegetables"],
        "required_documents": [
            "Karnataka FRUITS Farmer ID (FID)",
            "RTC / Pahani of rainfed land",
            "Aadhaar Card",
            "Caste Certificate (for 90% SC/ST subsidy tier)",
            "Bank Passbook linked to FID"
        ],
        "application_steps": [
            "1. Visit your local Raitha Samparka Kendra (RSK) or apply via Karnataka FRUITS portal (https://fruits.karnataka.gov.in).",
            "2. Submit application selecting 'Krishi Honda' (Farm Pond) package.",
            "3. Assistant Director of Agriculture inspects the proposed site for gravity drainage.",
            "4. Work order issued; farm pond excavated with geo-tagged photographic evidence.",
            "5. Subsidy credited via Direct Benefit Transfer through Karnataka e-Governance."
        ],
        "official_portal_url": "https://fruits.karnataka.gov.in",
        "helpline_number": "080-22212804 (Karnataka Agriculture Commissionerate)",
        "application_deadline": "Annual Kharif Preparatory Window"
    },
    {
        "scheme_id": "RAITHA_SIRI",
        "name": "Raitha Siri Scheme (Minor Millets Incentive, Karnataka)",
        "short_name": "Raitha Siri Millets",
        "nodal_ministry": "Department of Agriculture, Government of Karnataka",
        "category": "DIRECT_BENEFIT",
        "description": "State incentive program promoting the cultivation of climate-resilient minor millets by compensating dryland farmers directly for crop establishment.",
        "financial_benefit": "Direct Cash incentive of ₹10,000 per hectare (up to a maximum of 2 hectares / ₹20,000) deposited directly into farmer bank accounts.",
        "eligibility_criteria": [
            "Farmers cultivating specified minor millets: Foxtail (Navane), Little (Same), Kodo (Harka), Barnyard (Oodalu), Browntop (Korale), and Finger Millet (Ragi).",
            "Cultivation verified through Karnataka Crop Survey App (Bele Darshini).",
            "Registered farmer in Karnataka FRUITS database."
        ],
        "max_land_holding_acres": 5.0,
        "eligible_states": ["Karnataka"],
        "eligible_crops": ["Ragi", "Millet", "Foxtail Millet", "Little Millet", "Browntop Millet"],
        "required_documents": [
            "Karnataka FRUITS ID (FID)",
            "Aadhaar Card",
            "Crop Survey verification on Pahani (Bele Darshini entry)",
            "Bank Account linked to Aadhaar"
        ],
        "application_steps": [
            "1. Sow eligible minor millets during Kharif season.",
            "2. Ensure field is geo-referenced in the Karnataka Digital Crop Survey by the local surveyor or self-survey app.",
            "3. The Agriculture Department automatically identifies beneficiaries through FRUITS and Crop Survey matching.",
            "4. Incentive is directly disbursed into the farmer's DBT account without middlemen."
        ],
        "official_portal_url": "https://fruits.karnataka.gov.in",
        "helpline_number": "1800-425-3553 (Karnataka Raitha Helpline)",
        "application_deadline": "Automatic via Kharif Crop Survey"
    },
    {
        "scheme_id": "KCC",
        "name": "Kisan Credit Card (KCC) Scheme",
        "short_name": "Kisan Credit Card",
        "nodal_ministry": "Ministry of Finance & Ministry of Agriculture & Farmers Welfare",
        "category": "CREDIT",
        "description": "Provides adequate and timely institutional credit from the banking system to farmers for their cultivation and post-harvest expenses at deeply subsidized interest rates.",
        "financial_benefit": "Credit limit up to ₹3,00,000 at a concessional interest rate of 7%, reduced to effectively 4% per annum upon prompt repayment due to a 3% Central Government Interest Subvention.",
        "eligibility_criteria": [
            "All farmers — individuals, joint borrowers, tenant farmers, oral lessees, and self-help groups (SHGs).",
            "Valid land title, lease agreement, or sharecropper agreement.",
            "Satisfactory credit history and no outstanding defaults on other operational agricultural loans."
        ],
        "max_land_holding_acres": None,
        "eligible_states": ["ALL"],
        "eligible_crops": ["ALL"],
        "required_documents": [
            "Application form duly filled and signed",
            "Aadhaar Card / Voter ID for KYC",
            "Land records (Pahani / RTC / 7/12) verified by Revenue Authority",
            "Cropping pattern and area intended for cultivation",
            "No Dues Certificate (for loans above ₹1.60 Lakh without collateral)"
        ],
        "application_steps": [
            "1. Download KCC loan application from https://www.myscheme.gov.in/schemes/kcc or visit your local public/cooperative bank branch.",
            "2. Attach land RTC and Aadhaar details.",
            "3. Bank processes application and issues Kisan Credit Card within 14 working days.",
            "4. Farmers can withdraw cash at ATMs, purchase fertilizers/seeds via debit card, and repay flexibly after harvest."
        ],
        "official_portal_url": "https://www.myscheme.gov.in/schemes/kcc",
        "helpline_number": "1800-180-1551 (Kisan Call Centre)",
        "application_deadline": "Open Year-Round"
    },
    {
        "scheme_id": "SOIL_HEALTH_CARD",
        "name": "Soil Health Card Scheme",
        "short_name": "Soil Health Card",
        "nodal_ministry": "Department of Agriculture & Farmers Welfare",
        "category": "DIRECT_BENEFIT",
        "description": "Provides farmers with comprehensive soil health status cards every 2 years, evaluating 12 key chemical and biological fertility parameters to optimize fertilizer use and protect soil fertility.",
        "financial_benefit": "100% Free diagnostic soil testing service. Prevents wasteful excess application of Urea/DAP, saving farmers an estimated ₹3,000–₹5,000 per acre in input costs.",
        "eligibility_criteria": [
            "All farmers holding agricultural land in India.",
            "Soil sample collected following standard grid-based GPS sampling protocol."
        ],
        "max_land_holding_acres": None,
        "eligible_states": ["ALL"],
        "eligible_crops": ["ALL"],
        "required_documents": [
            "Aadhaar Card",
            "Farm Survey Number & Plot Location details",
            "Representative 500g soil sample collected from 0-15 cm root zone depth"
        ],
        "application_steps": [
            "1. Collect composite soil sample from your plot across 5-8 zig-zag spots.",
            "2. Hand over sample with survey number to nearest Raitha Samparka Kendra / Krishi Vigyan Kendra (KVK).",
            "3. Receive official Soil Health Card with specific N-P-K-S-micronutrient recommendations online at https://soilhealth.dac.gov.in."
        ],
        "official_portal_url": "https://soilhealth.dac.gov.in",
        "helpline_number": "011-23381012 (Soil Health Division)",
        "application_deadline": "Continuous Biennial Cycle"
    },
    {
        "scheme_id": "MIDH",
        "name": "Mission for Integrated Development of Horticulture (MIDH)",
        "short_name": "MIDH Horticulture",
        "nodal_ministry": "Ministry of Agriculture & Farmers Welfare",
        "category": "SUBSIDY",
        "description": "Centrally sponsored scheme promoting holistic growth of the horticulture sector covering fruits, vegetables, root and tuber crops, mushrooms, spices, flowers, and aromatic plants.",
        "financial_benefit": "40% to 50% subsidy on establishment of polyhouses, shade net houses, plastic mulching, post-harvest pack houses, and high-density fruit orchards.",
        "eligibility_criteria": [
            "All farmers, farmer groups, FPOs, and self-help groups growing or planning horticulture crops.",
            "Must possess cultivable land suitable for horticultural crops with irrigation facility.",
            "Prior approval from District Horticulture Mission required before structure erection."
        ],
        "max_land_holding_acres": None,
        "eligible_states": ["ALL"],
        "eligible_crops": ["Horticulture", "Fruits", "Vegetables", "Flowers", "Spices", "Tomato", "Chilli", "Capsicum"],
        "required_documents": [
            "Aadhaar Card",
            "Land title (RTC / Pahani)",
            "Bank passbook with IFSC",
            "Detailed project estimate from empanelled structure vendor",
            "Water and soil test report"
        ],
        "application_steps": [
            "1. Visit the National Horticulture Mission / MIDH portal at https://midh.gov.in.",
            "2. Submit application with plot survey details to the District Senior Assistant Director of Horticulture (SADH).",
            "3. Field inspection by horticulture officer to verify land suitability.",
            "4. Receive work order and install polyhouse/packhouse through accredited agency.",
            "5. Post-completion joint verification and direct subsidy release to farmer bank account."
        ],
        "official_portal_url": "https://midh.gov.in",
        "helpline_number": "011-23382713 (MIDH Cell)",
        "application_deadline": "Annual District Allocation Cycle"
    }
]

# Genuine Agricultural Services Directory
VERIFIED_SERVICES: List[Dict[str, Any]] = [
    {
        "service_id": "SRV_SOIL_TEST",
        "title": "Soil Diagnostic & Nutrient Testing Service",
        "category": "SOIL_TESTING",
        "description": "Comprehensive 12-parameter soil fertility analysis (N, P, K, pH, EC, Organic Carbon, Zinc, Boron) conducted by accredited ICAR and State Agricultural University laboratories.",
        "provider": "Local Krishi Vigyan Kendra (KVK) & Raitha Samparka Kendra (RSK)",
        "cost": "Free under Government Soil Health Card Scheme; ₹150 for rapid private automated testing",
        "how_to_access": "Submit dry soil sample in clean cloth bag with RTC survey number at your nearest Block Agriculture Office or KVK.",
        "contact_or_link": "https://soilhealth.dac.gov.in"
    },
    {
        "service_id": "SRV_SEED_TEST",
        "title": "Seed Germination & Purity Testing Laboratory",
        "category": "SEED_TESTING",
        "description": "State Seed Testing Laboratory testing physical purity, germination percentage, and moisture content before commercial sowing.",
        "provider": "State Seed Certification Agency / University of Agricultural Sciences",
        "cost": "₹100 per submitted crop seed sample",
        "how_to_access": "Deliver 250g composite seed sample with crop and variety details to local District Seed Testing Lab.",
        "contact_or_link": "https://seednet.gov.in"
    },
    {
        "service_id": "SRV_CHC_EQUIPMENT",
        "title": "Custom Hiring Center (CHC) Mechanization Service",
        "category": "CUSTOM_HIRING",
        "description": "Low-cost hourly rental of tractors, rotavators, high-clearance boom sprayers, combine harvesters, and laser land levelers operated through government-subsidized farmer collectives.",
        "provider": "Department of Agriculture / Empanelled FPOs & Cooperatives",
        "cost": "Subsidized government-controlled rates (approx ₹600 - ₹900/hr for tractors)",
        "how_to_access": "Book directly through your local FPO or the AgriMind Equipment Rental Marketplace tab.",
        "contact_or_link": "https://agrimachinery.nic.in"
    },
    {
        "service_id": "SRV_KVK_TRAINING",
        "title": "Krishi Vigyan Kendra (KVK) Farmer Skill Training & On-Farm Demonstrations",
        "category": "KVK_TRAINING",
        "description": "Hands-on vocational training on Integrated Pest Management (IPM), micro-irrigation management, organic formulation prep (Jeevamrutha), and high-density planting.",
        "provider": "Indian Council of Agricultural Research (ICAR) & UAS GKVK",
        "cost": "Free of cost with complimentary training materials",
        "how_to_access": "Register with your local district KVK office or attend monthly Farmer Field Days.",
        "contact_or_link": "https://icar.org.in"
    },
    {
        "service_id": "SRV_FRUITS_ID",
        "title": "Karnataka FRUITS Farmer Registration Service",
        "category": "REGISTRATION",
        "description": "Unified single-window digital identity for farmers in Karnataka. Essential for availing Krishi Bhagya, Raitha Siri, Ganga Kalyana, minimum support price procurement, and zero-interest crop loans.",
        "provider": "Centre for e-Governance, Government of Karnataka",
        "cost": "Free of cost",
        "how_to_access": "Visit local Grama One center or apply online with Aadhaar, Pahani, and Bank Passbook.",
        "contact_or_link": "https://fruits.karnataka.gov.in"
    },
    {
        "service_id": "SRV_CROP_INSURANCE_HELP",
        "title": "PMFBY Crop Loss Intimation & Claim Assistance",
        "category": "INSURANCE",
        "description": "Emergency 72-hour window intimation service for localized crop loss due to hailstorm, landslide, inundation, cloud burst, or post-harvest cyclone damage.",
        "provider": "Agricultural Insurance Company of India / State Agriculture Dept",
        "cost": "Free assistance",
        "how_to_access": "Call toll-free 14447 or download the 'Crop Insurance' mobile app within 72 hours of damage with geo-tagged photos.",
        "contact_or_link": "https://pmfby.gov.in"
    },
    {
        "service_id": "SRV_ORGANIC_CERT",
        "title": "Participatory Guarantee System (PGS-India) Organic Certification",
        "category": "CERTIFICATION",
        "description": "Peer-review certification program for organic farmer groups. Enables legal organic labeling and direct marketing to organic buyers and FPO export channels.",
        "provider": "National Centre for Organic and Natural Farming (NCONF)",
        "cost": "Nominal cluster registration fees shared by member farmers",
        "how_to_access": "Form an organic group of 20+ farmers and apply through the local Regional Council or KVK.",
        "contact_or_link": "https://pgsindia-ncof.gov.in"
    }
]


class GovernmentSchemesService:
    """Core service for Government Schemes and Agricultural Services."""

    def __init__(self):
        self.schemes = VERIFIED_SCHEMES
        self.services = VERIFIED_SERVICES

    def search_schemes(
        self,
        query: Optional[str] = None,
        category: Optional[str] = None,
        crop: Optional[str] = None,
        state: Optional[str] = None,
        land_acres: Optional[float] = None,
        search: Optional[str] = None,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """
        Filters verified schemes by search text, category, crop, state, or land size.
        """
        effective_query = search or query or kwargs.get("search")
        results = []
        q_lower = effective_query.lower().strip() if effective_query else ""

        c_upper = category.upper().strip() if category else None
        crop_lower = crop.lower().strip() if crop else None
        state_lower = state.lower().strip() if state else None

        for s in self.schemes:
            # Category match
            if c_upper and c_upper != "ALL" and s["category"] != c_upper:
                continue

            # State match (if state is specified and scheme is restricted to specific states)
            if state_lower and "all" not in [st.lower() for st in s["eligible_states"]]:
                if not any(state_lower in st.lower() for st in s["eligible_states"]):
                    continue

            # Land holding match
            if land_acres is not None and s.get("max_land_holding_acres") is not None:
                if land_acres > s["max_land_holding_acres"]:
                    continue

            # Crop match
            if crop_lower and "all" not in [cr.lower() for cr in s["eligible_crops"]]:
                if not any(crop_lower in cr.lower() for cr in s["eligible_crops"]):
                    continue

            # Text query match across name, description, benefits, and category
            if q_lower:
                text_blob = f"{s['name']} {s['short_name']} {s['description']} {s['financial_benefit']} {s['category']} {' '.join(s['eligible_crops'])} {' '.join(s['eligibility_criteria'])}".lower()
                # Handle special semantic filters:
                # "small farmer", "subsidy", "irrigation", "organic", "equipment", "mechanization"
                matched = False
                if any(k in q_lower for k in ["small farmer", "marginal", "small and marginal"]):
                    if "small" in text_blob or s.get("max_land_holding_acres") is not None:
                        matched = True
                if any(k in q_lower for k in ["organic", "natural farming", "chemical free"]):
                    if s["category"] == "ORGANIC" or "organic" in text_blob:
                        matched = True
                if any(k in q_lower for k in ["irrigation", "drip", "sprinkler", "water", "pond"]):
                    if s["category"] == "IRRIGATION" or "irrigation" in text_blob:
                        matched = True
                if any(k in q_lower for k in ["equipment", "tractor", "machine", "mechanization", "subsidy"]):
                    if s["category"] == "EQUIPMENT" or "subsidy" in text_blob or "mechanization" in text_blob:
                        matched = True
                if any(k in q_lower for k in ["crop insurance", "insurance", "damage", "calamity"]):
                    if s["category"] == "INSURANCE" or "insurance" in text_blob:
                        matched = True

                # General keyword match
                tokens = [t for t in q_lower.split() if len(t) > 2]
                if not matched and tokens:
                    matched = any(t in text_blob for t in tokens)

                if not matched:
                    continue

            results.append(s)

        return results

    def get_scheme_by_id(self, scheme_id_or_name: str) -> Optional[Dict[str, Any]]:
        """Finds a scheme by ID, short name, or partial title match."""
        needle = scheme_id_or_name.lower().strip()
        for s in self.schemes:
            if s["scheme_id"].lower() == needle or s["short_name"].lower() == needle:
                return s
            if needle in s["name"].lower() or needle in s["short_name"].lower():
                return s
        return None

    def check_eligibility(
        self,
        scheme_id_or_name: Optional[str] = None,
        user_id: Optional[str] = None,
        land_acres: Optional[float] = None,
        state: Optional[str] = None,
        crop: Optional[str] = None,
        scheme_id: Optional[str] = None,
        land_holding_acres: Optional[float] = None,
        crops: Optional[List[str]] = None,
        **kwargs
    ) -> SchemeEligibilityCheckResult:
        """
        Compares verified scheme criteria against the authenticated farmer's
        known profile and Farmer Memory. Explains satisfied criteria, missing info,
        and provides the mandatory official authority disclaimer.
        """
        target_scheme_id = scheme_id or scheme_id_or_name or kwargs.get("scheme_id") or ""
        scheme = self.get_scheme_by_id(target_scheme_id)
        if not scheme:
            return SchemeEligibilityCheckResult(
                scheme_id=target_scheme_id,
                scheme_name=target_scheme_id,
                is_eligible=False,
                eligibility_summary=f"Scheme '{target_scheme_id}' not found in the verified government registry.",
                satisfied_criteria=[],
                unsatisfied_criteria=[f"Unrecognized scheme identifier: {target_scheme_id}"],
                missing_farmer_data=[],
                recommended_action="Please search for standard schemes like PM-KISAN, PMKSY, SMAM, PKVY, PMFBY, or Krishi Bhagya."
            )

        # Retrieve farmer memory context if parameters are omitted
        known_acres = land_holding_acres if land_holding_acres is not None else land_acres
        if crop is None and crops:
            crop = ", ".join(crops)

        known_state = state
        known_crop = crop
        missing_data = []

        if user_id:
            mems = memory_service.get_memories(user_id=user_id)
            if known_acres is None and "land_area" in mems:
                try:
                    # e.g. "2 Acres", "3.5"
                    raw_area = mems["land_area"].lower().replace("acres", "").replace("acre", "").strip()
                    known_acres = float(raw_area)
                except ValueError:
                    pass

            if not known_state and "farm_location" in mems:
                known_state = mems["farm_location"]

            if not known_crop and "cultivated_crops" in mems:
                known_crop = mems["cultivated_crops"]

        satisfied: List[str] = []
        unsatisfied: List[str] = []

        # 1. Land Holding Evaluation
        max_allowed = scheme.get("max_land_holding_acres")
        if max_allowed is not None:
            if known_acres is not None:
                if known_acres <= max_allowed:
                    satisfied.append(f"Land acreage requirement satisfied: Your farm area ({known_acres} acres) is within the maximum limit ({max_allowed} acres).")
                else:
                    unsatisfied.append(f"Land limit exceeded: Your farm area ({known_acres} acres) exceeds the scheme's ceiling ({max_allowed} acres).")
            else:
                missing_data.append("Your farm land acreage (acres) is not on record in Farmer Memory.")
        else:
            satisfied.append("No maximum land acreage ceiling; all landholding categories are permitted.")

        # 2. State Jurisdiction Evaluation
        eligible_states = scheme.get("eligible_states", ["ALL"])
        if "ALL" not in eligible_states:
            if known_state:
                if any(st.lower() in known_state.lower() for st in eligible_states):
                    satisfied.append(f"Location requirement satisfied: Operates in your registered state ({known_state}).")
                else:
                    unsatisfied.append(f"State restriction: Scheme operates in {', '.join(eligible_states)}, whereas your farm is in {known_state}.")
            else:
                missing_data.append("Your farm state / location is missing from Farmer Memory.")
        else:
            satisfied.append("Nationwide Central Scheme: Operates across all Indian States and Union Territories.")

        # 3. Crop Suitability Evaluation
        eligible_crops = scheme.get("eligible_crops", ["ALL"])
        if "ALL" not in eligible_crops:
            if known_crop:
                if any(cr.lower() in known_crop.lower() for cr in eligible_crops):
                    satisfied.append(f"Crop eligibility satisfied: Covers your cultivated crop ({known_crop}).")
                else:
                    unsatisfied.append(f"Crop restriction: Applicable for {', '.join(eligible_crops)}, while your crop on record is {known_crop}.")
            else:
                missing_data.append("Your cultivated crop is not specified in Farmer Memory.")
        else:
            satisfied.append("Applicable across all agricultural, horticultural, and food crops.")

        # General documentation requirement (reminder)
        satisfied.append("Applicant must possess an Aadhaar-seeded active bank account and valid land title (Pahani / RTC).")

        is_eligible = len(unsatisfied) == 0

        if is_eligible and not missing_data:
            summary = f"Based on your profile, you appear ELIGIBLE for {scheme['short_name']}. All verified criteria are satisfied."
            action = f"Apply via the verified official portal at {scheme['official_portal_url']} with your Aadhaar and land RTC."
        elif is_eligible and missing_data:
            summary = f"You appear PROVISIONALLY ELIGIBLE for {scheme['short_name']}, but we need to verify: {', '.join(missing_data)}."
            action = "Please provide your exact land acreage and location to confirm full eligibility."
        else:
            summary = f"You currently do NOT meet all criteria for {scheme['short_name']}."
            action = "Review unsatisfied conditions or consider alternative schemes tailored for your farm profile."

        return SchemeEligibilityCheckResult(
            scheme_id=scheme["scheme_id"],
            scheme_name=scheme["name"],
            is_eligible=is_eligible,
            eligibility_summary=summary,
            satisfied_criteria=satisfied,
            unsatisfied_criteria=unsatisfied,
            missing_farmer_data=missing_data,
            recommended_action=action,
            disclaimer="The final eligibility decision belongs to the responsible government authority."
        )

    def get_application_guidance(self, scheme_id_or_name: str) -> Dict[str, Any]:
        """Returns step-by-step application guidance, required docs, and official portal."""
        scheme = self.get_scheme_by_id(scheme_id_or_name)
        if not scheme:
            return {
                "status": "error",
                "message": f"Scheme '{scheme_id_or_name}' not found."
            }

        return {
            "status": "success",
            "scheme_id": scheme["scheme_id"],
            "scheme_name": scheme["name"],
            "short_name": scheme["short_name"],
            "nodal_ministry": scheme["nodal_ministry"],
            "financial_benefit": scheme["financial_benefit"],
            "required_documents": scheme["required_documents"],
            "application_steps": scheme["application_steps"],
            "official_portal_url": scheme["official_portal_url"],
            "helpline_number": scheme.get("helpline_number"),
            "application_deadline": scheme.get("application_deadline")
        }

    def search_services(
        self,
        category: Optional[str] = None,
        state: Optional[str] = None,
        search: Optional[str] = None,
        query: Optional[str] = None,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """Searches genuine agricultural services directory."""
        results = []
        c_upper = category.upper().strip() if category else None
        s_lower = state.lower().strip() if state else None
        q_lower = (search or query or kwargs.get("search") or "").lower().strip()

        for srv in self.services:
            if c_upper and c_upper != "ALL" and srv["category"] != c_upper:
                continue
            if s_lower and "karnataka" in s_lower and "karnataka" not in srv["title"].lower() and "karnataka" not in srv["provider"].lower():
                pass  # Central services also apply
            if q_lower:
                text_blob = f"{srv['title']} {srv['description']} {srv['provider']} {srv['category']}".lower()
                if not any(token in text_blob for token in q_lower.split() if len(token) > 2):
                    continue
            results.append(srv)

        return results


    # -------------------------------------------------------------------------
    # Multi-Tenant Application Tracking
    # -------------------------------------------------------------------------
    def get_farmer_applications(
        self,
        user_id: str,
        status: Optional[str] = None
    ) -> List[SchemeApplicationResponse]:
        """Retrieves an authenticated farmer's actual application records."""
        effective_user_id = user_id or "default-farmer"
        if not SessionLocal:
            return []

        db = SessionLocal()
        try:
            query = db.query(SchemeApplication).filter(SchemeApplication.user_id == effective_user_id)
            if status:
                query = query.filter(SchemeApplication.status == status.upper())
            records = query.order_by(SchemeApplication.created_at.desc()).all()
            return [
                SchemeApplicationResponse(
                    id=str(r.id),
                    user_id=str(r.user_id),
                    scheme_id=r.scheme_id,
                    scheme_name=r.scheme_name,
                    application_number=r.application_number,
                    applied_date=r.applied_date,
                    status=r.status,
                    requested_subsidy_inr=float(r.requested_subsidy_inr or 0.0),
                    disbursed_amount_inr=float(r.disbursed_amount_inr or 0.0),
                    pending_documents=r.pending_documents,
                    nodal_department=r.nodal_department,
                    official_portal=r.official_portal,
                    notes=r.notes
                )
                for r in records
            ]
        finally:
            db.close()

    def create_scheme_application(
        self,
        user_id: str,
        payload: SchemeApplicationCreate
    ) -> SchemeApplicationResponse:
        """Submits and records a new scheme application for tracking."""
        effective_user_id = user_id or "default-farmer"
        scheme = self.get_scheme_by_id(payload.scheme_id)
        scheme_name = scheme["name"] if scheme else payload.scheme_id
        nodal = scheme["nodal_ministry"] if scheme else "Department of Agriculture"
        portal = scheme["official_portal_url"] if scheme else None

        app_no = f"AGRI-{payload.scheme_id[:4].upper()}-{datetime.date.today().strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}"
        today_str = datetime.date.today().isoformat()

        if not SessionLocal:
            return SchemeApplicationResponse(
                id=str(uuid.uuid4()),
                user_id=effective_user_id,
                scheme_id=payload.scheme_id,
                scheme_name=scheme_name,
                application_number=app_no,
                applied_date=today_str,
                status="UNDER_VERIFICATION",
                requested_subsidy_inr=payload.requested_subsidy_inr or 0.0,
                disbursed_amount_inr=0.0,
                pending_documents=None,
                nodal_department=nodal,
                official_portal=portal,
                notes=payload.notes
            )

        db = SessionLocal()
        try:
            record = SchemeApplication(
                id=str(uuid.uuid4()),
                user_id=effective_user_id,
                scheme_id=payload.scheme_id,
                scheme_name=scheme_name,
                application_number=app_no,
                applied_date=today_str,
                status="UNDER_VERIFICATION",
                beneficiary_name=payload.beneficiary_name,
                crop_name=payload.crop_name,
                plot_id=payload.plot_id,
                requested_subsidy_inr=payload.requested_subsidy_inr or 0.0,
                disbursed_amount_inr=0.0,
                pending_documents=None,
                nodal_department=nodal,
                official_portal=portal,
                notes=payload.notes
            )
            db.add(record)
            db.commit()
            db.refresh(record)

            return SchemeApplicationResponse(
                id=str(record.id),
                user_id=str(record.user_id),
                scheme_id=record.scheme_id,
                scheme_name=record.scheme_name,
                application_number=record.application_number,
                applied_date=record.applied_date,
                status=record.status,
                requested_subsidy_inr=float(record.requested_subsidy_inr or 0.0),
                disbursed_amount_inr=float(record.disbursed_amount_inr or 0.0),
                pending_documents=record.pending_documents,
                nodal_department=record.nodal_department,
                official_portal=record.official_portal,
                notes=record.notes
            )
        finally:
            db.close()


schemes_service = GovernmentSchemesService()
