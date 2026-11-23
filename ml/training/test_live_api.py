import urllib.request
import json

url = "http://127.0.0.1:8000/api/v1/crops/recommend"
payload = {
    "nitrogen": 90.0,
    "phosphorus": 42.0,
    "potassium": 43.0,
    "temperature": 20.8,
    "humidity": 82.0,
    "ph": 6.5,
    "rainfall": 202.9
}
req = urllib.request.Request(
    url,
    data=json.dumps(payload).encode("utf-8"),
    headers={"Content-Type": "application/json"}
)
with urllib.request.urlopen(req) as resp:
    data = json.loads(resp.read().decode())
    print("HTTP STATUS:", resp.status)
    print("STATUS ENVELOPE:", data["status"])
    print("TOP CROP:", data["data"]["top_crop"]["crop_name"], f"({data['data']['top_crop']['confidence_percentage']}%)")
    print("\nTOP RECOMMENDATIONS:")
    for item in data["data"]["top_3_recommendations"]:
        print(f"  Rank {item['rank']}: {item['crop_name']} ({item['confidence_percentage']}%) - {item['suitability']}")
        print(f"    Explanation: {item['agronomic_reason'][:100]}...")
