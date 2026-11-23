import urllib.request
import json
import pandas as pd

def inspect_repo_path(repo, path=""):
    url = f"https://api.github.com/repos/{repo}/contents/{path}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req) as resp:
            items = json.loads(resp.read())
            for it in items:
                name = it.get('name')
                sz = it.get('size', 0)
                download_url = it.get('download_url')
                item_type = it.get('type')
                if item_type == 'file' and name.endswith('.csv'):
                    print(f"[{repo}] File: {it['path']} ({sz:,} bytes) -> {download_url}")
                elif item_type == 'dir':
                    inspect_repo_path(repo, it['path'])
    except Exception as e:
        print(f"Error {repo} {path}: {e}")

print("=== Scanning Repositories ===")
inspect_repo_path("kendergee/India_Crop_Prediction")
inspect_repo_path("jiteshpabla/crop_yield_prediction")
inspect_repo_path("SushantaSharma2002/ICRISAT-District-Level-Agricultural-Data")

# Also inspect karnataka.csv
print("\n=== Inspecting karnataka.csv ===")
karn_url = "https://raw.githubusercontent.com/FeryEsfah/karnataka-crop-yield-eda/main/karnataka.csv"
try:
    df_karn = pd.read_csv(karn_url, nrows=5)
    print("Karnataka columns:", list(df_karn.columns))
    print(df_karn.head(2).T)
except Exception as e:
    print("Error loading karnataka:", e)
