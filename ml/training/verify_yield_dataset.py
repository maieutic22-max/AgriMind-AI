"""
Comprehensive Data Verification Script for Crop Yield Dataset
Stage 11: Feature 2 - Crop Yield Prediction
Audits raw dataset structure, statistics, units, distributions, and leakage risks.
"""

import pandas as pd
import numpy as np

def verify_dataset(filepath: str):
    df = pd.read_csv(filepath)
    print("=" * 80)
    print("STAGE 11: CROP YIELD DATASET COMPREHENSIVE VERIFICATION")
    print("=" * 80)

    # 1. Exact Row & Column Count
    print(f"\n1. DIMENSIONS:")
    print(f"   Total Rows:    {len(df):,}")
    print(f"   Total Columns: {len(df.columns)}")
    print(f"   Column Names:  {list(df.columns)}")
    print(f"   Data Types:\n{df.dtypes}")

    # 2. Crop Classes
    print(f"\n2. CROP COVERAGE:")
    crops = df['Crop'].unique()
    print(f"   Total Unique Crops: {len(crops)}")
    print(f"   Sample Crops (First 15): {list(crops[:15])}")
    print(f"   Top 10 Most Frequent Crops:")
    for crop, count in df['Crop'].value_counts().head(10).items():
        print(f"     - {crop:<22}: {count:,} observations")

    # 3. State Coverage
    print(f"\n3. GEOGRAPHIC COVERAGE:")
    states = df['State'].unique()
    print(f"   Total States / UTs: {len(states)}")
    print(f"   States List: {sorted(list(states))}")

    # 4. Temporal Coverage
    print(f"\n4. TEMPORAL COVERAGE:")
    years = sorted(df['Crop_Year'].unique())
    print(f"   Year Range: {min(years)} to {max(years)} ({len(years)} distinct crop years)")
    print(f"   Observations by Year Split:")
    train_mask = df['Crop_Year'] <= 2015
    val_mask = df['Crop_Year'].isin([2016, 2017])
    test_mask = df['Crop_Year'] >= 2018
    print(f"     - Training (1997 - 2015):   {train_mask.sum():,} rows ({train_mask.mean()*100:.2f}%)")
    print(f"     - Validation (2016 - 2017): {val_mask.sum():,} rows ({val_mask.mean()*100:.2f}%)")
    print(f"     - Testing (2018 - 2020):    {test_mask.sum():,} rows ({test_mask.mean()*100:.2f}%)")

    # 5. Missing Values & Exact Duplicates
    print(f"\n5. DATA QUALITY (NULLS & DUPLICATES):")
    print(f"   Missing Values per Column:")
    for col in df.columns:
        null_count = df[col].isnull().sum()
        print(f"     - {col:<16}: {null_count} nulls")
    
    dup_rows = df.duplicated().sum()
    print(f"   Exact Full-Row Duplicates: {dup_rows}")

    feature_dups = df.duplicated(subset=['Crop', 'Crop_Year', 'Season', 'State']).sum()
    print(f"   Combinations with identical [Crop, Year, Season, State]: {feature_dups}")

    # 6. Yield Units & Target Characteristics
    print(f"\n6. YIELD ANALYSIS:")
    y = df['Yield']
    print(f"   Yield Summary Statistics (Tonnes per Hectare):")
    print(f"     - Min:     {y.min():.6f}")
    print(f"     - 25th %:  {y.quantile(0.25):.4f}")
    print(f"     - Median:  {y.median():.4f}")
    print(f"     - Mean:    {y.mean():.4f}")
    print(f"     - 75th %:  {y.quantile(0.75):.4f}")
    print(f"     - 95th %:  {y.quantile(0.95):.4f}")
    print(f"     - 99th %:  {y.quantile(0.99):.4f}")
    print(f"     - Max:     {y.max():.4f}")
    print(f"     - Std Dev: {y.std():.4f}")

    # Check Production / Area vs Yield
    calc_yield = df['Production'] / df['Area']
    discrepancy = np.abs(df['Yield'] - calc_yield)
    print(f"\n   Target Yield vs (Production / Area) Consistency:")
    print(f"     - Mean Absolute Difference: {discrepancy.mean():.6e}")
    print(f"     - Max Absolute Difference:  {discrepancy.max():.6e}")
    print(f"     - Exactly Matches Production/Area within 1e-4: {(discrepancy < 1e-4).mean()*100:.2f}%")

    # 7. Extreme Yield Outliers
    print(f"\n7. EXTREME YIELD OUTLIERS:")
    high_yields = df[df['Yield'] > 50]
    print(f"   Rows with Yield > 50 t/ha: {len(high_yields)} ({len(high_yields)/len(df)*100:.2f}%)")
    print("   Crops with Yield > 50 t/ha:")
    print(high_yields['Crop'].value_counts())
    print("\n   Sample high yield rows:")
    for idx, r in high_yields.head(5).iterrows():
        print(f"     - {r['Crop']} in {r['State']} ({r['Crop_Year']}): Area={r['Area']:,}, Prod={r['Production']:,} -> Yield={r['Yield']:.2f}")

    zero_yields = df[df['Yield'] <= 0]
    print(f"\n   Rows with Yield <= 0: {len(zero_yields)}")

    # 8. Fertilizer and Pesticide Feature Definitions
    print(f"\n8. FERTILIZER & PESTICIDE ANALYSIS:")
    fert_rate = df['Fertilizer'] / df['Area']
    pest_rate = df['Pesticide'] / df['Area']
    print(f"   Fertilizer / Area (kg/ha equivalent across dataset):")
    print(f"     - Unique values of Fertilizer / Area: {fert_rate.round(2).nunique()}")
    print(f"     - Mean: {fert_rate.mean():.2f}, Median: {fert_rate.median():.2f}, Min: {fert_rate.min():.2f}, Max: {fert_rate.max():.2f}")
    print(f"   Pesticide / Area (kg/ha equivalent across dataset):")
    print(f"     - Unique values of Pesticide / Area: {pest_rate.round(2).nunique()}")
    print(f"     - Mean: {pest_rate.mean():.4f}, Median: {pest_rate.median():.4f}, Min: {pest_rate.min():.4f}, Max: {pest_rate.max():.4f}")

    # Check state-specific rate consistency
    sample_state = df[df['State'] == 'Assam']
    print(f"\n   Case Study: Assam (across all crops):")
    print(f"     - Unique Fertilizer/Area values in Assam: {sample_state['Fertilizer'].div(sample_state['Area']).round(2).unique()}")
    print(f"     - Unique Pesticide/Area values in Assam:  {sample_state['Pesticide'].div(sample_state['Area']).round(4).unique()}")

    # 9. Meteorological Attribute: Annual Rainfall
    print(f"\n9. ANNUAL RAINFALL ANALYSIS:")
    rain = df['Annual_Rainfall']
    print(f"   Rainfall Summary Statistics (mm):")
    print(f"     - Min:    {rain.min():.1f} mm")
    print(f"     - Median: {rain.median():.1f} mm")
    print(f"     - Mean:   {rain.mean():.1f} mm")
    print(f"     - Max:    {rain.max():.1f} mm")

    print("\n" + "=" * 80)
    print("VERIFICATION COMPLETED.")
    print("=" * 80)

if __name__ == "__main__":
    verify_dataset("ml/datasets/crop_yield_raw.csv")
