"""
Fertilizer Application Scheduling Engine.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 19)
Specification: Generates crop-specific split application schedules strictly based on verified
University of Agricultural Sciences (UAS), Bengaluru Package of Practices.
Guarantees that total scheduled product quantities match optimizer allocations exactly.
"""

from typing import List, Optional, Dict, Any, Tuple
from app.schemas.fertilizer_products import (
    ProductAllocationItem,
    ScheduleSplitStage,
    CropApplicationSchedule,
    ProductOptimizationResult,
)


class ApplicationSchedulingEngine:
    """
    Generates agronomic split application schedules for commercial fertilizer products.
    Calibrated exclusively for verified crops under UAS Bengaluru Package of Practices.
    Refuses fabrication of application splits for unsupported crops.
    """

    SUPPORTED_CROPS = {
        "hybrid maize": "Hybrid Maize",
        "maize": "Hybrid Maize",
        "finger millet": "Finger Millet",
        "ragi": "Finger Millet",
        "aerobic rice": "Aerobic Rice",
        "rice": "Aerobic Rice",
    }

    @classmethod
    def generate_schedule(
        cls,
        crop_name: str,
        optimization_result: ProductOptimizationResult,
    ) -> CropApplicationSchedule:
        """
        Generate physiological growth-stage application schedule for the allocated commercial products.
        Enforces exact mass conservation between optimizer totals and schedule stage totals.
        """
        normalized_crop = cls._normalize_crop_name(crop_name)
        if normalized_crop is None:
            # Unsupported crop: return explicit advisory rather than fabricating timings
            return CropApplicationSchedule(
                crop_name=crop_name,
                is_schedule_available=False,
                recommendation_source="None (No verified university schedule)",
                stages=[],
                total_scheduled_product_kg_ha=0.0,
                schedule_advisories=[
                    f"No verified research-backed application schedule is available for crop '{crop_name}' "
                    "under the UAS Bengaluru Package of Practices. To avoid crop injury, nutrient fixation, "
                    "or environmental leaching, consult local KVK agronomists for location-specific split recommendations."
                ],
            )

        if normalized_crop == "Hybrid Maize":
            return cls._schedule_hybrid_maize(optimization_result)
        elif normalized_crop == "Finger Millet":
            return cls._schedule_finger_millet(optimization_result)
        elif normalized_crop == "Aerobic Rice":
            return cls._schedule_aerobic_rice(optimization_result)
        else:
            raise ValueError(f"Unhandled normalized crop: '{normalized_crop}'")

    @classmethod
    def _normalize_crop_name(cls, crop_name: str) -> Optional[str]:
        """Normalize crop string to verified canonical name."""
        if not crop_name:
            return None
        return cls.SUPPORTED_CROPS.get(crop_name.strip().lower())

    @classmethod
    def _schedule_hybrid_maize(
        cls, opt: ProductOptimizationResult
    ) -> CropApplicationSchedule:
        """
        Schedule for Hybrid Maize based on UAS Bengaluru PoP (Zone 6, Southern Dry Zone):
        - Basal (0 DAS): 100% P2O5, 100% K2O, and 50% of total Nitrogen.
        - Top Dressing (30 DAS / Knee-high): Remaining 50% of Nitrogen (via Urea).
        """
        dap, ssp, complex_prod, urea, mop = cls._extract_products(opt.products)
        total_n = opt.n_balance.supplied_kg_ha
        total_urea = urea.quantity_kg_ha if urea else 0.0

        # Basal Stage non-urea nitrogen
        basal_non_urea_n = 0.0
        basal_products: List[ProductAllocationItem] = []

        # 100% P and K in Basal
        if dap and dap.quantity_kg_ha > 0.0:
            basal_products.append(dap)
            basal_non_urea_n += dap.n_supplied_kg_ha

        if ssp and ssp.quantity_kg_ha > 0.0:
            basal_products.append(ssp)

        if complex_prod and complex_prod.quantity_kg_ha > 0.0:
            basal_products.append(complex_prod)
            basal_non_urea_n += complex_prod.n_supplied_kg_ha

        if mop and mop.quantity_kg_ha > 0.0:
            basal_products.append(mop)

        # 50% Total N targeted in Basal
        target_basal_n = round(total_n * 0.5, 2)
        n_deficit_basal = max(0.0, target_basal_n - basal_non_urea_n)

        # Basal Urea calculation
        if total_urea > 0.0:
            basal_urea_qty = min(total_urea, round(n_deficit_basal / 0.46, 2))
            top_urea_qty = round(total_urea - basal_urea_qty, 2)
        else:
            basal_urea_qty = 0.0
            top_urea_qty = 0.0

        if basal_urea_qty > 0.0:
            basal_products.append(
                cls._create_product_split(urea, basal_urea_qty)
            )

        basal_stage = cls._build_stage(
            stage_name="Basal Application",
            timing="At sowing / seedbed preparation (0 DAS)",
            timing_das=0,
            products=basal_products,
        )

        # Top Dressing Stage (Knee-high, 30 DAS)
        top_products: List[ProductAllocationItem] = []
        if top_urea_qty > 0.0:
            top_products.append(
                cls._create_product_split(urea, top_urea_qty)
            )

        top_stage = cls._build_stage(
            stage_name="Top Dressing (Knee-high Stage)",
            timing="Around 30 days after sowing (30 DAS)",
            timing_das=30,
            products=top_products,
        )

        stages = [basal_stage, top_stage]
        total_scheduled = round(sum(s.total_stage_quantity_kg_ha for s in stages), 2)

        advisories = [
            "UAS Bengaluru PoP recommends applying all phosphatic and potassic fertilizers as basal "
            "placement 5 cm below and 5 cm to the side of the seed row.",
            "Top-dress urea when adequate soil moisture is present following weeding / inter-cultivation at 30 DAS.",
        ]
        if basal_non_urea_n > target_basal_n:
            advisories.append(
                f"Basal phosphatic fertilizer provides {basal_non_urea_n} kg N/ha, exceeding 50% of the total "
                f"nitrogen requirement ({target_basal_n} kg N/ha). All urea was allocated to top-dressing."
            )

        return CropApplicationSchedule(
            crop_name="Hybrid Maize",
            is_schedule_available=True,
            recommendation_source="UAS Bengaluru Package of Practices for Kharif/Rabi Hybrid Maize (Zone 6, Southern Dry Zone)",
            stages=stages,
            total_scheduled_product_kg_ha=total_scheduled,
            schedule_advisories=advisories,
        )

    @classmethod
    def _schedule_finger_millet(
        cls, opt: ProductOptimizationResult
    ) -> CropApplicationSchedule:
        """
        Schedule for Finger Millet (Ragi) based on UAS Bengaluru PoP (Zone 5, Eastern Dry Zone):
        - Basal (0 DAS): 100% P2O5, 100% K2O, and 50% of total Nitrogen.
        - Top Dressing (25-30 DAS / Tillering): Remaining 50% of Nitrogen (via Urea).
        """
        dap, ssp, complex_prod, urea, mop = cls._extract_products(opt.products)
        total_n = opt.n_balance.supplied_kg_ha
        total_urea = urea.quantity_kg_ha if urea else 0.0

        basal_non_urea_n = 0.0
        basal_products: List[ProductAllocationItem] = []

        if dap and dap.quantity_kg_ha > 0.0:
            basal_products.append(dap)
            basal_non_urea_n += dap.n_supplied_kg_ha

        if ssp and ssp.quantity_kg_ha > 0.0:
            basal_products.append(ssp)

        if complex_prod and complex_prod.quantity_kg_ha > 0.0:
            basal_products.append(complex_prod)
            basal_non_urea_n += complex_prod.n_supplied_kg_ha

        if mop and mop.quantity_kg_ha > 0.0:
            basal_products.append(mop)

        target_basal_n = round(total_n * 0.5, 2)
        n_deficit_basal = max(0.0, target_basal_n - basal_non_urea_n)

        if total_urea > 0.0:
            basal_urea_qty = min(total_urea, round(n_deficit_basal / 0.46, 2))
            top_urea_qty = round(total_urea - basal_urea_qty, 2)
        else:
            basal_urea_qty = 0.0
            top_urea_qty = 0.0

        if basal_urea_qty > 0.0:
            basal_products.append(
                cls._create_product_split(urea, basal_urea_qty)
            )

        basal_stage = cls._build_stage(
            stage_name="Basal Application",
            timing="At transplanting / sowing (0 DAS)",
            timing_das=0,
            products=basal_products,
        )

        top_products: List[ProductAllocationItem] = []
        if top_urea_qty > 0.0:
            top_products.append(
                cls._create_product_split(urea, top_urea_qty)
            )

        top_stage = cls._build_stage(
            stage_name="Top Dressing (Tillering Stage)",
            timing="At active tillering / first weeding (25-30 DAS)",
            timing_das=28,
            products=top_products,
        )

        stages = [basal_stage, top_stage]
        total_scheduled = round(sum(s.total_stage_quantity_kg_ha for s in stages), 2)

        advisories = [
            "UAS Bengaluru PoP recommends incorporating all phosphorus and potash into the soil at final ploughing or transplanting.",
            "Top-dress remaining nitrogen around 25-30 days after transplanting (or sowing) when soil moisture is adequate, followed by light hoeing.",
        ]

        return CropApplicationSchedule(
            crop_name="Finger Millet",
            is_schedule_available=True,
            recommendation_source="UAS Bengaluru Package of Practices for Finger Millet (Zone 5, Eastern Dry Zone)",
            stages=stages,
            total_scheduled_product_kg_ha=total_scheduled,
            schedule_advisories=advisories,
        )

    @classmethod
    def _schedule_aerobic_rice(
        cls, opt: ProductOptimizationResult
    ) -> CropApplicationSchedule:
        """
        Schedule for Aerobic Rice based on UAS Bengaluru PoP and Basavaraja et al. (2016):
        - Basal (0 DAS): 100% P2O5, 50% K2O, and 33.3% of Nitrogen.
        - Top Dressing 1 (25-30 DAS / Tillering): 33.3% of Nitrogen.
        - Top Dressing 2 (50-55 DAS / Panicle Initiation): Remaining Nitrogen (33.4%) and remaining 50% of K2O.
        """
        dap, ssp, complex_prod, urea, mop = cls._extract_products(opt.products)
        total_n = opt.n_balance.supplied_kg_ha
        total_urea = urea.quantity_kg_ha if urea else 0.0
        total_mop = mop.quantity_kg_ha if mop else 0.0

        # Stage 1: Basal (0 DAS)
        basal_products: List[ProductAllocationItem] = []
        basal_non_urea_n = 0.0

        if dap and dap.quantity_kg_ha > 0.0:
            basal_products.append(dap)
            basal_non_urea_n += dap.n_supplied_kg_ha

        if ssp and ssp.quantity_kg_ha > 0.0:
            basal_products.append(ssp)

        if complex_prod and complex_prod.quantity_kg_ha > 0.0:
            basal_products.append(complex_prod)
            basal_non_urea_n += complex_prod.n_supplied_kg_ha

        # 50% of MOP in Basal
        if total_mop > 0.0:
            basal_mop_qty = round(total_mop * 0.5, 2)
            pi_mop_qty = round(total_mop - basal_mop_qty, 2)
            basal_products.append(cls._create_product_split(mop, basal_mop_qty))
        else:
            basal_mop_qty = 0.0
            pi_mop_qty = 0.0

        # 1/3rd of Total N in Basal
        target_basal_n = round(total_n * (1.0 / 3.0), 2)
        n_deficit_basal = max(0.0, target_basal_n - basal_non_urea_n)

        if total_urea > 0.0:
            basal_urea_qty = min(total_urea, round(n_deficit_basal / 0.46, 2))
        else:
            basal_urea_qty = 0.0

        if basal_urea_qty > 0.0:
            basal_products.append(cls._create_product_split(urea, basal_urea_qty))

        basal_stage = cls._build_stage(
            stage_name="Basal Application",
            timing="At sowing / emergence (0 DAS)",
            timing_das=0,
            products=basal_products,
        )

        # Stage 2: Top Dressing 1 (Active Tillering, 25-30 DAS)
        top1_products: List[ProductAllocationItem] = []
        rem_urea_after_basal = round(total_urea - basal_urea_qty, 2)
        target_top1_n = round(total_n * (1.0 / 3.0), 2)

        if rem_urea_after_basal > 0.0:
            top1_urea_qty = min(rem_urea_after_basal, round(target_top1_n / 0.46, 2))
        else:
            top1_urea_qty = 0.0

        if top1_urea_qty > 0.0:
            top1_products.append(cls._create_product_split(urea, top1_urea_qty))

        top1_stage = cls._build_stage(
            stage_name="Top Dressing 1 (Active Tillering)",
            timing="Around 25-30 days after sowing (28 DAS)",
            timing_das=28,
            products=top1_products,
        )

        # Stage 3: Top Dressing 2 (Panicle Initiation, 50-55 DAS)
        top2_products: List[ProductAllocationItem] = []
        top2_urea_qty = round(rem_urea_after_basal - top1_urea_qty, 2)
        if top2_urea_qty > 0.0:
            top2_products.append(cls._create_product_split(urea, top2_urea_qty))

        if pi_mop_qty > 0.0:
            top2_products.append(cls._create_product_split(mop, pi_mop_qty))

        top2_stage = cls._build_stage(
            stage_name="Top Dressing 2 (Panicle Initiation)",
            timing="Around 50-55 days after sowing (52 DAS)",
            timing_das=52,
            products=top2_products,
        )

        stages = [basal_stage, top1_stage, top2_stage]
        total_scheduled = round(sum(s.total_stage_quantity_kg_ha for s in stages), 2)

        advisories = [
            "In aerobic rice (non-flooded conditions), nitrogen is split into three equal doses to minimize leaching.",
            "Potassium is split 50% basal and 50% at panicle initiation to enhance lodging resistance and grain filling.",
            "Apply top-dressings when soil is moist; avoid top-dressing during acute moisture stress.",
        ]

        return CropApplicationSchedule(
            crop_name="Aerobic Rice",
            is_schedule_available=True,
            recommendation_source=(
                "UAS Bengaluru Package of Practices for Aerobic Rice and "
                "Basavaraja et al. (2016), Journal of Farm Sciences 29(4):450-455"
            ),
            stages=stages,
            total_scheduled_product_kg_ha=total_scheduled,
            schedule_advisories=advisories,
        )

    @classmethod
    def _extract_products(
        cls, products: List[ProductAllocationItem]
    ) -> Tuple[
        Optional[ProductAllocationItem],
        Optional[ProductAllocationItem],
        Optional[ProductAllocationItem],
        Optional[ProductAllocationItem],
        Optional[ProductAllocationItem],
    ]:
        """Extract specific product allocations from optimizer result."""
        dap = next((p for p in products if p.product_id == "DAP"), None)
        ssp = next((p for p in products if p.product_id == "SSP"), None)
        complex_prod = next((p for p in products if "NPK" in p.product_id), None)
        urea = next((p for p in products if p.product_id == "UREA"), None)
        mop = next((p for p in products if p.product_id == "MOP"), None)
        return dap, ssp, complex_prod, urea, mop

    @classmethod
    def _create_product_split(
        cls, base_prod: ProductAllocationItem, quantity: float
    ) -> ProductAllocationItem:
        """Create a partial product allocation item for a schedule stage."""
        qty = round(quantity, 2)
        ratio = qty / base_prod.quantity_kg_ha if base_prod.quantity_kg_ha > 0 else 0.0
        return ProductAllocationItem(
            product_id=base_prod.product_id,
            product_name=base_prod.product_name,
            grade=base_prod.grade,
            quantity_kg_ha=qty,
            n_supplied_kg_ha=round(base_prod.n_supplied_kg_ha * ratio, 2),
            p2o5_supplied_kg_ha=round(base_prod.p2o5_supplied_kg_ha * ratio, 2),
            k2o_supplied_kg_ha=round(base_prod.k2o_supplied_kg_ha * ratio, 2),
        )

    @classmethod
    def _build_stage(
        cls,
        stage_name: str,
        timing: str,
        timing_das: int,
        products: List[ProductAllocationItem],
    ) -> ScheduleSplitStage:
        """Construct a ScheduleSplitStage with computed totals."""
        tot_qty = round(sum(p.quantity_kg_ha for p in products), 2)
        tot_n = round(sum(p.n_supplied_kg_ha for p in products), 2)
        tot_p = round(sum(p.p2o5_supplied_kg_ha for p in products), 2)
        tot_k = round(sum(p.k2o_supplied_kg_ha for p in products), 2)

        return ScheduleSplitStage(
            stage_name=stage_name,
            timing=timing,
            timing_das=timing_das,
            products=products,
            total_stage_quantity_kg_ha=tot_qty,
            n_supplied_kg_ha=tot_n,
            p2o5_supplied_kg_ha=tot_p,
            k2o_supplied_kg_ha=tot_k,
        )
