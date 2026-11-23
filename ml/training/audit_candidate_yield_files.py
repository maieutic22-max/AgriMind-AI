import urllib.request
import pandas as pd
import io

# 1. Inspect karnataka.csv
print("=" * 80)
print("AUDITING KARNATAKA.CSV")
print("=" * 80)
karn_url = "https://raw.githubusercontent.com/FeryEsfah/karnataka-crop-yield-eda/main/karnataka.csv"
try:
    df_karn = pd.read_csv(karn_url)
    print(f"Total Rows: {len(df_karn):,}")
    print(f"Columns: {list(df_karn.columns)}")
    print("Null values:\n", df_karn.isnull().sum())
    print(f"Duplicates: {df_karn.duplicated().sum()}")
    print("\nUnique values summary:")
    for col in df_karn.columns:
        print(f"  {col:<15}: {df_karn[col].nunique()} unique (e.g. {df_karn[col].unique()[:5]})")
    print("\nCrops count:\n", df_karn['Crops'].value_counts())
    print("\nLocations:\n", df_karn['Location'].value_counts())
    print("\nNumeric summary:\n", df_karn.describe().T[['mean', 'std', 'min', 'max']])
except Exception as e:
    print("Error on karnataka:", e)

# 2. Inspect kendergee Rice_data.csv
print("\n" + "=" * 80)
print("AUDITING KENDERGEE RICE_DATA.CSV")
print("=" * 80)
rice_url = "https://raw.githubusercontent.com/kendergee/India_Crop_Prediction/main/Dataset_Origin/Many_Crops/Rice_data.csv"
try:
    df_rice = pd.read_csv(rice_url)
    print(f"Total Rows: {len(df_rice):,}")
    print(f"Columns: {list(df_rice.columns)}")
    print(df_rice.head(3).T)
    print(f"Unique states: {df_rice['State_Name'].nunique() if 'State_Name' in df_rice.columns else 'N/A'}")
except Exception as e:
    print("Error on kendergee:", e)
