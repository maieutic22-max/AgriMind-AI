import urllib.request
import json

def list_contents(repo, path=""):
    url = f"https://api.github.com/repos/{repo}/contents/{path}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req) as resp:
            items = json.loads(resp.read())
            if isinstance(items, list):
                for item in items:
                    print(f"{item['type']}: {item['path']} ({item.get('size', 0)} bytes)")
                    if item['type'] == 'dir' and not item['path'].startswith('.'):
                        list_contents(repo, item['path'])
            elif isinstance(items, dict):
                print(f"{items.get('type')}: {items.get('path')}")
    except Exception as e:
        print(f"Error {path}: {e}")

list_contents("Henilshingala/crop-recommendation-system")
