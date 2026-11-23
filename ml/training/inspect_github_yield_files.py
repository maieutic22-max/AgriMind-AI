import urllib.request
import json
import os

repos = [
    "jiteshpabla/crop_yield_prediction",
    "SushantaSharma2002/ICRISAT-District-Level-Agricultural-Data",
    "FeryEsfah/karnataka-crop-yield-eda",
    "kendergee/India_Crop_Prediction"
]

print("=" * 80)
print("INSPECTING GITHUB REPOSITORIES FOR CROP YIELD CSV FILES")
print("=" * 80)

for repo in repos:
    url = f"https://api.github.com/repos/{repo}/contents"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req) as resp:
            items = json.loads(resp.read())
            print(f"\n>>> Repository: {repo}")
            for it in items:
                name = it.get('name')
                sz = it.get('size', 0)
                download_url = it.get('download_url')
                if name.endswith('.csv') or name.endswith('.zip') or it.get('type') == 'dir':
                    print(f"    {it.get('type')}: {name} ({sz:,} bytes) -> {download_url}")
    except Exception as e:
        print(f"Error inspecting {repo}: {e}")
