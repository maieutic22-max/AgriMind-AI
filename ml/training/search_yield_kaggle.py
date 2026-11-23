import urllib.request
import urllib.parse
import json

query = "crop yield india"
url = f"https://www.kaggle.com/api/v1/datasets/list?search={urllib.parse.quote(query)}&sortBy=hottest"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
try:
    with urllib.request.urlopen(req) as r:
        data = json.loads(r.read())
        print(f"Total results: {len(data)}")
        for d in data[:12]:
            ref = d.get('ref')
            title = d.get('title')
            bytes_sz = d.get('totalBytes', 0)
            votes = d.get('voteCount')
            print(f"- Slug: {ref}\n  Title: {title} | Size: {bytes_sz:,} bytes | Votes: {votes}")
except Exception as e:
    print("Error querying Kaggle API:", e)
