import urllib.request
import urllib.parse
import json

queries = [
    "crop_production.csv",
    "crop yield prediction india dataset",
    "ICRISAT district level data",
    "india crop yield rainfall"
]

print("=" * 80)
print("SEARCHING GITHUB FOR OPEN-ACCESS INDIAN CROP YIELD DATASETS")
print("=" * 80)

for q in queries:
    url = f"https://api.github.com/search/repositories?q={urllib.parse.quote(q)}&sort=stars"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read())
            print(f"\nQuery: '{q}' (Count: {data.get('total_count', 0)})")
            for item in data.get('items', [])[:4]:
                name = item['full_name']
                desc = item['description']
                stars = item['stargazers_count']
                print(f"  - {name} ({stars} stars): {desc}")
    except Exception as e:
        print(f"Error on {q}: {e}")
