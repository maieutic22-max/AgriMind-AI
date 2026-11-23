import pandas as pd
import numpy as np

csv_path = 'ml/datasets/experimental/real_world_ml_dataset.csv'
df = pd.read_csv(csv_path)

print('=== SHAPE & INFO ===')
print(f'Rows: {df.shape[0]:,}, Columns: {df.shape[1]}')
print('\n=== COLUMNS & DTYPES ===')
for col, dt in df.dtypes.items():
    print(f'  {col:20s}: {dt}')

print('\n=== MISSING VALUES ===')
nulls = df.isnull().sum()
if nulls.sum() > 0:
    print(nulls[nulls > 0])
else:
    print('Zero missing values in all columns!')

print('\n=== DUPLICATE ANALYSIS ===')
full_dups = df.duplicated().sum()
print(f'Exact full duplicates (all 23 cols): {full_dups:,} ({full_dups/len(df)*100:.2f}%)')

core_features = ['n', 'p', 'k', 'temperature', 'humidity', 'ph', 'rainfall']
core_dups = df.duplicated(subset=core_features).sum()
print(f'Duplicates on core features (N,P,K,Temp,Hum,pH,Rain): {core_dups:,} ({core_dups/len(df)*100:.2f}%)')

no_prod_features = ['n', 'p', 'k', 'temperature', 'humidity', 'ph', 'rainfall', 'season', 'soil_type', 'irrigation', 'state_encoded', 'district_encoded']
no_prod_dups = df.duplicated(subset=no_prod_features).sum()
print(f'Duplicates on features without (yield, area, production): {no_prod_dups:,} ({no_prod_dups/len(df)*100:.2f}%)')

print('\n=== CROP DISTRIBUTION ===')
print(df['crop'].value_counts())

print('\n=== UNIQUE GEOGRAPHY ===')
print(f'Unique states encoded:    {df["state_encoded"].nunique()}')
print(f'Unique districts encoded: {df["district_encoded"].nunique()}')

print('\n=== UNIQUE SOIL TYPES & SEASONS ===')
print('Soil type values:', df['soil_type'].value_counts().to_dict())
print('Season values:   ', df['season'].value_counts().to_dict())
print('Irrigation values:', df['irrigation'].value_counts().to_dict())

print('\n=== MAPPING OF N TO CROPS ===')
for n_val, group in df.groupby('n'):
    crops = list(group['crop'].unique())
    print(f'n = {n_val:5.2f} -> Crops ({len(crops)}): {crops}')

print('\n=== MAPPING OF (N, P, K) TUPLE TO CROPS ===')
for npk, group in df.groupby(['n', 'p', 'k']):
    crops = list(group['crop'].unique())
    print(f'NPK = {npk} -> Crops ({len(crops)}): {crops}')

