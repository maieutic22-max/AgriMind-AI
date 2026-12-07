# Satellite Scan — Copernicus Data Space Setup & Threshold Defaults

The **Satellite Scan** feature compares greenness (NDVI) across two real **Sentinel-2 L2A** satellite captures for a farmer's verified **WGS84** field polygon and highlights connected patches that became less green so farmers know where to inspect first.

---

## 1. Obtaining Copernicus Data Space Credentials (Free Tier)

1. Sign in or create a free account on the [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/).
2. Navigate to **Dashboard → User Settings → OAuth clients** and click **Create new**.
3. Give the client a name (e.g., `agrimind-satellite-scan`) and keep it confidential (Backend Client Credentials flow).
4. Copy the generated **Client ID** and **Client Secret**.

---

## 2. Backend Environment Configuration

Add the OAuth credentials strictly to `backend/.env` (never expose them in `frontend/.env` or commit real secrets to Git):

```env
COPERNICUS_CLIENT_ID=your-client-id-here
COPERNICUS_CLIENT_SECRET=your-client-secret-here
COPERNICUS_TOKEN_URL=https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token
COPERNICUS_CATALOG_URL=https://sh.dataspace.copernicus.eu/api/v1/catalog/1.0.0/search
COPERNICUS_PROCESS_URL=https://sh.dataspace.copernicus.eu/api/v1/process
```

> [!NOTE]
> Example placeholders without secrets are already included in `backend/.env.example` and the root `.env.example`.

---

## 3. Configurable Analysis Thresholds & Defaults

All comparison thresholds are configurable via environment variables or per-scan parameters on the UI (`Thresholds` panel):

| Setting | Default | Description |
| :--- | :--- | :--- |
| `SATELLITE_LOOKBACK_DAYS` | `90` | Days prior to today searched in Sentinel-2 L2A Catalog. |
| `SATELLITE_MAX_SCENE_CLOUD_PCT` | `35.0` | Maximum tile-level `eo:cloud_cover` accepted during Catalog search. |
| `SATELLITE_MIN_USABLE_COVERAGE_PCT` | `50.0` | Minimum percentage of in-field pixels that must be cloud-free on **both** dates. |
| `SATELLITE_MIN_USABLE_PIXELS` | `15` | Minimum absolute count of mutually usable in-field pixels required for comparison. |
| `SATELLITE_NDVI_DROP_THRESHOLD` | `0.15` | Minimum decrease (`NDVI_previous - NDVI_latest`) required to flag a pixel as less green. |
| `SATELLITE_MIN_BASELINE_NDVI` | `0.20` | Minimum earlier NDVI so bare soil / fallow noise is not falsely flagged. |
| `SATELLITE_MIN_PATCH_PIXELS` | `3` | Minimum 8-connected pixel cluster size (~300 m² at 10m resolution) to filter noisy speckles. |
| `SATELLITE_MAX_PATCHES` | `10` | Maximum inspection spots highlighted per scan, ranked by severity × size. |
| `SATELLITE_RESOLUTION_M` | `10.0` | Target grid resolution (meters) matching Sentinel-2 B04/B08 native 10m resolution. |
| `SATELLITE_MIN_CAPTURE_GAP_DAYS` | `1` | Minimum days between the previous and latest usable captures. |
| `SATELLITE_ACQUISITION_WINDOW_SECONDS` | `15` | Half-width in seconds around the Catalog acquisition timestamp (`+/-15s`) to isolate a single acquisition in Processing API. |

---

## 4. Safeguards & Quota Preservation

- **Spatial Isolation:** Digital Twin local scene layout coordinates (`polygon_coords` in meters) are strictly separated from real-world WGS84 GeoJSON field polygons (`gps_boundary_geojson`) and are never sent to Copernicus.
- **Acquisition-Level Capture Integrity:** Each Sentinel Hub Process API request targets the selected Catalog acquisition using a narrow timestamp window (`+/-15` seconds around `capture_datetime`), `Mosaicking.TILE`, and `Accept: application/tar` returning `userdata.json` so returned scene metadata is verified against the expected timestamp and MGRS tile before comparison.
- **Cloud & Shadow Exclusion:** Scene Classification Layer (`SCL`) classes `0` (No Data), `1` (Saturated), `2` (Dark/Cast Shadows), `3` (Cloud Shadows), `8` (Cloud Medium), `9` (Cloud High), `10` (Cirrus), and `11` (Snow/Ice) as well as `dataMask == 0` are excluded on both dates before computing statistics.
- **Scan Caching:** Results are cached in PostgreSQL keyed by `(field_id, boundary_hash, latest_capture_id, previous_capture_id, thresholds)`. Reopening a scan or re-running when no newer capture exists consumes zero Process API quota.
