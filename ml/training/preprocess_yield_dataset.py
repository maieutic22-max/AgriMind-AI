"""
Data Preprocessing Pipeline for Crop Yield Dataset
Stage 11: Feature 2 - Crop Yield Prediction
Preserves raw dataset, performs documented cleaning, eliminates leakage variables,
and generates ml/datasets/crop_yield_cleaned.csv.
"""

import os
import pandas as pd
import numpy as np

def preprocess_crop_yield_dataset(raw_path: str, output_path: str):
    print("=" * 80)
    print("STAGE 11: PREPROCESSING CROP YIELD DATASET")
    print("=" * 80)

    df_raw = pd.read_csv(raw_path)
    initial_rows = len(df_raw)
    print(f"Loaded raw dataset: {initial_rows:,} rows, {len(df_raw.columns)} columns.")

    # 1. Strip Whitespace from Categoricals
    df = df_raw.copy()
    df['Crop'] = df['Crop'].astype(str).str.strip()
    df['State'] = df['State'].astype(str).str.strip()
    df['Season'] = df['Season'].astype(str).str.strip()

    # 2. Standardize Inconsistent Crop Names
    crop_name_map = {
        'Moong(Green Gram)': 'Moong',
        'Cotton(lint)': 'Cotton',
        'Rapeseed &Mustard': 'Rapeseed & Mustard',
        'Arhar/Tur': 'Arhar (Pigeon Pea)',
        'Gram': 'Gram (Chickpea)',
        'Jowar': 'Jowar (Sorghum)',
        'Bajra': 'Bajra (Pearl Millet)',
        'Ragi': 'Ragi (Finger Millet)',
        'Dry chillies': 'Dry Chillies',
        'Castor seed': 'Castor Seed',
        'Niger seed': 'Niger Seed',
        'other oilseeds': 'Other Oilseeds',
        'Other  Rabi pulses': 'Other Rabi Pulses',
        'Other Kharif pulses': 'Other Kharif Pulses',
        'Small millets': 'Small Millets'
    }
    df['Crop'] = df['Crop'].replace(crop_name_map)

    # 3. Documented Row Removals
    removal_audit = {}

    # Reason A: Unit Inconsistency (Coconut measured in thousands of nuts/ha, not tonnes/ha)
    coconut_mask = df['Crop'] == 'Coconut'
    removal_audit['Unit Inconsistency (Coconut in nuts, not tonnes)'] = int(coconut_mask.sum())

    # Reason B: Clerical / Data Entry Typos (Yield > 50 t/ha for non-biomass crops)
    # Sugarcane and Banana legitimately produce 50-120 t/ha fresh biomass.
    typo_mask = (df['Yield'] > 50) & (~df['Crop'].isin(['Sugarcane', 'Banana', 'Coconut']))
    removal_audit['Clerical Data-Entry Typos (Yield > 50 t/ha for grains/pulses)'] = int(typo_mask.sum())

    # Reason C: Zero or Near-Zero Yields (Unharvested / Missing returns coded as 0)
    zero_mask = df['Yield'] <= 0.001
    removal_audit['Zero / Complete Crop Failure Records (Yield <= 0.001)'] = int(zero_mask.sum())

    # Combine exclusion filters
    exclude_mask = coconut_mask | typo_mask | zero_mask
    df_clean = df[~exclude_mask].copy()

    print("\nDocumented Row Removals:")
    for reason, count in removal_audit.items():
        print(f"  - {reason}: {count:,} rows")
    total_removed = initial_rows - len(df_clean)
    print(f"Total Rows Excluded: {total_removed:,} ({total_removed/initial_rows*100:.2f}%)")
    print(f"Remaining Clean Observations: {len(df_clean):,} ({len(df_clean)/initial_rows*100:.2f}%)")

    # 4. Feature Engineering & Strict Leakage Guard
    # Compute intensive fertilizer and pesticide application rates (kg/ha equivalent)
    # invariant to macroscopic district/state land area
    df_clean['Fertilizer_Rate_kg_ha'] = (df_clean['Fertilizer'] / df_clean['Area']).round(2)
    df_clean['Pesticide_Rate_kg_ha'] = (df_clean['Pesticide'] / df_clean['Area']).round(4)

    # STRICT LEAKAGE PREVENTION:
    # Production is post-harvest and mathematically leaks Yield (Yield = Production / Area).
    # Total Fertilizer and Pesticide are scale proxies of Area (Total = Area * Rate).
    # Drop Production, Fertilizer, and Pesticide total amounts.
    # Keep intensive input features available at planting:
    # [Crop, State, Season, Crop_Year, Annual_Rainfall, Fertilizer_Rate_kg_ha, Pesticide_Rate_kg_ha]
    # Target: Yield
    features_to_keep = [
        'Crop',
        'Crop_Year',
        'Season',
        'State',
        'Annual_Rainfall',
        'Fertilizer_Rate_kg_ha',
        'Pesticide_Rate_kg_ha',
        'Yield'
    ]
    df_clean = df_clean[features_to_keep]

    # 5. Save Cleaned Dataset
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    df_clean.to_csv(output_path, index=False)
    print(f"\nSaved cleaned dataset to: {output_path}")
    print(f"Final Clean Shape: {df_clean.shape}")
    print("Features in Clean Dataset:", list(df_clean.columns))
    print("\nSummary Statistics of Target (Yield in Tonnes/Ha):")
    print(df_clean['Yield'].describe().round(4))

    print("\n" + "=" * 80)
    print("PREPROCESSING COMPLETED SUCCESSFULLY.")
    print("=" * 80)
    return df_clean

if __name__ == "__main__":
    preprocess_crop_yield_dataset("ml/datasets/crop_yield_raw.csv", "ml/datasets/crop_yield_cleaned.csv")
