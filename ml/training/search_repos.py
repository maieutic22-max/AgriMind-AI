import urllib.request
import json

queries = [
    "crop+recommendation+dataset",
    "crop+recommendation+51",
    "crop+and+fertilizer+dataset"
]

for q in queries:
    url = f"https://api.github.com/search/repositories?q={q}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode())
            print(f"=== Query: {q} (Total: {data.get('total_count', 0)}) ===")
            for item in data.get("items", [])[:6]:
                print(f"  {item['full_name']} -> {item.get('description', '')[:70]}")
    except Exception as e:
        print(f"Error for {q}: {e}")
