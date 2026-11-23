"""
Deep forensic audit of Candidate 1 (19,689 rows) and Candidate 2 (246,091 rows)
"""

import urllib.request
import pandas as pd
import numpy as np

print("=" * 80)
print("AUDITING CANDIDATE 1: 19,689-ROW PAN-INDIA CROP YIELD DATASET")
print("=" * 80)

# Load 3 sample crops: Rice, Wheat, Sugarcane
rice_url = "https://raw.githubusercontent.com/kendergee/India_Crop_Prediction/main/Dataset_Origin/Many_Crops/Rice_data.csv"
wheat_url = "https://raw.githubusercontent.com/kendergee/India_Crop_Prediction/main/Dataset_Origin/Many_Crops/Wheat_data.csv"
df_rice = pd.read_csv(rice_url)
df_wheat = pd.read_csv(wheat_url)
df_sample = pd.concat([df_rice, df_wheat], ignore_index=True)

print(f"Sample loaded: {len(df_sample)} rows")
print("Columns:", list(df_sample.columns))
print("Missing values:\n", df_sample.isnull().sum())
print("Duplicates in sample:", df_sample.duplicated().sum())
print(f"Years covered: {df_sample['Crop_Year'].min()} - {df_sample['Crop_Year'].max()}")
print(f"States covered ({df_sample['State'].nunique()}):", list(df_sample['State'].unique()[:8]))
print(f"Seasons covered:", list(df_sample['Season'].unique()))

# Check Yield formula vs Production / Area
df_sample['calc_yield'] = df_sample['Production'] / df_sample['Area']
print("\nYield calculation check (first 5 rows):")
for idx, r in df_sample.head(5).iterrows():
    print(f"  Crop={r['Crop']}, Area={r['Area']:,}, Prod={r['Production']:,} -> Target Yield={r['Yield']}, Prod/Area={r['calc_yield']:.6f}")

# Check Fertilizer & Pesticide per hectare
df_sample['fert_per_ha'] = df_sample['Fertilizer'] / df_sample['Area']
df_sample['pest_per_ha'] = df_sample['Pesticide'] / df_sample['Area']
print("\nFertilizer & Pesticide per hectare uniqueness:")
print(f"  Unique fert_per_ha for Rice: {df_sample[df_sample['Crop']=='Rice']['fert_per_ha'].round(2).nunique()}")
print(f"  Unique pest_per_ha for Rice: {df_sample[df_sample['Crop']=='Rice']['pest_per_ha'].round(2).nunique()}")
print("  Sample fert_per_ha values:", df_sample[df_sample['Crop']=='Rice']['fert_per_ha'].head(5).tolist())

print("\n" + "=" * 80)
print("AUDITING CANDIDATE 2: 246,091-ROW DES OFFICIAL DATASET")
print("=" * 80)
des_path = r"C:\Users\koush\.cache\kagglehub\datasets\abhinand05\crop-production-in-india\versions\1\crop_production.csv"
df_des = pd.read_csv(des_path)
print(f"Total Rows: {len(df_des):,}")
print("Columns:", list(df_des.columns))
print("Missing values:\n", df_des.isnull().sum())
print(f"Exact full duplicates: {df_des.duplicated().sum()}")
print(f"Years covered: {df_des['Crop_Year'].min()} - {df_des['Crop_Year'].max()}")
print(f"States covered: {df_des['State_Name'].nunique()}")
print(f"Districts covered: {df_des['District_Name'].nunique()}")
print(f"Unique Crops: {df_des['Crop'].nunique()}")
print("Sample Crops:\n", df_des['Crop'].value_counts().head(10))

# Clean yield calculation
df_des_valid = df_des.dropna(subset=['Production', 'Area']).copy()
df_des_valid = df_des_valid[df_des_valid['Area'] > 0]
df_des_valid['Yield_tonnes_ha'] = df_des_valid['Production'] / df_des_valid['Area']
print(f"\nValid yield records with Area > 0: {len(df_des_valid):,} ({len(df_des_valid)/len(df_des)*100:.2f}%)")
print("Yield Summary (tonnes/ha):\n", df_des_valid['Yield_tonnes_ha'].describe(percentiles=[0.05, 0.5, 0.95, 0.99]))
