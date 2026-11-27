"""
Commercial Fertilizer Product Registry.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 19)
Specification: Maintains centralized database of statutory commercial fertilizer grades
specified under the Fertilizer (Inorganic, Organic or Mixed) (Control) Order, 1985 (FCO 1985),
Schedule I, Part A.
"""

from typing import Dict, List, Optional
from app.schemas.fertilizer_products import FertilizerProductGrade


class FertilizerProductRegistry:
    """
    Centralized registry of verified commercial fertilizer product grades in India.
    Guarantees strict adherence to Government of India FCO 1985 statutory standards.
    """

    _PRODUCTS: Dict[str, FertilizerProductGrade] = {
        # Straight Nitrogenous Fertilizer
        "UREA": FertilizerProductGrade(
            product_id="UREA",
            name="Urea (Prilled / Granular)",
            grade="46:0:0",
            n_pct=46.0,
            p2o5_pct=0.0,
            k2o_pct=0.0,
            fco_standard="FCO 1985 Schedule I Part A 1(a)(1)",
            description=(
                "Primary straight nitrogenous fertilizer. Contains minimum 46.0% total nitrogen "
                "in amide form. Readily hydrolyzes to ammonium and nitrate in moist soils."
            ),
        ),

        # Phosphatic & Nitrogenous Complex Fertilizer
        "DAP": FertilizerProductGrade(
            product_id="DAP",
            name="Di-Ammonium Phosphate (DAP)",
            grade="18:46:0",
            n_pct=18.0,
            p2o5_pct=46.0,
            k2o_pct=0.0,
            fco_standard="FCO 1985 Schedule I Part A 1(c)(2)",
            description=(
                "High-analysis granular NP fertilizer containing 18.0% ammoniacal nitrogen and 46.0% "
                "phosphate (minimum 41.0% water-soluble P2O5). Nitrogen content must be accounted for "
                "in fertilizer mass balances."
            ),
        ),

        # Straight Potassic Fertilizer
        "MOP": FertilizerProductGrade(
            product_id="MOP",
            name="Muriate of Potash (Potassium Chloride)",
            grade="0:0:60",
            n_pct=0.0,
            p2o5_pct=0.0,
            k2o_pct=60.0,
            fco_standard="FCO 1985 Schedule I Part A 1(d)(1)",
            description=(
                "Standard straight potassic fertilizer containing minimum 60.0% water-soluble "
                "potash (K2O). Completely water-soluble and essential for osmotic and vascular development."
            ),
        ),

        # Straight Phosphatic Fertilizer
        "SSP": FertilizerProductGrade(
            product_id="SSP",
            name="Single Super Phosphate (Powdered / Granular)",
            grade="0:16:0",
            n_pct=0.0,
            p2o5_pct=16.0,
            k2o_pct=0.0,
            fco_standard="FCO 1985 Schedule I Part A 1(b)(1)",
            description=(
                "Straight phosphatic fertilizer containing minimum 16.0% available P2O5 (minimum 14.5% "
                "water-soluble). Additionally supplies ~11.0% sulfur and ~19.0% calcium without contributing nitrogen."
            ),
        ),

        # NPK Complex Fertilizers (FCO 1985 Schedule I Part A(2))
        "NPK_10_26_26": FertilizerProductGrade(
            product_id="NPK_10_26_26",
            name="NPK Complex 10:26:26",
            grade="10:26:26",
            n_pct=10.0,
            p2o5_pct=26.0,
            k2o_pct=26.0,
            fco_standard="FCO 1985 Schedule I Part A 2(10)",
            description=(
                "Balanced complex fertilizer containing 10.0% N, 26.0% P2O5, and 26.0% K2O. "
                "Ideal as a basal application for high-potassium-demanding crops on medium soils."
            ),
        ),

        "NPK_12_32_16": FertilizerProductGrade(
            product_id="NPK_12_32_16",
            name="NPK Complex 12:32:16",
            grade="12:32:16",
            n_pct=12.0,
            p2o5_pct=32.0,
            k2o_pct=16.0,
            fco_standard="FCO 1985 Schedule I Part A 2(8)",
            description=(
                "High-phosphorus complex fertilizer containing 12.0% N, 32.0% P2O5, and 16.0% K2O. "
                "Widely used for cereals and millets in Southern Karnataka Alfisols."
            ),
        ),

        "NPK_20_20_0_13": FertilizerProductGrade(
            product_id="NPK_20_20_0_13",
            name="Ammonium Phosphate Sulphate (20:20:0:13)",
            grade="20:20:0",
            n_pct=20.0,
            p2o5_pct=20.0,
            k2o_pct=0.0,
            fco_standard="FCO 1985 Schedule I Part A 2(3)",
            description=(
                "Nitrophosphate complex containing 20.0% N, 20.0% P2O5, and 13.0% elemental sulfur. "
                "Provides zero potassium; ideal when potassium demand is zero or supplied entirely via MOP."
            ),
        ),

        "NPK_17_17_17": FertilizerProductGrade(
            product_id="NPK_17_17_17",
            name="NPK Complex 17:17:17",
            grade="17:17:17",
            n_pct=17.0,
            p2o5_pct=17.0,
            k2o_pct=17.0,
            fco_standard="FCO 1985 Schedule I Part A 2(7)",
            description=(
                "Equi-ratio homogeneous complex fertilizer providing 17.0% N, 17.0% P2O5, and 17.0% K2O. "
                "Suitable for uniform basal nutrient placement."
            ),
        ),

        "NPK_14_35_14": FertilizerProductGrade(
            product_id="NPK_14_35_14",
            name="NPK Complex 14:35:14",
            grade="14:35:14",
            n_pct=14.0,
            p2o5_pct=35.0,
            k2o_pct=14.0,
            fco_standard="FCO 1985 Schedule I Part A 2(9)",
            description=(
                "Concentrated phosphatic complex containing 14.0% N, 35.0% P2O5, and 14.0% K2O."
            ),
        ),
    }

    @classmethod
    def get_product(cls, product_id: str) -> Optional[FertilizerProductGrade]:
        """Lookup product by ID (case-insensitive)."""
        return cls._PRODUCTS.get(product_id.strip().upper())

    @classmethod
    def list_products(cls) -> List[FertilizerProductGrade]:
        """List all verified commercial fertilizer products."""
        return list(cls._PRODUCTS.values())

    @classmethod
    def list_product_ids(cls) -> List[str]:
        """List all registered product IDs."""
        return list(cls._PRODUCTS.keys())

    @classmethod
    def validate_product_id(cls, product_id: str) -> bool:
        """Check if a product ID exists in the registry."""
        return product_id.strip().upper() in cls._PRODUCTS
