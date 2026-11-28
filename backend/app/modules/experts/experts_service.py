"""
Agricultural Expert Consultation Service.
Provides verified scientist/agronomist directory, problem-to-specialist matching,
real-time slot availability checking, booking, and multi-tenant consultation tracking.
"""

import uuid
import datetime
import logging
from typing import List, Dict, Any, Optional

from app.database.connection import SessionLocal
from app.database.models.schemes_and_experts import ExpertConsultation
from app.schemas.experts import (
    AgriculturalExpertResponse,
    ExpertAvailabilityResponse,
    ExpertConsultationCreate,
    ExpertConsultationResponse
)

logger = logging.getLogger("agrimind.experts")

VERIFIED_EXPERTS: List[Dict[str, Any]] = [
    {
        "expert_id": "exp-shivananda",
        "name": "Dr. C. R. Shivananda",
        "title": "Principal Scientist (Plant Pathology), Ph.D.",
        "specialization": "Plant Pathology & Vegetable Disease Management",
        "institution": "ICAR - Indian Institute of Horticultural Research (IIHR), Bengaluru",
        "crops_handled": ["Tomato", "Chilli", "Brinjal", "Capsicum", "Potato", "Vegetables"],
        "location_district": "Bengaluru",
        "location_state": "Karnataka",
        "experience_years": 18,
        "languages_spoken": ["Kannada", "English", "Hindi"],
        "consultation_methods": ["VIDEO_CALL", "AUDIO_CALL", "CHAT"],
        "fee_inr": 0.0,  # Free Public Agricultural Research Advisory
        "available_days": ["Monday", "Wednesday", "Friday"],
        "available_time_slots": [
            "10:00 AM - 11:00 AM",
            "11:30 AM - 12:30 PM",
            "02:30 PM - 03:30 PM",
            "04:00 PM - 05:00 PM"
        ],
        "rating": 4.9,
        "total_consultations": 412,
        "bio": "Leading authority on Solanaceous viral diseases including Tomato Leaf Curl Virus (ToLCV), bacterial wilt, early/late blight, and integrated biological disease suppression."
    },
    {
        "expert_id": "exp-manjunath",
        "name": "Dr. Manjunath Gowda",
        "title": "Professor of Agronomy & Soil Fertility, Ph.D.",
        "specialization": "Soil Science, Plant Nutrition & Dryland Agronomy",
        "institution": "University of Agricultural Sciences (UAS), Gandhi Krishi Vigyana Kendra (GKVK), Bengaluru",
        "crops_handled": ["Maize", "Ragi", "Finger Millet", "Paddy", "Pulses", "Groundnut"],
        "location_district": "Bengaluru Rural",
        "location_state": "Karnataka",
        "experience_years": 22,
        "languages_spoken": ["Kannada", "English"],
        "consultation_methods": ["VIDEO_CALL", "AUDIO_CALL"],
        "fee_inr": 0.0,
        "available_days": ["Tuesday", "Thursday", "Saturday"],
        "available_time_slots": [
            "09:30 AM - 10:30 AM",
            "11:00 AM - 12:00 PM",
            "03:00 PM - 04:00 PM"
        ],
        "rating": 4.8,
        "total_consultations": 580,
        "bio": "Specializes in Soil Health Card interpretations, balanced N-P-K fertilizer split schedules, micronutrient deficiency correction, and millets package of practices."
    },
    {
        "expert_id": "exp-sneha",
        "name": "Dr. Sneha Patil",
        "title": "Senior Scientist (Entomology), M.Sc. (Agri)",
        "specialization": "Agricultural Entomology, Integrated Pest Management (IPM) & Bio-Pesticides",

        "institution": "Krishi Vigyan Kendra (KVK), V.C. Farm, Mandya",
        "crops_handled": ["Maize", "Sugarcane", "Tomato", "Paddy", "Cotton", "Chilli"],
        "location_district": "Mandya",
        "location_state": "Karnataka",
        "experience_years": 14,
        "languages_spoken": ["Kannada", "Hindi", "English"],
        "consultation_methods": ["VIDEO_CALL", "AUDIO_CALL", "IN_PERSON"],
        "fee_inr": 0.0,
        "available_days": ["Monday", "Tuesday", "Thursday", "Friday"],
        "available_time_slots": [
            "10:00 AM - 11:00 AM",
            "02:00 PM - 03:00 PM",
            "03:30 PM - 04:30 PM"
        ],
        "rating": 4.9,
        "total_consultations": 325,
        "bio": "Expert on Fall Armyworm (FAW) management in maize, whitefly vectors, biological predators, pheromone trapping, and botanical neem-based insecticidal protocols."
    },
    {
        "expert_id": "exp-anand",
        "name": "Er. Anand Kumar",
        "title": "Agricultural Engineer (Irrigation & Water Resources), M.Tech.",
        "specialization": "Micro-Irrigation, Drip System Design & Fertigation",
        "institution": "Water Management & Land Reclamation Advisory Cell, Mysuru",
        "crops_handled": ["Tomato", "Grapes", "Banana", "Arecanut", "Paddy", "Vegetables"],
        "location_district": "Mysuru",
        "location_state": "Karnataka",
        "experience_years": 16,
        "languages_spoken": ["Kannada", "English", "Telugu", "Hindi"],
        "consultation_methods": ["VIDEO_CALL", "AUDIO_CALL"],
        "fee_inr": 200.0,  # Certified Irrigation Consultant
        "available_days": ["Monday", "Wednesday", "Saturday"],
        "available_time_slots": [
            "11:00 AM - 12:00 PM",
            "02:00 PM - 03:00 PM",
            "05:00 PM - 06:00 PM"
        ],
        "rating": 4.7,
        "total_consultations": 190,
        "bio": "Specialist in precision drip emitter selection, lateral pipe sizing, acid flushing for salt clogging, venturi fertigation dosing, and farm pond gravity irrigation design."
    },
    {
        "expert_id": "exp-kavitha",
        "name": "Smt. Kavitha Reddy",
        "title": "Organic Agriculture Advisor & Lead Auditor (PGS-India)",
        "specialization": "Organic Farming, Natural Input Formulations & Certification",
        "institution": "Jaivik Krishik Society & Karnataka State Organic Farming Association",
        "crops_handled": ["Ragi", "Millets", "Pulses", "Tomato", "Turmeric", "Horticulture"],
        "location_district": "Dharwad",
        "location_state": "Karnataka",
        "experience_years": 12,
        "languages_spoken": ["Kannada", "Telugu", "English"],
        "consultation_methods": ["VIDEO_CALL", "AUDIO_CALL", "CHAT"],
        "fee_inr": 150.0,  # Community Agronomist
        "available_days": ["Wednesday", "Thursday", "Friday", "Saturday"],
        "available_time_slots": [
            "10:30 AM - 11:30 AM",
            "01:30 PM - 02:30 PM",
            "04:00 PM - 05:00 PM"
        ],
        "rating": 4.8,
        "total_consultations": 240,
        "bio": "Guides conversion from chemical to zero-budget natural farming (ZBNF), preparation of Jeevamrutha/Beejamrutha, compost microbial inoculation, and PGS certification audits."
    }
]


class ExpertConsultationService:
    """Core service for finding experts and managing consultations."""

    def __init__(self):
        self.experts = VERIFIED_EXPERTS

    def search_experts(
        self,
        query: Optional[str] = None,
        specialization: Optional[str] = None,
        crop: Optional[str] = None,
        location: Optional[str] = None,
        language: Optional[str] = None,
        search: Optional[str] = None,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """Searches expert directory based on query, crop, specialization, or location."""
        results = []
        effective_query = search or query or kwargs.get("search")
        q_lower = effective_query.lower().strip() if effective_query else ""

        s_lower = specialization.lower().strip() if specialization else ""
        c_lower = crop.lower().strip() if crop else ""
        l_lower = location.lower().strip() if location else ""
        lang_lower = language.lower().strip() if language else ""

        for exp in self.experts:
            # Specialization filter
            if s_lower:
                spec_blob = f"{exp['specialization']} {exp['title']} {exp['bio']}".lower()
                matched_spec = s_lower in spec_blob
                if any(w in s_lower for w in ["entomology", "pest", "insect"]):
                    if any(w in spec_blob for w in ["entomology", "pest", "insect", "ipm"]):
                        matched_spec = True
                elif any(w in s_lower for w in ["pathology", "disease"]):
                    if any(w in spec_blob for w in ["pathology", "disease"]):
                        matched_spec = True
                elif any(w in s_lower for w in ["soil", "agronomy", "nutrient", "fertility"]):
                    if any(w in spec_blob for w in ["soil", "agronomy", "nutrient"]):
                        matched_spec = True
                elif any(w in s_lower for w in ["irrigation", "water"]):
                    if any(w in spec_blob for w in ["irrigation", "water", "drip"]):
                        matched_spec = True
                elif any(w in s_lower for w in ["organic"]):
                    if any(w in spec_blob for w in ["organic"]):
                        matched_spec = True
                if not matched_spec:
                    continue


            # Crop filter
            if c_lower:
                if not any(c_lower in cr.lower() for cr in exp["crops_handled"]):
                    continue

            # Location filter (district or state)
            if l_lower:
                loc_blob = f"{exp['location_district']} {exp['location_state']}".lower()
                if l_lower not in loc_blob:
                    continue

            # Language filter
            if lang_lower:
                if not any(lang_lower in lg.lower() for lg in exp["languages_spoken"]):
                    continue

            # Text query match across name, title, bio, and specialization
            if q_lower:
                text_blob = f"{exp['name']} {exp['title']} {exp['specialization']} {exp['institution']} {' '.join(exp['crops_handled'])} {exp['bio']} {exp['location_district']}".lower()
                # Semantic keywords
                matched = False
                if any(k in q_lower for k in ["disease", "pathology", "wilt", "curl", "blight", "fungus", "virus"]):
                    if "pathology" in text_blob or "disease" in text_blob:
                        matched = True
                if any(k in q_lower for k in ["pest", "entomology", "borer", "armyworm", "aphid", "spray", "insect"]):
                    if "entomology" in text_blob or "pest" in text_blob:
                        matched = True
                if any(k in q_lower for k in ["soil", "fertilizer", "nutrition", "npk", "fertility", "agronomy"]):
                    if "soil" in text_blob or "agronomy" in text_blob or "nutrition" in text_blob:
                        matched = True
                if any(k in q_lower for k in ["irrigation", "drip", "sprinkler", "water", "fertigation"]):
                    if "irrigation" in text_blob or "water" in text_blob or "drip" in text_blob:
                        matched = True
                if any(k in q_lower for k in ["organic", "natural", "pgs", "certification", "biofertilizer"]):
                    if "organic" in text_blob or "natural" in text_blob:
                        matched = True

                tokens = [t for t in q_lower.split() if len(t) > 2]
                if not matched and tokens:
                    matched = any(t in text_blob for t in tokens)

                if not matched:
                    continue

            results.append(exp)

        return results

    def get_expert_by_id(self, expert_id_or_name: str) -> Optional[Dict[str, Any]]:
        """Finds an expert by ID or name."""
        needle = expert_id_or_name.lower().strip()
        for exp in self.experts:
            if exp["expert_id"].lower() == needle or needle in exp["name"].lower():
                return exp
        return None

    def check_availability(
        self,
        expert_id_or_name: Optional[str] = None,
        target_date: Optional[str] = None,
        expert_id: Optional[str] = None,
        date_str: Optional[str] = None,
        **kwargs
    ) -> ExpertAvailabilityResponse:
        """
        Retrieves live availability for an expert on a specific date,
        subtracting already booked slots from the database.
        """
        eff_id = expert_id or expert_id_or_name or kwargs.get("expert_id") or ""
        eff_date = date_str or target_date or kwargs.get("date")
        exp = self.get_expert_by_id(eff_id)
        if not exp:
            raise ValueError(f"Expert '{eff_id}' not found.")

        # Default to tomorrow if date omitted
        if not eff_date:
            date_obj = datetime.date.today() + datetime.timedelta(days=1)
            target_date_str = date_obj.isoformat()
        else:
            target_date_str = eff_date
            try:
                date_obj = datetime.date.fromisoformat(eff_date)
            except ValueError:
                date_obj = datetime.date.today() + datetime.timedelta(days=1)
                target_date_str = date_obj.isoformat()

        day_name = date_obj.strftime("%A")
        is_working_day = day_name in exp["available_days"]


        if not is_working_day:
            return ExpertAvailabilityResponse(
                expert_id=exp["expert_id"],
                expert_name=exp["name"],
                date=target_date_str,
                is_available_on_day=False,
                available_slots=[],
                booked_slots=[]
            )

        # Check existing confirmed bookings in DB
        booked: List[str] = []
        if SessionLocal:
            db = SessionLocal()
            try:
                existing = (
                    db.query(ExpertConsultation)
                    .filter(
                        ExpertConsultation.expert_id == exp["expert_id"],
                        ExpertConsultation.scheduled_date == target_date_str,
                        ExpertConsultation.status == "CONFIRMED"
                    )
                    .all()
                )
                booked = [b.time_slot for b in existing]
            finally:
                db.close()

        open_slots = [slot for slot in exp["available_time_slots"] if slot not in booked]

        return ExpertAvailabilityResponse(
            expert_id=exp["expert_id"],
            expert_name=exp["name"],
            date=target_date_str,
            is_available_on_day=len(open_slots) > 0,
            available_slots=open_slots,
            booked_slots=booked
        )

    # Alias for compatibility
    get_expert_availability = check_availability

    def recommend_experts_for_problem(
        self,
        problem_description: Optional[str] = None,
        crop_name: Optional[str] = None,
        location: Optional[str] = None,
        crop: Optional[str] = None,
        symptom_keywords: Optional[List[str]] = None,
        **kwargs
    ) -> List[Dict[str, Any]]:
        """
        Analyzes farmer problem description and returns recommended specialists
        with clear rationales for why each expert was matched.
        """
        effective_crop = crop or crop_name or kwargs.get("crop")
        effective_desc = problem_description or (", ".join(symptom_keywords) if symptom_keywords else "") or ""
        p_lower = effective_desc.lower()
        matched_category = "General Agriculture"
        matched_experts: List[Dict[str, Any]] = []

        # 1. Disease / Pathology
        if any(w in p_lower for w in ["curl", "leaf curl", "wilt", "blight", "yellowing", "fungus", "rot", "canker", "virus"]):
            matched_category = "Crop Disease & Plant Pathology"
            candidates = self.search_experts(specialization="Plant Pathology", crop=effective_crop, location=location)
            for c in candidates:
                item = dict(c)
                item["match_rationale"] = f"Specialist in plant pathology and viral/fungal diseases affecting {effective_crop or 'vegetables'}. Well-versed in field diagnostics and safe curative sprays."
                matched_experts.append(item)

        # 2. Pest / Entomology
        if any(w in p_lower for w in ["pest", "worm", "borer", "armyworm", "aphid", "thrips", "whitefly", "caterpillar", "chewing", "holes in leaf"]):
            matched_category = "Entomology & Pest Management"
            candidates = self.search_experts(specialization="Entomology", crop=effective_crop, location=location)
            for c in candidates:
                item = dict(c)
                item["match_rationale"] = f"Expert in insect pest cycles, trap placement, and integrated bio-pesticide controls for {effective_crop or 'crops'}."
                matched_experts.append(item)

        # 3. Soil / Nutrient / Fertilizer
        if any(w in p_lower for w in ["soil", "fertilizer", "urea", "dap", "nutrient", "deficiency", "stunted", "npk", "salinity"]):
            matched_category = "Soil Science & Crop Nutrition"
            candidates = self.search_experts(specialization="Soil Science", crop=effective_crop, location=location)
            for c in candidates:
                item = dict(c)
                item["match_rationale"] = f"Agronomist specialized in soil nutrient balancing, split dose optimization, and deficiency symptom remediation."
                matched_experts.append(item)

        # 4. Irrigation / Water
        if any(w in p_lower for w in ["irrigation", "drip", "sprinkler", "water", "clogging", "dry", "moisture", "borewell"]):
            matched_category = "Micro-Irrigation & Water Engineering"
            candidates = self.search_experts(specialization="Irrigation", crop=effective_crop, location=location)
            for c in candidates:
                item = dict(c)
                item["match_rationale"] = "Agricultural engineer specializing in drip line pressure management, emitter flushing, and water budgeting."
                matched_experts.append(item)

        # 5. Organic Farming
        if any(w in p_lower for w in ["organic", "natural", "chemical free", "biofertilizer", "compost", "jeevamrutha"]):
            matched_category = "Organic Agriculture"
            candidates = self.search_experts(specialization="Organic", crop=effective_crop, location=location)
            for c in candidates:
                item = dict(c)
                item["match_rationale"] = "Certified organic lead advisor assisting with natural input preparations, bio-fungicides, and PGS certification."
                matched_experts.append(item)

        # Fallback if no specific keyword matched
        if not matched_experts:
            for exp in self.experts[:2]:
                item = dict(exp)
                item["match_rationale"] = f"Senior agricultural scientist at {exp['institution']} available for general crop guidance."
                matched_experts.append(item)

        return matched_experts

    # Alias for compatibility
    recommend_specialist_for_problem = recommend_experts_for_problem


    # -------------------------------------------------------------------------
    # Consultation Booking & Multi-Tenant Management
    # -------------------------------------------------------------------------
    def book_consultation(
        self,
        user_id: str,
        payload: ExpertConsultationCreate
    ) -> ExpertConsultationResponse:
        """
        Creates an expert consultation booking after checking real availability.
        Enforces user isolation.
        """
        effective_user_id = user_id or "default-farmer"
        exp = self.get_expert_by_id(payload.expert_id)
        if not exp:
            raise ValueError(f"Expert '{payload.expert_id}' not found.")

        # Verify availability
        avail = self.check_availability(exp["expert_id"], payload.scheduled_date)
        if not avail.is_available_on_day or payload.time_slot not in avail.available_slots:
            raise ValueError(
                f"Time slot '{payload.time_slot}' on {payload.scheduled_date} is no longer available with {exp['name']}. "
                f"Available slots: {', '.join(avail.available_slots) or 'None'}"
            )

        consult_id = str(uuid.uuid4())
        meeting_link = f"https://meet.agrimind.ai/consult/{consult_id[:8]}" if payload.consultation_type != "IN_PERSON" else f"{exp['institution']}, Room 104"
        contact_num = "1800-180-1551 (Helpline Desk)"

        if not SessionLocal:
            return ExpertConsultationResponse(
                id=consult_id,
                user_id=effective_user_id,
                expert_id=exp["expert_id"],
                expert_name=exp["name"],
                specialization=exp["specialization"],
                scheduled_date=payload.scheduled_date,
                time_slot=payload.time_slot,
                consultation_type=payload.consultation_type or "VIDEO_CALL",
                topic=payload.topic,
                crop_name=payload.crop_name,
                problem_description=payload.problem_description,
                status="CONFIRMED",
                meeting_link_or_venue=meeting_link,
                contact_number=contact_num,
                fee_inr=exp["fee_inr"]
            )

        db = SessionLocal()
        try:
            record = ExpertConsultation(
                id=consult_id,
                user_id=effective_user_id,
                expert_id=exp["expert_id"],
                expert_name=exp["name"],
                specialization=exp["specialization"],
                institution=exp["institution"],
                scheduled_date=payload.scheduled_date,
                time_slot=payload.time_slot,
                consultation_type=payload.consultation_type or "VIDEO_CALL",
                topic=payload.topic,
                crop_name=payload.crop_name,
                problem_description=payload.problem_description,
                status="CONFIRMED",
                meeting_link_or_venue=meeting_link,
                contact_number=contact_num,
                fee_inr=exp["fee_inr"]
            )
            db.add(record)
            db.commit()
            db.refresh(record)

            return ExpertConsultationResponse(
                id=str(record.id),
                user_id=str(record.user_id),
                expert_id=record.expert_id,
                expert_name=record.expert_name,
                specialization=record.specialization,
                scheduled_date=record.scheduled_date,
                time_slot=record.time_slot,
                consultation_type=record.consultation_type,
                topic=record.topic,
                crop_name=record.crop_name,
                problem_description=record.problem_description,
                status=record.status,
                meeting_link_or_venue=record.meeting_link_or_venue,
                contact_number=record.contact_number,
                fee_inr=record.fee_inr
            )
        finally:
            db.close()

    def cancel_consultation(
        self,
        user_id: str,
        consultation_id: str,
        reason: Optional[str] = "Cancelled by farmer"
    ) -> ExpertConsultationResponse:
        """
        Cancels a scheduled consultation. Strictly enforces user ownership.
        """
        effective_user_id = user_id or "default-farmer"
        if not SessionLocal:
            raise ValueError("Database unavailable.")

        db = SessionLocal()
        try:
            record = (
                db.query(ExpertConsultation)
                .filter(
                    ExpertConsultation.id == consultation_id,
                    ExpertConsultation.user_id == effective_user_id
                )
                .first()
            )
            if not record:
                raise PermissionError(f"Consultation '{consultation_id}' not found or unauthorized for this user.")

            if record.status == "CANCELLED":
                raise ValueError("Consultation is already cancelled.")

            record.status = "CANCELLED"
            record.cancellation_reason = reason
            db.commit()
            db.refresh(record)

            return ExpertConsultationResponse(
                id=str(record.id),
                user_id=str(record.user_id),
                expert_id=record.expert_id,
                expert_name=record.expert_name,
                specialization=record.specialization,
                scheduled_date=record.scheduled_date,
                time_slot=record.time_slot,
                consultation_type=record.consultation_type,
                topic=record.topic,
                crop_name=record.crop_name,
                problem_description=record.problem_description,
                status=record.status,
                cancellation_reason=record.cancellation_reason,
                meeting_link_or_venue=record.meeting_link_or_venue,
                contact_number=record.contact_number,
                fee_inr=record.fee_inr
            )
        finally:
            db.close()

    def get_farmer_consultations(
        self,
        user_id: str,
        status: Optional[str] = None
    ) -> List[ExpertConsultationResponse]:
        """Retrieves authenticated farmer's scheduled consultations."""
        effective_user_id = user_id or "default-farmer"
        if not SessionLocal:
            return []

        db = SessionLocal()
        try:
            query = db.query(ExpertConsultation).filter(ExpertConsultation.user_id == effective_user_id)
            if status:
                query = query.filter(ExpertConsultation.status == status.upper())

            records = query.order_by(ExpertConsultation.created_at.desc()).all()
            return [
                ExpertConsultationResponse(
                    id=str(r.id),
                    user_id=str(r.user_id),
                    expert_id=r.expert_id,
                    expert_name=r.expert_name,
                    specialization=r.specialization,
                    scheduled_date=r.scheduled_date,
                    time_slot=r.time_slot,
                    consultation_type=r.consultation_type,
                    topic=r.topic,
                    crop_name=r.crop_name,
                    problem_description=r.problem_description,
                    status=r.status,
                    cancellation_reason=r.cancellation_reason,
                    meeting_link_or_venue=r.meeting_link_or_venue,
                    contact_number=r.contact_number,
                    fee_inr=float(r.fee_inr or 0.0)
                )
                for r in records
            ]
        finally:
            db.close()


experts_service = ExpertConsultationService()
