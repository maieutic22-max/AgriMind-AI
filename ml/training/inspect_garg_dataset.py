import os
import kagglehub
import pandas as pd
import numpy as np

print("Downloading sashankgarg23/crop-dataset via kagglehub...")
path = kagglehub.dataset_download("sashankgarg23/crop-dataset")
print("Downloaded to:", path)

files = os.listdir(path)
print("Files in dataset:", files)

for f in files:
    if f.endswith(".csv"):
        full_path = os.path.join(path, f)
        print(f"\n=================== Inspecting {f} ===================")
        print(f"File size: {os.path.getsize(full_path):,} bytes")
        df = pd.read_csv(full_path)
        print(f"Shape: {df.shape}")
        print("Columns:", list(df.columns))
        print("Data types:\n", df.dtypes)
        print("Missing values:\n", df.isnull().sum())
        print("Exact duplicates:", df.duplicated().sum())
        
        # Check target
        label_col = [c for c in df.columns if c.lower() in ['label', 'crop']][0]
        crops = df[label_col].value_counts()
        print(f"Total unique classes: {len(crops)}")
        print("Crops breakdown:\n", crops)
        
        # Statistical summary
        num_cols = df.select_dtypes(include=[np.number]).columns.tolist()
        print("\nNumeric Summary:\n", df[num_cols].describe().T[['mean', 'std', 'min', 'max']])
        
        # Forensic test: check for linspace or constant step sizes
        print("\n--- Linspace / Synthetic Step Forensic Check ---")
        for col in num_cols:
            diffs = np.diff(np.sort(df[col].unique()))
            unique_diffs = np.unique(np.round(diffs, 6))
            print(f"Feature '{col}': {len(df[col].unique())} unique values, min step={diffs.min() if len(diffs)>0 else 0:.4f}, max step={diffs.max() if len(diffs)>0 else 0:.4f}")
