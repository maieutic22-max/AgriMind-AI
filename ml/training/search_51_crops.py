import urllib.request
import urllib.parse
import json

queries = ['sashankgarg23', 'sashank garg', 'crop-dataset 51', 'crop recommendation 51']
for q in queries:
    url = f"https://api.github.com/search/repositories?q={urllib.parse.quote(q)}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req) as r:
            data = json.loads(r.read())
            print(f"=== Query: {q} (Total: {data.get('total_count', 0)}) ===")
            for item in data.get('items', [])[:5]:
                print(f"  {item['full_name']}: {item['description']}")
    except Exception as e:
        print(f"Error for {q}: {e}")
