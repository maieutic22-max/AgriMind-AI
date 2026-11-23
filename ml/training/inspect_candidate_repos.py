import urllib.request
import json
import pandas as pd
import io

repos = [
    "Henilshingala/crop-recommendation-system",
    "Dinesh2226/CROP-FERTILIZER-",
    "Krishna29-web/Crop_and_fertilizer_with_usage-through-dataset",
    "kunshins/Crop-Fertilizer-Analysis",
    "NihalMishra3009/Subeej"
]

def check_repo_contents(repo, path=""):
    url = f"https://api.github.com/repos/{repo}/contents/{path}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req) as resp:
            items = json.loads(resp.read().decode())
            for item in items:
                name = item["name"]
                size = item.get("size", 0)
                download_url = item.get("download_url")
                if item["type"] == "file" and (name.endswith(".csv") or "crop" in name.lower() or "dataset" in name.lower()):
                    print(f"  [FILE] {repo}/{path}/{name} (size: {size} bytes)")
                    if download_url and name.endswith(".csv") and size > 10000:
                        try:
                            # Read first lines
                            df = pd.read_csv(download_url, nrows=5)
                            print(f"         Columns: {list(df.columns)}")
                            # Get line count roughly
                        except Exception as e:
                            print(f"         Error previewing: {e}")
                elif item["type"] == "dir" and any(k in name.lower() for k in ["data", "dataset", "ml", "model", "backend", "server"]):
                    check_repo_contents(repo, item["path"])
    except Exception as e:
        print(f"Error checking {repo}/{path}: {e}")

for r in repos:
    print(f"\n=== Inspecting {r} ===")
    check_repo_contents(r)
