"""
AgriMind AI — Stage 10 Candidate Crop Yield Datasets Inspection
Author: Member 2 (ML Engineering Lead & Agricultural AI Specialist)
Goal: Inspect real-world Indian crop yield datasets for Feature 2.
"""

import os
import kagglehub
import pandas as pd
import numpy as np

candidates = [
    "akshatgandhi/agricultural-crop-yield-in-indian-states",
    "abhinand05/crop-production-in-india",
    "patelris/crop-yield-prediction-dataset"
]

print("=" * 80)
print("AUDITING CANDIDATE CROP YIELD DATASETS FOR INDIA")
print("=" * 80)

for slug in candidates:
    print(f"\n>>> Checking: {slug}")
    try:
        path = kagglehub.dataset_download(slug)
        print(f"    Downloaded to: {path}")
        files = [f for f in os.listdir(path) if f.endswith(".csv")]
        print(f"    CSV files found: {files}")
        
        for f in files:
            fp = os.path.join(path, f)
            sz = os.path.getsize(fp)
            print(f"\n    --- File: {f} ({sz:,} bytes) ---")
            df = pd.read_csv(fp, nrows=1000)  # Read first 1000 to inspect
            # Full row count
            with open(fp, 'r', encoding='utf-8', errors='ignore') as fl:
                total_lines = sum(1 for _ in fl) - 1
            print(f"    Total Rows: {total_lines:,}")
            print(f"    Columns ({len(df.columns)}): {list(df.columns)}")
            print(f"    Data Types:\n{df.dtypes}")
            print(f"    First 2 rows:\n{df.head(2).T}")
            
            # Check if Yield column is present
            has_yield = any("yield" in c.lower() for c in df.columns)
            has_prod = any("prod" in c.lower() for c in df.columns)
            has_area = any("area" in c.lower() for c in df.columns)
            has_weather = any(w in "".join(df.columns).lower() for w in ["rain", "temp", "hum"])
            has_soil = any(s in "".join(df.columns).lower() for s in ["soil", "n", "p", "k", "ph"])
            
            print(f"    Presence: Yield={has_yield}, Production={has_prod}, Area={has_area}, Weather={has_weather}, Soil={has_soil}")
    except Exception as e:
        print(f"    Error inspecting {slug}: {e}")
