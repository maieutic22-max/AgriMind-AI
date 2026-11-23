import os
import kagglehub
import pandas as pd
import numpy as np

targets = [
    "patelris/crop-production-in-india",
    "rajsahu/indian-historical-crop-yield-and-weather-data"
]

print("=" * 80)
print("INSPECTING ADVANCED INDIAN CROP YIELD & WEATHER CANDIDATES")
print("=" * 80)

for slug in targets:
    print(f"\n>>> Checking: {slug}")
    try:
        path = kagglehub.dataset_download(slug)
        print(f"    Downloaded to: {path}")
        files = [f for f in os.listdir(path) if f.endswith(".csv")]
        print(f"    CSV files: {files}")
        for f in files:
            fp = os.path.join(path, f)
            sz = os.path.getsize(fp)
            print(f"\n    --- {f} ({sz:,} bytes) ---")
            df = pd.read_csv(fp, nrows=10)
            with open(fp, 'r', encoding='utf-8', errors='ignore') as fl:
                total_lines = sum(1 for _ in fl) - 1
            print(f"    Total Rows: {total_lines:,}")
            print(f"    Columns ({len(df.columns)}): {list(df.columns)}")
            print(f"    First 2 rows:\n{df.head(2).T}")
    except Exception as e:
        print(f"    Error on {slug}: {e}")
