"""
Commercial Fertilizer Product Optimizer.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 19)
Specification: Converts calculated elemental N, P2O5, and K2O demands into commercial fertilizer
product quantities using strict mass balances, prevents negative quantities, accounts for DAP nitrogen
credits, and safely handles zero-dose nutrients.
"""

from typing import List, Optional, Tuple, Dict, Any
from app.schemas.fertilizer_products import (
    FertilizerStrategy,
    FertilizerProductGrade,
    ProductAllocationItem,
    NutrientBalance,
    ProductOptimizationResult,
)
from app.modules.fertilizer_engine.product_registry import FertilizerProductRegistry


class CommercialProductOptimizer:
    """
    Mathematical optimizer for converting elemental targeted nutrient requirements into
    practical commercial fertilizer product quantities.
    """

    @classmethod
    def optimize(
        cls,
        target_n_kg_ha: float,
        target_p2o5_kg_ha: float,
        target_k2o_kg_ha: float,
        strategy: FertilizerStrategy = FertilizerStrategy.DAP_UREA_MOP,
        complex_product_id: Optional[str] = None,
    ) -> ProductOptimizationResult:
        """
        Execute commercial product optimization for given NPK targets.
        Enforces non-negative inputs, accurate nitrogen offset from phosphatic sources,
        and rigorous mass balances.
        """
        # Ensure non-negative target inputs (clamped STCR outputs)
        n_target = max(0.0, round(target_n_kg_ha, 2))
        p_target = max(0.0, round(target_p2o5_kg_ha, 2))
        k_target = max(0.0, round(target_k2o_kg_ha, 2))

        advisories: List[str] = []

        if strategy == FertilizerStrategy.DAP_UREA_MOP:
            products, adv = cls._optimize_dap_urea_mop(n_target, p_target, k_target)
            advisories.extend(adv)
        elif strategy == FertilizerStrategy.SSP_UREA_MOP:
            products, adv = cls._optimize_ssp_urea_mop(n_target, p_target, k_target)
            advisories.extend(adv)
        elif strategy == FertilizerStrategy.NPK_COMPLEX:
            products, adv = cls._optimize_npk_complex(n_target, p_target, k_target, complex_product_id)
            advisories.extend(adv)
        else:
            raise ValueError(f"Unsupported fertilizer strategy: '{strategy}'")

        # Standard agronomic advisory regarding mathematical conversion vs field execution
        advisories.append(
            "Product quantities are calculated mathematical conversions of STCR targeted nutrient demands "
            "based on statutory FCO 1985 fertilizer grades. Commercial product availability, placement method, "
            "and soil moisture conditions should be verified with local agricultural extension / KVK agronomists."
        )

        # Calculate Mass Balances
        total_qty = round(sum(p.quantity_kg_ha for p in products), 2)
        total_n = round(sum(p.n_supplied_kg_ha for p in products), 2)
        total_p = round(sum(p.p2o5_supplied_kg_ha for p in products), 2)
        total_k = round(sum(p.k2o_supplied_kg_ha for p in products), 2)

        n_bal = cls._calculate_balance(n_target, total_n, "Nitrogen (N)")
        p_bal = cls._calculate_balance(p_target, total_p, "Phosphorus (P2O5)")
        k_bal = cls._calculate_balance(k_target, total_k, "Potassium (K2O)")

        return ProductOptimizationResult(
            strategy=strategy,
            products=products,
            total_product_quantity_kg_ha=total_qty,
            n_balance=n_bal,
            p2o5_balance=p_bal,
            k2o_balance=k_bal,
            advisories=advisories,
        )

    @classmethod
    def _optimize_dap_urea_mop(
        cls, n_target: float, p_target: float, k_target: float
    ) -> Tuple[List[ProductAllocationItem], List[str]]:
        """
        Standard Strategy: DAP (18:46:0) + Urea (46:0:0) + MOP (0:0:60).
        DAP satisfies P2O5 requirement first. The nitrogen supplied by DAP is deducted from
        the total nitrogen requirement before calculating the remaining urea dose.
        """
        products: List[ProductAllocationItem] = []
        advisories: List[str] = []

        dap_spec = FertilizerProductRegistry.get_product("DAP")
        urea_spec = FertilizerProductRegistry.get_product("UREA")
        mop_spec = FertilizerProductRegistry.get_product("MOP")

        assert dap_spec is not None and urea_spec is not None and mop_spec is not None

        # 1. Phosphorus allocation via DAP
        if p_target > 0.0:
            dap_qty = round(p_target / (dap_spec.p2o5_pct / 100.0), 2)
            dap_p = round(dap_qty * (dap_spec.p2o5_pct / 100.0), 2)
            dap_n = round(dap_qty * (dap_spec.n_pct / 100.0), 2)
        else:
            dap_qty = 0.0
            dap_p = 0.0
            dap_n = 0.0

        products.append(
            ProductAllocationItem(
                product_id=dap_spec.product_id,
                product_name=dap_spec.name,
                grade=dap_spec.grade,
                quantity_kg_ha=dap_qty,
                n_supplied_kg_ha=dap_n,
                p2o5_supplied_kg_ha=dap_p,
                k2o_supplied_kg_ha=0.0,
            )
        )

        # 2. Nitrogen allocation via Urea (accounting for DAP N contribution)
        n_remaining = n_target - dap_n
        if n_remaining > 0.0:
            urea_qty = round(n_remaining / (urea_spec.n_pct / 100.0), 2)
            urea_n = round(urea_qty * (urea_spec.n_pct / 100.0), 2)
        else:
            urea_qty = 0.0
            urea_n = 0.0
            if n_remaining < -0.5:
                surplus_n = round(abs(n_remaining), 2)
                advisories.append(
                    f"Nitrogen supplied by DAP ({dap_n} kg N/ha) exceeds the target nitrogen requirement "
                    f"({n_target} kg N/ha) by {surplus_n} kg N/ha. Urea application is set to 0.0 kg/ha."
                )

        products.append(
            ProductAllocationItem(
                product_id=urea_spec.product_id,
                product_name=urea_spec.name,
                grade=urea_spec.grade,
                quantity_kg_ha=urea_qty,
                n_supplied_kg_ha=urea_n,
                p2o5_supplied_kg_ha=0.0,
                k2o_supplied_kg_ha=0.0,
            )
        )

        # 3. Potassium allocation via MOP
        if k_target > 0.0:
            mop_qty = round(k_target / (mop_spec.k2o_pct / 100.0), 2)
            mop_k = round(mop_qty * (mop_spec.k2o_pct / 100.0), 2)
        else:
            mop_qty = 0.0
            mop_k = 0.0

        products.append(
            ProductAllocationItem(
                product_id=mop_spec.product_id,
                product_name=mop_spec.name,
                grade=mop_spec.grade,
                quantity_kg_ha=mop_qty,
                n_supplied_kg_ha=0.0,
                p2o5_supplied_kg_ha=0.0,
                k2o_supplied_kg_ha=mop_k,
            )
        )

        return products, advisories

    @classmethod
    def _optimize_ssp_urea_mop(
        cls, n_target: float, p_target: float, k_target: float
    ) -> Tuple[List[ProductAllocationItem], List[str]]:
        """
        Straight Fertilizer Strategy: SSP (0:16:0) + Urea (46:0:0) + MOP (0:0:60).
        SSP supplies zero nitrogen, so nitrogen requirement is supplied entirely by Urea.
        """
        products: List[ProductAllocationItem] = []
        advisories: List[str] = []

        ssp_spec = FertilizerProductRegistry.get_product("SSP")
        urea_spec = FertilizerProductRegistry.get_product("UREA")
        mop_spec = FertilizerProductRegistry.get_product("MOP")

        assert ssp_spec is not None and urea_spec is not None and mop_spec is not None

        # 1. Phosphorus via SSP
        if p_target > 0.0:
            ssp_qty = round(p_target / (ssp_spec.p2o5_pct / 100.0), 2)
            ssp_p = round(ssp_qty * (ssp_spec.p2o5_pct / 100.0), 2)
            # SSP provides ~11% sulfur
            advisories.append(
                f"Single Super Phosphate (SSP) supplies an additional ~{round(ssp_qty * 0.11, 1)} kg S/ha "
                "benefiting oilseed, pulse, and cereal protein synthesis."
            )
        else:
            ssp_qty = 0.0
            ssp_p = 0.0

        products.append(
            ProductAllocationItem(
                product_id=ssp_spec.product_id,
                product_name=ssp_spec.name,
                grade=ssp_spec.grade,
                quantity_kg_ha=ssp_qty,
                n_supplied_kg_ha=0.0,
                p2o5_supplied_kg_ha=ssp_p,
                k2o_supplied_kg_ha=0.0,
            )
        )

        # 2. Nitrogen via Urea
        if n_target > 0.0:
            urea_qty = round(n_target / (urea_spec.n_pct / 100.0), 2)
            urea_n = round(urea_qty * (urea_spec.n_pct / 100.0), 2)
        else:
            urea_qty = 0.0
            urea_n = 0.0

        products.append(
            ProductAllocationItem(
                product_id=urea_spec.product_id,
                product_name=urea_spec.name,
                grade=urea_spec.grade,
                quantity_kg_ha=urea_qty,
                n_supplied_kg_ha=urea_n,
                p2o5_supplied_kg_ha=0.0,
                k2o_supplied_kg_ha=0.0,
            )
        )

        # 3. Potassium via MOP
        if k_target > 0.0:
            mop_qty = round(k_target / (mop_spec.k2o_pct / 100.0), 2)
            mop_k = round(mop_qty * (mop_spec.k2o_pct / 100.0), 2)
        else:
            mop_qty = 0.0
            mop_k = 0.0

        products.append(
            ProductAllocationItem(
                product_id=mop_spec.product_id,
                product_name=mop_spec.name,
                grade=mop_spec.grade,
                quantity_kg_ha=mop_qty,
                n_supplied_kg_ha=0.0,
                p2o5_supplied_kg_ha=0.0,
                k2o_supplied_kg_ha=mop_k,
            )
        )

        return products, advisories

    @classmethod
    def _optimize_npk_complex(
        cls, n_target: float, p_target: float, k_target: float, complex_id: Optional[str]
    ) -> Tuple[List[ProductAllocationItem], List[str]]:
        """
        NPK Complex Strategy: Complex fertilizer (e.g. 10:26:26 or 12:32:16) + Urea + MOP.
        Complex fertilizer is sized to satisfy the P2O5 target. Remaining N is supplied via Urea,
        and remaining K2O is supplied via MOP.
        """
        products: List[ProductAllocationItem] = []
        advisories: List[str] = []

        cid = complex_id.strip().upper() if complex_id else "NPK_10_26_26"
        complex_spec = FertilizerProductRegistry.get_product(cid)
        if complex_spec is None:
            supported = [p.product_id for p in FertilizerProductRegistry.list_products() if "NPK" in p.product_id]
            raise ValueError(f"Unsupported NPK complex product: '{complex_id}'. Supported complexes: {supported}")

        urea_spec = FertilizerProductRegistry.get_product("UREA")
        mop_spec = FertilizerProductRegistry.get_product("MOP")
        assert urea_spec is not None and mop_spec is not None

        # 1. Complex Allocation (driven by P2O5 target)
        if p_target > 0.0 and complex_spec.p2o5_pct > 0.0:
            complex_qty = round(p_target / (complex_spec.p2o5_pct / 100.0), 2)
            comp_p = round(complex_qty * (complex_spec.p2o5_pct / 100.0), 2)
            comp_n = round(complex_qty * (complex_spec.n_pct / 100.0), 2)
            comp_k = round(complex_qty * (complex_spec.k2o_pct / 100.0), 2)
        else:
            complex_qty = 0.0
            comp_p = 0.0
            comp_n = 0.0
            comp_k = 0.0

        products.append(
            ProductAllocationItem(
                product_id=complex_spec.product_id,
                product_name=complex_spec.name,
                grade=complex_spec.grade,
                quantity_kg_ha=complex_qty,
                n_supplied_kg_ha=comp_n,
                p2o5_supplied_kg_ha=comp_p,
                k2o_supplied_kg_ha=comp_k,
            )
        )

        # 2. Remaining Nitrogen via Urea
        n_rem = n_target - comp_n
        if n_rem > 0.0:
            urea_qty = round(n_rem / (urea_spec.n_pct / 100.0), 2)
            urea_n = round(urea_qty * (urea_spec.n_pct / 100.0), 2)
        else:
            urea_qty = 0.0
            urea_n = 0.0
            if n_rem < -0.5:
                advisories.append(
                    f"Complex {complex_spec.name} supplied {comp_n} kg N/ha, exceeding target N requirement "
                    f"({n_target} kg N/ha) by {round(abs(n_rem), 2)} kg N/ha. Urea set to 0.0 kg/ha."
                )

        products.append(
            ProductAllocationItem(
                product_id=urea_spec.product_id,
                product_name=urea_spec.name,
                grade=urea_spec.grade,
                quantity_kg_ha=urea_qty,
                n_supplied_kg_ha=urea_n,
                p2o5_supplied_kg_ha=0.0,
                k2o_supplied_kg_ha=0.0,
            )
        )

        # 3. Remaining Potassium via MOP
        k_rem = k_target - comp_k
        if k_rem > 0.0:
            mop_qty = round(k_rem / (mop_spec.k2o_pct / 100.0), 2)
            mop_k = round(mop_qty * (mop_spec.k2o_pct / 100.0), 2)
        else:
            mop_qty = 0.0
            mop_k = 0.0
            if k_rem < -0.5:
                advisories.append(
                    f"Complex {complex_spec.name} supplied {comp_k} kg K2O/ha, exceeding target K requirement "
                    f"({k_target} kg K2O/ha) by {round(abs(k_rem), 2)} kg K2O/ha. MOP set to 0.0 kg/ha."
                )

        products.append(
            ProductAllocationItem(
                product_id=mop_spec.product_id,
                product_name=mop_spec.name,
                grade=mop_spec.grade,
                quantity_kg_ha=mop_qty,
                n_supplied_kg_ha=0.0,
                p2o5_supplied_kg_ha=0.0,
                k2o_supplied_kg_ha=mop_k,
            )
        )

        return products, advisories

    @classmethod
    def _calculate_balance(cls, target: float, supplied: float, nutrient_label: str) -> NutrientBalance:
        """Compute mass-balance comparison between target and supplied nutrient."""
        diff = round(supplied - target, 2)
        if abs(diff) <= 0.5:
            status = "BALANCED"
        elif diff > 0.5:
            status = "SURPLUS"
        else:
            status = "DEFICIT"

        return NutrientBalance(
            target_kg_ha=target,
            supplied_kg_ha=supplied,
            balance_kg_ha=diff,
            status=status,
        )
