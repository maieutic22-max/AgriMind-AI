import urllib.request
import json
import pandas as pd

url = "https://api.github.com/repos/kendergee/India_Crop_Prediction/contents/Dataset_Origin/Many_Crops"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})

resp = urllib.request.urlopen(req)
items = json.loads(resp.read())

print(f"Total crop CSV files: {len(items)}")
total_rows = 0
crop_rows = {}

for it in items:
    if it['name'].endswith('.csv'):
        # Just head check or read
        download_url = it['download_url']
        try:
            df = pd.read_csv(download_url)
            total_rows += len(df)
            crop_name = it['name'].replace('_data.csv', '')
            crop_rows[crop_name] = len(df)
        except Exception as e:
            print(f"Error on {it['name']}: {e}")

print(f"TOTAL ROWS ACROSS ALL CROPS: {total_rows:,}")
print("Columns of first file:", list(df.columns))
print("Sample crop counts (top 10):")
for c, cnt in sorted(crop_rows.items(), key=lambda x: x[1], reverse=True)[:10]:
    print(f"  {c:<25}: {cnt:,} rows")
