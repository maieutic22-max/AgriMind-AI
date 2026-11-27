"""
Unit and Integration Tests for Commercial Fertilizer Product Optimizer and Application Scheduling.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 19)
Specification: Tests product registry integrity, FCO 1985 statutory grades, DAP nitrogen credit offsets,
straight/complex optimization strategies, mass balance preservation, zero-dose safety, and
crop-specific application split conservation under UAS Bengaluru Package of Practices.
"""

import pytest
from app.schemas.fertilizer import (
    FertilizerNutrientRequest,
    FertilizerNutrientResponse,
    PhosphorusMethod,
    NitrogenMethod,
    PotassiumMethod,
    NutrientDispositionStatus,
)
from app.schemas.fertilizer_products import (
    FertilizerStrategy,
    FertilizerProductGrade,
    ProductAllocationItem,
    ProductOptimizationResult,
    CropApplicationSchedule,
)
from app.modules.fertilizer_engine.service import FertilizerNutrientEngine
from app.modules.fertilizer_engine.product_registry import FertilizerProductRegistry
from app.modules.fertilizer_engine.product_optimizer import CommercialProductOptimizer
from app.modules.fertilizer_engine.application_schedule import ApplicationSchedulingEngine


@pytest.fixture
def stcr_engine() -> FertilizerNutrientEngine:
    return FertilizerNutrientEngine.get_instance()


# ===========================================================================
# 1. PRODUCT REGISTRY & STATUTORY GRADE TESTS
# ===========================================================================

class TestFertilizerProductRegistry:
    def test_registry_contains_mandatory_products(self):
        products = FertilizerProductRegistry.list_product_ids()
        expected_mandatory = {"UREA", "DAP", "MOP", "SSP"}
        assert expected_mandatory.issubset(set(products))

    def test_urea_statutory_grade(self):
        urea = FertilizerProductRegistry.get_product("UREA")
        assert urea is not None
        assert urea.n_pct == 46.0
        assert urea.p2o5_pct == 0.0
        assert urea.k2o_pct == 0.0
        assert "46:0:0" in urea.grade

    def test_dap_statutory_grade(self):
        dap = FertilizerProductRegistry.get_product("DAP")
        assert dap is not None
        assert dap.n_pct == 18.0
        assert dap.p2o5_pct == 46.0
        assert dap.k2o_pct == 0.0
        assert "18:46:0" in dap.grade

    def test_mop_statutory_grade(self):
        mop = FertilizerProductRegistry.get_product("MOP")
        assert mop is not None
        assert mop.n_pct == 0.0
        assert mop.p2o5_pct == 0.0
        assert mop.k2o_pct == 60.0
        assert "0:0:60" in mop.grade

    def test_ssp_statutory_grade(self):
        ssp = FertilizerProductRegistry.get_product("SSP")
        assert ssp is not None
        assert ssp.n_pct == 0.0
        assert ssp.p2o5_pct == 16.0
        assert ssp.k2o_pct == 0.0
        assert "0:16:0" in ssp.grade

    def test_verified_npk_complexes_exist(self):
        complexes = ["NPK_10_26_26", "NPK_12_32_16", "NPK_20_20_0_13", "NPK_17_17_17", "NPK_14_35_14"]
        for cid in complexes:
            prod = FertilizerProductRegistry.get_product(cid)
            assert prod is not None
            assert prod.fco_standard.startswith("FCO 1985")

    def test_case_insensitive_lookup(self):
        assert FertilizerProductRegistry.get_product("urea") is not None
        assert FertilizerProductRegistry.get_product("Dap") is not None
        assert FertilizerProductRegistry.get_product("mOp") is not None

    def test_invalid_product_returns_none(self):
        assert FertilizerProductRegistry.get_product("MAGIC_FERTILIZER_999") is None


# ===========================================================================
# 2. COMMERCIAL PRODUCT OPTIMIZER TESTS
# ===========================================================================

class TestCommercialProductOptimizer:
    def test_dap_urea_mop_standard_calculation(self):
        """
        Target: 100 kg N, 50 kg P2O5, 60 kg K2O.
        1. DAP (18:46:0) for 50 kg P2O5:
           DAP qty = 50 / 0.46 = 108.70 kg/ha
           P from DAP = 108.70 * 0.46 = 50.00 kg/ha
           N from DAP = 108.70 * 0.18 = 19.57 kg/ha
        2. Remaining N: 100 - 19.57 = 80.43 kg/ha
           Urea qty = 80.43 / 0.46 = 174.85 kg/ha
           N from Urea = 174.85 * 0.46 = 80.43 kg/ha
           Total N supplied = 19.57 + 80.43 = 100.00 kg/ha
        3. MOP (0:0:60) for 60 kg K2O:
           MOP qty = 60 / 0.60 = 100.00 kg/ha
           K from MOP = 60.00 kg/ha
        """
        res = CommercialProductOptimizer.optimize(
            target_n_kg_ha=100.0,
            target_p2o5_kg_ha=50.0,
            target_k2o_kg_ha=60.0,
            strategy=FertilizerStrategy.DAP_UREA_MOP,
        )
        assert res.strategy == FertilizerStrategy.DAP_UREA_MOP

        prod_map = {p.product_id: p for p in res.products}
        assert "DAP" in prod_map and "UREA" in prod_map and "MOP" in prod_map

        assert prod_map["DAP"].quantity_kg_ha == 108.70
        assert prod_map["DAP"].p2o5_supplied_kg_ha == 50.00
        assert prod_map["DAP"].n_supplied_kg_ha == 19.57

        assert prod_map["UREA"].quantity_kg_ha == 174.85
        assert prod_map["UREA"].n_supplied_kg_ha == 80.43

        assert prod_map["MOP"].quantity_kg_ha == 100.00
        assert prod_map["MOP"].k2o_supplied_kg_ha == 60.00

        # Mass balance assertions
        assert res.n_balance.status == "BALANCED"
        assert abs(res.n_balance.balance_kg_ha) <= 0.5
        assert res.p2o5_balance.status == "BALANCED"
        assert res.k2o_balance.status == "BALANCED"
        assert res.total_product_quantity_kg_ha == round(108.70 + 174.85 + 100.00, 2)

    def test_dap_nitrogen_surplus_handling(self):
        """
        When DAP nitrogen exceeds total N target (e.g. low N target, high P target):
        Target: 10 kg N, 50 kg P2O5, 0 kg K2O.
        DAP qty = 50 / 0.46 = 108.70 kg -> supplies 19.57 kg N.
        Since 19.57 > 10.0:
        Urea must be 0.0 kg/ha (prevent negative urea).
        Surplus N of 9.57 kg/ha must be recorded and advisory logged.
        """
        res = CommercialProductOptimizer.optimize(
            target_n_kg_ha=10.0,
            target_p2o5_kg_ha=50.0,
            target_k2o_kg_ha=0.0,
            strategy=FertilizerStrategy.DAP_UREA_MOP,
        )
        prod_map = {p.product_id: p for p in res.products}
        assert prod_map["UREA"].quantity_kg_ha == 0.0
        assert prod_map["MOP"].quantity_kg_ha == 0.0
        assert prod_map["DAP"].quantity_kg_ha == 108.70

        assert res.n_balance.status == "SURPLUS"
        assert res.n_balance.supplied_kg_ha == 19.57
        assert res.n_balance.balance_kg_ha == 9.57
        assert any("exceeds the target nitrogen requirement" in a for a in res.advisories)

    def test_ssp_urea_mop_strategy(self):
        """
        SSP supplies zero N.
        Target: 92 kg N, 32 kg P2O5, 60 kg K2O.
        SSP = 32 / 0.16 = 200.00 kg/ha (supplies 0 N, 32 P2O5).
        Urea = 92 / 0.46 = 200.00 kg/ha (supplies 92 N).
        MOP = 60 / 0.60 = 100.00 kg/ha (supplies 60 K2O).
        """
        res = CommercialProductOptimizer.optimize(
            target_n_kg_ha=92.0,
            target_p2o5_kg_ha=32.0,
            target_k2o_kg_ha=60.0,
            strategy=FertilizerStrategy.SSP_UREA_MOP,
        )
        prod_map = {p.product_id: p for p in res.products}
        assert prod_map["SSP"].quantity_kg_ha == 200.00
        assert prod_map["SSP"].p2o5_supplied_kg_ha == 32.00
        assert prod_map["SSP"].n_supplied_kg_ha == 0.0

        assert prod_map["UREA"].quantity_kg_ha == 200.00
        assert prod_map["UREA"].n_supplied_kg_ha == 92.00

        assert prod_map["MOP"].quantity_kg_ha == 100.00
        assert prod_map["MOP"].k2o_supplied_kg_ha == 60.00

        assert res.n_balance.status == "BALANCED"
        assert res.p2o5_balance.status == "BALANCED"
        assert res.k2o_balance.status == "BALANCED"
        # Verify sulfur advisory
        assert any("Single Super Phosphate (SSP) supplies an additional" in a for a in res.advisories)

    def test_npk_complex_strategy_10_26_26(self):
        """
        Target: 100 kg N, 52 kg P2O5, 70 kg K2O using NPK 10:26:26.
        1. Complex 10:26:26 for 52 kg P2O5:
           Qty = 52 / 0.26 = 200.00 kg/ha.
           Supplies: 200 * 0.10 = 20.0 kg N, 200 * 0.26 = 52.0 kg P2O5, 200 * 0.26 = 52.0 kg K2O.
        2. Remaining N: 100 - 20 = 80 kg N.
           Urea = 80 / 0.46 = 173.91 kg/ha (supplies 80.00 kg N).
        3. Remaining K: 70 - 52 = 18 kg K2O.
           MOP = 18 / 0.60 = 30.00 kg/ha (supplies 18.00 kg K2O).
        """
        res = CommercialProductOptimizer.optimize(
            target_n_kg_ha=100.0,
            target_p2o5_kg_ha=52.0,
            target_k2o_kg_ha=70.0,
            strategy=FertilizerStrategy.NPK_COMPLEX,
            complex_product_id="NPK_10_26_26",
        )
        prod_map = {p.product_id: p for p in res.products}
        assert prod_map["NPK_10_26_26"].quantity_kg_ha == 200.00
        assert prod_map["NPK_10_26_26"].p2o5_supplied_kg_ha == 52.00
        assert prod_map["NPK_10_26_26"].n_supplied_kg_ha == 20.00
        assert prod_map["NPK_10_26_26"].k2o_supplied_kg_ha == 52.00

        assert prod_map["UREA"].quantity_kg_ha == 173.91
        assert prod_map["MOP"].quantity_kg_ha == 30.00

        assert res.n_balance.status == "BALANCED"
        assert res.p2o5_balance.status == "BALANCED"
        assert res.k2o_balance.status == "BALANCED"

    def test_zero_dose_nutrients_produce_zero_products(self):
        """When P=0 and K=0, only Urea must be allocated."""
        res = CommercialProductOptimizer.optimize(
            target_n_kg_ha=115.0,
            target_p2o5_kg_ha=0.0,
            target_k2o_kg_ha=0.0,
            strategy=FertilizerStrategy.DAP_UREA_MOP,
        )
        prod_map = {p.product_id: p for p in res.products}
        assert prod_map["DAP"].quantity_kg_ha == 0.0
        assert prod_map["MOP"].quantity_kg_ha == 0.0
        assert prod_map["UREA"].quantity_kg_ha == 250.00  # 115 / 0.46

    def test_all_zero_nutrients_produce_zero_products(self):
        """When N=0, P=0, K=0 (e.g. calculated zero dose), all product quantities are 0."""
        res = CommercialProductOptimizer.optimize(
            target_n_kg_ha=0.0,
            target_p2o5_kg_ha=0.0,
            target_k2o_kg_ha=0.0,
        )
        assert res.total_product_quantity_kg_ha == 0.0
        for p in res.products:
            assert p.quantity_kg_ha == 0.0

    def test_no_negative_product_quantities_ever(self):
        """Negative inputs are clamped at 0.0, preventing negative product quantities."""
        res = CommercialProductOptimizer.optimize(
            target_n_kg_ha=-50.0,
            target_p2o5_kg_ha=-20.0,
            target_k2o_kg_ha=-30.0,
        )
        for p in res.products:
            assert p.quantity_kg_ha >= 0.0
            assert p.n_supplied_kg_ha >= 0.0
            assert p.p2o5_supplied_kg_ha >= 0.0
            assert p.k2o_supplied_kg_ha >= 0.0

    def test_unsupported_complex_product_rejected(self):
        with pytest.raises(ValueError) as exc_info:
            CommercialProductOptimizer.optimize(
                target_n_kg_ha=100.0,
                target_p2o5_kg_ha=50.0,
                target_k2o_kg_ha=50.0,
                strategy=FertilizerStrategy.NPK_COMPLEX,
                complex_product_id="INVALID_COMPLEX_999",
            )
        assert "Unsupported NPK complex product" in str(exc_info.value)


# ===========================================================================
# 3. APPLICATION SCHEDULING ENGINE TESTS
# ===========================================================================

class TestApplicationSchedulingEngine:
    def test_hybrid_maize_schedule_splits_and_totals(self):
        """
        Maize: 100% P and K in Basal. N split 50% basal and 50% top dressing at 30 DAS.
        Total scheduled quantity across stages MUST equal optimizer total.
        """
        opt = CommercialProductOptimizer.optimize(
            target_n_kg_ha=112.80,
            target_p2o5_kg_ha=56.44,
            target_k2o_kg_ha=44.80,
            strategy=FertilizerStrategy.DAP_UREA_MOP,
        )
        sched = ApplicationSchedulingEngine.generate_schedule(
            crop_name="Hybrid Maize",
            optimization_result=opt,
        )
        assert sched.is_schedule_available is True
        assert len(sched.stages) == 2
        assert sched.stages[0].stage_name == "Basal Application"
        assert sched.stages[0].timing_das == 0
        assert sched.stages[1].stage_name == "Top Dressing (Knee-high Stage)"
        assert sched.stages[1].timing_das == 30

        # Verify Conservation of Product Mass:
        # Sum of scheduled products across all stages == opt.total_product_quantity_kg_ha
        total_sched = round(sum(s.total_stage_quantity_kg_ha for s in sched.stages), 2)
        assert abs(total_sched - opt.total_product_quantity_kg_ha) <= 0.05

        # Check product by product conservation
        for opt_prod in opt.products:
            stage_sum = round(
                sum(
                    p.quantity_kg_ha
                    for s in sched.stages
                    for p in s.products
                    if p.product_id == opt_prod.product_id
                ),
                2,
            )
            assert abs(stage_sum - opt_prod.quantity_kg_ha) <= 0.05

    def test_finger_millet_schedule_splits_and_totals(self):
        """
        Ragi: 100% P and K in Basal. N split 50% basal and 50% top dressing at 25-30 DAS.
        Total scheduled quantity across stages MUST equal optimizer total.
        """
        opt = CommercialProductOptimizer.optimize(
            target_n_kg_ha=140.0,
            target_p2o5_kg_ha=45.0,
            target_k2o_kg_ha=50.0,
            strategy=FertilizerStrategy.DAP_UREA_MOP,
        )
        sched = ApplicationSchedulingEngine.generate_schedule(
            crop_name="Finger Millet",
            optimization_result=opt,
        )
        assert sched.is_schedule_available is True
        assert len(sched.stages) == 2
        assert sched.stages[0].timing_das == 0
        assert sched.stages[1].timing_das == 28

        total_sched = round(sum(s.total_stage_quantity_kg_ha for s in sched.stages), 2)
        assert abs(total_sched - opt.total_product_quantity_kg_ha) <= 0.05

        for opt_prod in opt.products:
            stage_sum = round(
                sum(
                    p.quantity_kg_ha
                    for s in sched.stages
                    for p in s.products
                    if p.product_id == opt_prod.product_id
                ),
                2,
            )
            assert abs(stage_sum - opt_prod.quantity_kg_ha) <= 0.05

    def test_aerobic_rice_schedule_three_stages_and_totals(self):
        """
        Aerobic Rice: 3 stages (Basal, Active Tillering, Panicle Initiation).
        P is 100% basal.
        K is 50% basal and 50% at Panicle Initiation.
        N is 1/3rd basal, 1/3rd active tillering, 1/3rd panicle initiation.
        Total scheduled quantity across stages MUST equal optimizer total.
        """
        opt = CommercialProductOptimizer.optimize(
            target_n_kg_ha=90.0,
            target_p2o5_kg_ha=40.0,
            target_k2o_kg_ha=60.0,
            strategy=FertilizerStrategy.DAP_UREA_MOP,
        )
        sched = ApplicationSchedulingEngine.generate_schedule(
            crop_name="Aerobic Rice",
            optimization_result=opt,
        )
        assert sched.is_schedule_available is True
        assert len(sched.stages) == 3
        assert sched.stages[0].stage_name == "Basal Application"
        assert sched.stages[1].stage_name == "Top Dressing 1 (Active Tillering)"
        assert sched.stages[2].stage_name == "Top Dressing 2 (Panicle Initiation)"

        # Check MOP split: 50% basal, 50% PI stage
        mop_opt = next(p for p in opt.products if p.product_id == "MOP")
        mop_basal = next(p for p in sched.stages[0].products if p.product_id == "MOP")
        mop_pi = next(p for p in sched.stages[2].products if p.product_id == "MOP")
        assert abs((mop_basal.quantity_kg_ha + mop_pi.quantity_kg_ha) - mop_opt.quantity_kg_ha) <= 0.05

        # Check total product conservation across all stages
        total_sched = round(sum(s.total_stage_quantity_kg_ha for s in sched.stages), 2)
        assert abs(total_sched - opt.total_product_quantity_kg_ha) <= 0.05

        for opt_prod in opt.products:
            stage_sum = round(
                sum(
                    p.quantity_kg_ha
                    for s in sched.stages
                    for p in s.products
                    if p.product_id == opt_prod.product_id
                ),
                2,
            )
            assert abs(stage_sum - opt_prod.quantity_kg_ha) <= 0.05

    def test_unsupported_crop_returns_explicit_advisory(self):
        """Unsupported crop returns is_schedule_available=False and no fabricated stages."""
        opt = CommercialProductOptimizer.optimize(100.0, 50.0, 50.0)
        sched = ApplicationSchedulingEngine.generate_schedule(
            crop_name="Sugarcane",
            optimization_result=opt,
        )
        assert sched.is_schedule_available is False
        assert len(sched.stages) == 0
        assert sched.total_scheduled_product_kg_ha == 0.0
        assert any("No verified research-backed application schedule is available" in a for a in sched.schedule_advisories)


# ===========================================================================
# 4. END-TO-END STCR INTEGRATION & INVARIANCE TESTS
# ===========================================================================

class TestEndToEndFertilizerPipeline:
    def test_maize_stcr_to_commercial_products_and_schedule(self, stcr_engine):
        """
        Full pipeline test:
        1. STCR Engine calculates chemical requirement.
        2. Commercial Product Optimizer sizes DAP, Urea, MOP.
        3. Application Scheduling Engine builds verified UAS Bengaluru split stages.
        """
        req = FertilizerNutrientRequest(
            crop="Hybrid Maize",
            state="Karnataka",
            target_yield_t_ha=6.0,
            soil_nitrogen_kgha=280.0,
            soil_phosphorus_kgha=32.0,
            soil_potassium_kgha=220.0,
            phosphorus_method=PhosphorusMethod.BRAY_P1,
            fym_applied_t_ha=0.0,
        )
        stcr_res = stcr_engine.calculate_nutrient_demand(req)
        assert stcr_res.nitrogen.recommended_dose_kgha == 112.80
        assert stcr_res.phosphorus.recommended_dose_kgha == 56.44
        assert stcr_res.potassium.recommended_dose_kgha == 44.80

        # Step 2: Commercial Product Optimization
        opt = CommercialProductOptimizer.optimize(
            target_n_kg_ha=stcr_res.nitrogen.recommended_dose_kgha,
            target_p2o5_kg_ha=stcr_res.phosphorus.recommended_dose_kgha,
            target_k2o_kg_ha=stcr_res.potassium.recommended_dose_kgha,
            strategy=FertilizerStrategy.DAP_UREA_MOP,
        )
        assert opt.total_product_quantity_kg_ha > 0.0
        assert opt.n_balance.status == "BALANCED"

        # Step 3: Application Scheduling
        sched = ApplicationSchedulingEngine.generate_schedule(
            crop_name=stcr_res.crop,
            optimization_result=opt,
        )
        assert sched.is_schedule_available is True
        assert len(sched.stages) == 2
        assert abs(sched.total_scheduled_product_kg_ha - opt.total_product_quantity_kg_ha) <= 0.05

    def test_aerobic_rice_potassium_zero_dose_end_to_end(self, stcr_engine):
        """
        Full pipeline for Aerobic Rice with zero potassium:
        1. STCR Engine outputs 0.0 for K (CALCULATED_ZERO_DOSE).
        2. Optimizer allocates 0.0 MOP.
        3. Schedule allocates 0.0 MOP across all stages without errors.
        """
        req = FertilizerNutrientRequest(
            crop="Aerobic Rice",
            state="Karnataka",
            target_yield_t_ha=3.5,
            soil_nitrogen_kgha=220.0,
            soil_phosphorus_kgha=25.0,
            soil_potassium_kgha=350.0,  # High K within cal range -> zero dose
            phosphorus_method=PhosphorusMethod.OLSEN_P,
            fym_applied_t_ha=0.0,
        )
        stcr_res = stcr_engine.calculate_nutrient_demand(req)
        assert stcr_res.potassium.recommended_dose_kgha == 0.0
        assert stcr_res.potassium.status == NutrientDispositionStatus.CALCULATED_ZERO_DOSE

        opt = CommercialProductOptimizer.optimize(
            target_n_kg_ha=stcr_res.nitrogen.recommended_dose_kgha,
            target_p2o5_kg_ha=stcr_res.phosphorus.recommended_dose_kgha,
            target_k2o_kg_ha=stcr_res.potassium.recommended_dose_kgha,
            strategy=FertilizerStrategy.DAP_UREA_MOP,
        )
        mop_prod = next(p for p in opt.products if p.product_id == "MOP")
        assert mop_prod.quantity_kg_ha == 0.0

        sched = ApplicationSchedulingEngine.generate_schedule(
            crop_name=stcr_res.crop,
            optimization_result=opt,
        )
        assert sched.is_schedule_available is True
        for stage in sched.stages:
            stage_mop = next((p for p in stage.products if p.product_id == "MOP"), None)
            if stage_mop:
                assert stage_mop.quantity_kg_ha == 0.0
