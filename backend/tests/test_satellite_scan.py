"""
Focused tests for Satellite Scan feature:
- WGS84 GeoJSON field boundary validation (and Digital Twin local meter rejection)
- Cloud / cloud-shadow / dataMask pixel exclusion and NDVI drop clustering
- Single-date capture isolation & capture-date recording
- Quota-preserving scan caching and stale-boundary invalidation
- Field ownership enforcement across boundary, scan, observation, and photo endpoints
"""

import io
import json
import tarfile
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

import numpy as np
import pytest
import tifffile
from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.database.connection import check_database_connection, init_db
from app.main import app
from app.modules.satellite_scan.analyzer import compare_ndvi_captures, SatelliteThresholds
from app.modules.satellite_scan.copernicus_client import (
    CaptureBandsResult,
    CaptureCandidate,
    CopernicusClient,
    CopernicusProviderError,
)
from app.modules.satellite_scan.geometry import (
    InvalidFieldBoundaryError,
    compute_grid_spec,
    rasterize_polygon_mask,
    validate_wgs84_polygon,
)
from app.modules.satellite_scan.service import SatelliteScanService

if check_database_connection()[0]:
    init_db()

client = TestClient(app)


VALID_FIELD_POLYGON: Dict[str, Any] = {
    "type": "Polygon",
    "coordinates": [
        [
            [75.0050, 15.4580],
            [75.0080, 15.4580],
            [75.0080, 15.4610],
            [75.0050, 15.4610],
            [75.0050, 15.4580],
        ]
    ],
}

EDITED_FIELD_POLYGON: Dict[str, Any] = {
    "type": "Polygon",
    "coordinates": [
        [
            [75.0052, 15.4582],
            [75.0082, 15.4582],
            [75.0082, 15.4612],
            [75.0052, 15.4612],
            [75.0052, 15.4582],
        ]
    ],
}

VALID_TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01"
    b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)


@pytest.fixture
def user_a_headers():
    return {"Authorization": f"Bearer {create_access_token(subject=str(uuid.uuid4()))}"}


@pytest.fixture
def user_b_headers():
    return {"Authorization": f"Bearer {create_access_token(subject=str(uuid.uuid4()))}"}


def _make_tiff_bytes(bands: np.ndarray) -> bytes:
    buf = io.BytesIO()
    tifffile.imwrite(buf, bands.astype(np.float32))
    return buf.getvalue()


def _make_tar_response(bands: np.ndarray, userdata: Dict[str, Any]) -> bytes:
    tiff_data = _make_tiff_bytes(bands)
    json_data = json.dumps(userdata).encode("utf-8")
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w") as tf:
        t_info = tarfile.TarInfo(name="default.tif")
        t_info.size = len(tiff_data)
        tf.addfile(t_info, io.BytesIO(tiff_data))

        j_info = tarfile.TarInfo(name="userdata.json")
        j_info.size = len(json_data)
        tf.addfile(j_info, io.BytesIO(json_data))
    return out.getvalue()


def _create_farm_and_field(headers: Dict[str, str], with_twin_local_coords: bool = True):
    farm_res = client.post(
        "/api/v1/farms",
        json={
            "name": "Dharwad Test Farm",
            "location_name": "Dharwad, Karnataka",
            "latitude": 15.4595,
            "longitude": 75.0065,
            "total_acres": 5.0,
            "plots": [
                {
                    "name": "North Maize Plot",
                    "area_acres": 2.5,
                    "soil_type": "Medium Black Clay Loam",
                    "polygon_coords": (
                        [[-38.0, -21.0], [-22.0, -21.0], [-22.0, -7.0], [-38.0, -7.0]]
                        if with_twin_local_coords
                        else None
                    ),
                }
            ],
        },
        headers=headers,
    )
    assert farm_res.status_code == 201
    farm = farm_res.json()["data"]
    return farm["id"], farm["plots"][0]["id"]


def test_wgs84_geometry_validation_and_rejection():
    valid = validate_wgs84_polygon(VALID_FIELD_POLYGON)
    assert valid["area_acres"] > 10.0
    assert len(valid["boundary_hash"]) == 64

    # Self-intersecting bowtie polygon rejected
    bowtie = {
        "type": "Polygon",
        "coordinates": [
            [[75.0, 15.0], [75.01, 15.01], [75.01, 15.0], [75.0, 15.01], [75.0, 15.0]]
        ],
    }
    with pytest.raises(InvalidFieldBoundaryError, match="cross each other"):
        validate_wgs84_polygon(bowtie)

    # Out-of-range longitude rejected
    out_of_bounds = {
        "type": "Polygon",
        "coordinates": [[[190.0, 15.0], [190.01, 15.0], [190.01, 15.01], [190.0, 15.0]]],
    }
    with pytest.raises(InvalidFieldBoundaryError, match="outside valid WGS84"):
        validate_wgs84_polygon(out_of_bounds)

    # Raw array (such as Digital Twin local meters) rejected
    with pytest.raises(InvalidFieldBoundaryError, match="GeoJSON Polygon object"):
        validate_wgs84_polygon([[-38.0, -21.0], [-22.0, -21.0], [-22.0, -7.0], [-38.0, -7.0]])


def test_digital_twin_layout_coords_never_reused_as_gps(user_a_headers):
    _, field_id = _create_farm_and_field(user_a_headers, with_twin_local_coords=True)

    # Overview must show NO confirmed boundary even though Digital Twin local polygon_coords exist
    ov = client.get(f"/api/v1/satellite-scan/fields/{field_id}", headers=user_a_headers)
    assert ov.status_code == 200
    data = ov.json()["data"]
    assert data["has_confirmed_boundary"] is False
    assert data["farm_latitude"] == pytest.approx(15.4595, rel=1e-4)
    assert data["farm_longitude"] == pytest.approx(75.0065, rel=1e-4)

    # Attempting to run scan without confirmed WGS84 boundary fails with 400
    scan_res = client.post(f"/api/v1/satellite-scan/fields/{field_id}/scans", json={}, headers=user_a_headers)
    assert scan_res.status_code == 400
    assert "boundary" in scan_res.json()["detail"].lower()


def test_cloud_masking_and_patch_filtering():
    """
    Verify:
    1. Clouds (SCL 8, 9), cloud shadows (SCL 3), cirrus (SCL 10), nodata (dataMask=0) are masked out.
    2. A cloud-masked area with fake low B08 does NOT produce false patches.
    3. Isolated 1-2 noisy pixels with large drop are filtered out (min_patch_pixels=3).
    4. Connected >= 3-pixel patch with drop >= 0.15 is detected with exact prompt message.
    """
    validated = validate_wgs84_polygon(VALID_FIELD_POLYGON)
    grid_spec = compute_grid_spec(validated["bbox"], target_resolution_m=10.0)
    h, w = grid_spec["height"], grid_spec["width"]
    in_field = rasterize_polygon_mask(validated["geojson"], validated["bbox"], w, h)

    # Healthy vegetated field on both dates: B04=0.05, B08=0.35 -> NDVI = (0.35-0.05)/0.40 = 0.75
    prev = np.zeros((h, w, 4), dtype=np.float32)
    prev[:, :, 0] = 0.05
    prev[:, :, 1] = 0.35
    prev[:, :, 2] = 4.0  # SCL Vegetation
    prev[:, :, 3] = 1.0  # dataMask valid

    latest = prev.copy()

    # Add a 2x2 connected patch (4 pixels >= min_patch_pixels=3) near center with NDVI drop:
    # B04=0.15, B08=0.25 -> NDVI = 0.10/0.40 = 0.25 (drop = 0.75 - 0.25 = 0.50)
    cy, cx = h // 2, w // 2
    latest[cy : cy + 2, cx : cx + 2, 0] = 0.15
    latest[cy : cy + 2, cx : cx + 2, 1] = 0.25

    # Add an isolated single noisy pixel in a corner inside the field
    latest[2, 2, 0] = 0.20
    latest[2, 2, 1] = 0.22  # NDVI drop ~0.70, but only 1 pixel -> must be filtered

    # Add a 3x3 cloud shadow/cloud region in latest with corrupted B08=0.01 (NDVI ~ -0.66 if unmasked!)
    latest[4:7, 4:7, 0] = 0.30
    latest[4:7, 4:7, 1] = 0.01
    latest[4:7, 4:7, 2] = 9.0  # SCL High probability cloud

    result = compare_ndvi_captures(
        bands_previous=prev,
        bands_latest=latest,
        in_field_mask=in_field,
        grid_spec=grid_spec,
        thresholds=SatelliteThresholds(ndvi_drop_threshold=0.15, min_patch_pixels=3),
    )

    assert result["status"] == "COMPLETED"
    assert len(result["patches"]) == 1
    patch = result["patches"][0]
    assert patch["pixel_count"] == 4
    assert patch["mean_ndvi_drop"] == pytest.approx(0.50, abs=0.02)
    assert patch["prompt_message"] == "This patch looks less green than in the previous image. Check here first."


def test_insufficient_usable_pixels_when_cloudy():
    validated = validate_wgs84_polygon(VALID_FIELD_POLYGON)
    grid_spec = compute_grid_spec(validated["bbox"], target_resolution_m=10.0)
    h, w = grid_spec["height"], grid_spec["width"]
    in_field = rasterize_polygon_mask(validated["geojson"], validated["bbox"], w, h)

    prev = np.zeros((h, w, 4), dtype=np.float32)
    prev[:, :, 0] = 0.05
    prev[:, :, 1] = 0.35
    prev[:, :, 2] = 4.0
    prev[:, :, 3] = 1.0

    # Latest is 80% covered by clouds (SCL=8) and cloud shadows (SCL=3)
    latest = prev.copy()
    latest[: int(h * 0.8), :, 2] = 8.0

    result = compare_ndvi_captures(
        bands_previous=prev,
        bands_latest=latest,
        in_field_mask=in_field,
        grid_spec=grid_spec,
        thresholds=SatelliteThresholds(min_usable_coverage_pct=50.0, min_usable_pixels=15),
    )
    assert result["status"] == "INSUFFICIENT_USABLE_PIXELS"
    assert result["usable_coverage_pct"] < 50.0


def test_end_to_end_mocked_scan_caching_boundary_edit_and_ownership(monkeypatch, user_a_headers, user_b_headers):
    """
    Verify complete Satellite Scan flow with mocked Copernicus responses:
    - Save WGS84 boundary
    - Run scan -> single-date Process API requests -> highlights patch
    - Re-run / reopen scan -> CACHED_HIT -> zero additional Process API calls
    - Failed refresh keeps last_successful_scan intact for same boundary
    - Editing boundary clears cached scan and requires fresh comparison
    - Save observation + photo and enforce strict 403 cross-user isolation on every endpoint
    """
    _, field_id = _create_farm_and_field(user_a_headers)

    # Save boundary as User A
    b_res = client.put(
        f"/api/v1/satellite-scan/fields/{field_id}/boundary",
        json={"boundary_geojson": VALID_FIELD_POLYGON},
        headers=user_a_headers,
    )
    assert b_res.status_code == 200
    assert b_res.json()["data"]["has_confirmed_boundary"] is True

    dt_latest = datetime(2026, 11, 25, 5, 30, tzinfo=timezone.utc)
    dt_prev = datetime(2026, 11, 10, 5, 30, tzinfo=timezone.utc)

    process_calls: List[str] = []

    class MockCopernicusClient:
        def is_configured(self) -> bool:
            return True

        def search_captures(self, polygon_geojson, start_dt, end_dt, max_cloud_cover_pct=35.0, limit=40):
            return [
                CaptureCandidate("S2A_20261125", dt_latest, "2026-11-25", 4.2),
                CaptureCandidate("S2B_20261110", dt_prev, "2026-11-10", 8.1),
            ]

        def fetch_capture_bands(self, polygon_geojson, bbox, width, height, capture=None, capture_date_str=None, **kwargs):
            date_str = capture.capture_date_str if capture else capture_date_str
            cap_id = capture.capture_id if capture else date_str
            process_calls.append(date_str)
            arr = np.zeros((height, width, 4), dtype=np.float32)
            arr[:, :, 0] = 0.06
            arr[:, :, 1] = 0.36  # NDVI ~ 0.714
            arr[:, :, 2] = 4.0
            arr[:, :, 3] = 1.0
            if date_str == "2026-11-25":
                cy, cx = height // 2, width // 2
                arr[cy : cy + 3, cx : cx + 3, 0] = 0.18
                arr[cy : cy + 3, cx : cx + 3, 1] = 0.28  # NDVI = 0.10/0.46 ~ 0.217 (drop ~0.50)
            return CaptureBandsResult(
                bands=arr,
                scene_metadata={
                    "expected_capture_id": cap_id,
                    "verified_capture_date": date_str,
                    "verified_capture_datetime": capture.capture_datetime.isoformat() if capture else None,
                    "primary_tile_date": capture.capture_datetime.isoformat() if capture else None,
                },
            )

    # Inject MockCopernicusClient into CopernicusClient instantiation inside service
    import app.modules.satellite_scan.service as sat_svc_mod
    monkeypatch.setattr(sat_svc_mod, "CopernicusClient", MockCopernicusClient)

    # 1. Run first scan
    res1 = client.post(f"/api/v1/satellite-scan/fields/{field_id}/scans", json={}, headers=user_a_headers)
    assert res1.status_code == 200
    body1 = res1.json()["data"]
    assert body1["outcome"] == "COMPLETED"
    scan = body1["scan"]
    scan_id = scan["id"]
    assert scan["latest_capture_date"].startswith("2026-11-25")
    assert scan["previous_capture_date"].startswith("2026-11-10")
    assert len(scan["patches"]) == 1
    patch_id = scan["patches"][0]["id"]
    assert set(process_calls) == {"2026-11-25", "2026-11-10"}
    assert len(process_calls) == 2

    # 2. Re-open overview -> 0 Process API calls
    ov_res = client.get(f"/api/v1/satellite-scan/fields/{field_id}", headers=user_a_headers)
    assert ov_res.status_code == 200
    assert ov_res.json()["data"]["last_successful_scan"]["id"] == scan_id
    assert len(process_calls) == 2

    # 3. Re-run scan for same captures/boundary -> CACHED_HIT, still 0 extra Process API calls
    res2 = client.post(f"/api/v1/satellite-scan/fields/{field_id}/scans", json={}, headers=user_a_headers)
    assert res2.status_code == 200
    assert res2.json()["data"]["outcome"] == "CACHED_HIT"
    assert res2.json()["data"]["scan"]["id"] == scan_id
    assert len(process_calls) == 2

    # 4. Save inspection observation with PNG photo
    obs_res = client.post(
        f"/api/v1/satellite-scan/fields/{field_id}/scans/{scan_id}/observations",
        data={"note": "Checked spot #1: clogged dripper on row 6.", "patch_id": patch_id},
        files={"photo": ("spot1.png", VALID_TINY_PNG, "image/png")},
        headers=user_a_headers,
    )
    assert obs_res.status_code == 201
    obs_data = obs_res.json()["data"]
    obs_id = obs_data["id"]
    assert obs_data["has_photo"] is True

    # Owner can view photo
    photo_ok = client.get(f"/api/v1/satellite-scan/observations/{obs_id}/photo", headers=user_a_headers)
    assert photo_ok.status_code == 200
    assert photo_ok.headers["content-type"] == "image/png"

    # 5. Cross-user authorization enforcement on ALL Satellite Scan endpoints
    assert client.get(f"/api/v1/satellite-scan/fields/{field_id}", headers=user_b_headers).status_code == 403
    assert client.put(
        f"/api/v1/satellite-scan/fields/{field_id}/boundary",
        json={"boundary_geojson": VALID_FIELD_POLYGON},
        headers=user_b_headers,
    ).status_code == 403
    assert client.post(f"/api/v1/satellite-scan/fields/{field_id}/scans", json={}, headers=user_b_headers).status_code == 403
    assert client.get(f"/api/v1/satellite-scan/fields/{field_id}/scans/{scan_id}", headers=user_b_headers).status_code == 403
    assert client.post(
        f"/api/v1/satellite-scan/fields/{field_id}/scans/{scan_id}/observations",
        data={"note": "Unauthorized observation"},
        headers=user_b_headers,
    ).status_code == 403
    assert client.get(f"/api/v1/satellite-scan/fields/{field_id}/observations", headers=user_b_headers).status_code == 403
    assert client.get(f"/api/v1/satellite-scan/observations/{obs_id}/photo", headers=user_b_headers).status_code == 403

    # Unauthenticated photo access rejected with 401
    assert client.get(f"/api/v1/satellite-scan/observations/{obs_id}/photo").status_code == 401

    # 6. Provider error on a forced refresh preserves last_successful_scan for same boundary
    class FailingCopernicusClient(MockCopernicusClient):
        def search_captures(self, *args, **kwargs):
            raise CopernicusProviderError("Temporary provider outage", status_code=503)

    monkeypatch.setattr(sat_svc_mod, "CopernicusClient", FailingCopernicusClient)
    fail_res = client.post(
        f"/api/v1/satellite-scan/fields/{field_id}/scans",
        json={"force_refresh": True},
        headers=user_a_headers,
    )
    assert fail_res.status_code == 200
    assert fail_res.json()["data"]["outcome"] == "PROVIDER_ERROR"
    assert fail_res.json()["data"]["last_successful_scan"]["id"] == scan_id

    # 7. Editing field boundary clears cached scan and requires a fresh comparison
    edit_b_res = client.put(
        f"/api/v1/satellite-scan/fields/{field_id}/boundary",
        json={"boundary_geojson": EDITED_FIELD_POLYGON},
        headers=user_a_headers,
    )
    assert edit_b_res.status_code == 200
    ov_after_edit = client.get(f"/api/v1/satellite-scan/fields/{field_id}", headers=user_a_headers)
    assert ov_after_edit.status_code == 200
    assert ov_after_edit.json()["data"]["requires_fresh_scan"] is True
    assert ov_after_edit.json()["data"]["last_successful_scan"] is None


def test_copernicus_client_http_single_date_and_tiff_decoding(monkeypatch):
    """
    Verify CopernicusClient OAuth token exchange, Catalog STAC query,
    narrow acquisition timeRange in Processing API, TAR + userdata.json verification,
    and timestamp mismatch rejection.
    """
    import httpx

    recorded_requests: List[Dict[str, Any]] = []

    sample_arr = np.zeros((12, 12, 4), dtype=np.float32)
    sample_arr[:, :, 0] = 0.08
    sample_arr[:, :, 1] = 0.40
    sample_arr[:, :, 2] = 4.0
    sample_arr[:, :, 3] = 1.0

    returned_tile_date = "2026-11-20T05:21:00Z"

    class FakeResponse:
        def __init__(self, status_code: int, json_data: Any = None, content: bytes = b""):
            self.status_code = status_code
            self._json = json_data
            self.content = content

        def json(self):
            return self._json

    class FakeHttpClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url: str, **kwargs):
            recorded_requests.append({"url": url, "json": kwargs.get("json"), "headers": kwargs.get("headers")})
            if "openid-connect/token" in url:
                return FakeResponse(200, json_data={"access_token": "mock-token-abc", "expires_in": 600})
            if "catalog" in url:
                return FakeResponse(
                    200,
                    json_data={
                        "features": [
                            {
                                "id": "S2A_MSIL2A_20261120T052100_N0511_R062_T43PDQ",
                                "properties": {"datetime": "2026-11-20T05:21:00Z", "eo:cloud_cover": 5.0},
                            }
                        ]
                    },
                )
            if "process" in url:
                tar_bytes = _make_tar_response(
                    sample_arr,
                    userdata={
                        "tiles": [
                            {
                                "date": returned_tile_date,
                                "shId": 991234,
                                "tileOriginalId": "S2A_OPER_MSI_L2A_TL_2APS_T43PDQ",
                                "dataPath": "s3://sentinel-s2-l2a/tiles/43/P/DQ/2026/11/20/0",
                                "cloudCoverage": 5.0,
                            }
                        ]
                    },
                )
                return FakeResponse(200, content=tar_bytes)
            return FakeResponse(404)

    monkeypatch.setattr(httpx, "Client", FakeHttpClient)

    sh_client = CopernicusClient(client_id="demo-id", client_secret="demo-secret")
    start_dt = datetime(2026, 11, 1, tzinfo=timezone.utc)
    end_dt = datetime(2026, 11, 30, tzinfo=timezone.utc)
    cands = sh_client.search_captures(VALID_FIELD_POLYGON, start_dt, end_dt, max_cloud_cover_pct=35.0)
    assert len(cands) == 1
    assert cands[0].capture_date_str == "2026-11-20"
    assert cands[0].mgrs_tile == "43PDQ"

    res = sh_client.fetch_capture_bands(
        polygon_geojson=VALID_FIELD_POLYGON,
        bbox=(75.005, 15.458, 75.008, 15.461),
        width=12,
        height=12,
        capture=cands[0],
        window_seconds=15,
    )
    assert res.bands.shape == (12, 12, 4)
    assert float(res.bands[0, 0, 1]) == pytest.approx(0.40, rel=1e-4)
    assert res.scene_metadata["verified_capture_date"] == "2026-11-20"
    assert res.scene_metadata["primary_sh_id"] == 991234

    process_reqs = [r for r in recorded_requests if "process" in r["url"]]
    assert len(process_reqs) == 1
    assert process_reqs[0]["headers"]["Accept"] == "application/tar"
    tr = process_reqs[0]["json"]["input"]["data"][0]["dataFilter"]["timeRange"]
    assert tr["from"] == "2026-11-20T05:20:45Z"
    assert tr["to"] == "2026-11-20T05:21:15Z"

    # Mismatched returned scene timestamp in userdata.json must be rejected
    returned_tile_date = "2026-11-20T09:45:00Z"
    with pytest.raises(CopernicusProviderError, match="does not match selected Catalog acquisition"):
        sh_client.fetch_capture_bands(
            polygon_geojson=VALID_FIELD_POLYGON,
            bbox=(75.005, 15.458, 75.008, 15.461),
            width=12,
            height=12,
            capture=cands[0],
            window_seconds=15,
        )


def test_same_utc_day_two_acquisitions_isolation_and_cache_key(monkeypatch, user_a_headers):
    """
    Regression test with TWO acquisitions on the exact same UTC day (2026-11-25):
    - 11:20:00Z (S2A_..._PM_CLOUDY): tile-level cloud cover passes Catalog filter, but field is cloudy.
    - 05:16:59Z (S2B_..._AM_CLEAR): clear over the field with a distinct NDVI drop patch.
    Verify:
    1. Search preserves BOTH same-day acquisitions.
    2. Each Processing API call uses a narrow +/-15s window isolating the exact acquisition.
    3. Cloudy 11:20:00Z is rejected and clear 05:16:59Z on the same UTC day is selected.
    4. Selected imagery, displayed capture_id/capture_date, verified scene metadata, and cache key match.
    5. When a third same-day clear pass arrives later (14:10:00Z on 2026-11-25), the cache key
       (keyed by capture_id, not calendar date alone) does NOT collide and runs the new capture!
    """
    import httpx
    import app.modules.satellite_scan.service as sat_svc_mod

    _, field_id = _create_farm_and_field(user_a_headers)
    b_res = client.put(
        f"/api/v1/satellite-scan/fields/{field_id}/boundary",
        json={"boundary_geojson": VALID_FIELD_POLYGON},
        headers=user_a_headers,
    )
    assert b_res.status_code == 200

    # Grid dimensions for VALID_FIELD_POLYGON
    validated = validate_wgs84_polygon(VALID_FIELD_POLYGON)
    gs = compute_grid_spec(validated["bbox"], target_resolution_m=10.0)
    h, w = gs["height"], gs["width"]

    id_prev = "S2A_MSIL2A_20261110T051659_N0511_R062_T43PDQ"
    id_am_clear = "S2B_MSIL2A_20261125T051659_N0511_R062_T43PDQ"
    id_pm_cloudy = "S2A_MSIL2A_20261125T112000_N0511_R019_T43PDQ"
    id_eve_clear = "S2A_MSIL2A_20261125T141000_N0511_R019_T43PDQ"

    catalog_features_phase1 = [
        {"id": id_pm_cloudy, "properties": {"datetime": "2026-11-25T11:20:00Z", "eo:cloud_cover": 6.0}},
        {"id": id_am_clear, "properties": {"datetime": "2026-11-25T05:16:59Z", "eo:cloud_cover": 9.0}},
        {"id": id_prev, "properties": {"datetime": "2026-11-10T05:16:59Z", "eo:cloud_cover": 4.0}},
    ]
    current_catalog_features = list(catalog_features_phase1)
    process_time_ranges: List[Dict[str, str]] = []

    class SameDayMockHttpClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url: str, **kwargs):
            if "openid-connect/token" in url:
                return _SimpleResp(200, json_data={"access_token": "tok-sameday", "expires_in": 600})
            if "catalog" in url:
                return _SimpleResp(200, json_data={"features": current_catalog_features})
            if "process" in url:
                tr = kwargs["json"]["input"]["data"][0]["dataFilter"]["timeRange"]
                process_time_ranges.append(tr)
                from_ts = tr["from"]

                arr = np.zeros((h, w, 4), dtype=np.float32)
                arr[:, :, 0] = 0.06
                arr[:, :, 1] = 0.36  # NDVI ~ 0.714
                arr[:, :, 2] = 4.0
                arr[:, :, 3] = 1.0

                if from_ts == "2026-11-25T11:19:45Z":
                    # Cloudy over the entire field -> SCL = 9
                    arr[:, :, 2] = 9.0
                    tile_date = "2026-11-25T11:20:00Z"
                    tile_orig = f"{id_pm_cloudy}_TILE"
                    sh_id = 1001
                elif from_ts == "2026-11-25T05:16:44Z":
                    # Clear AM pass with a 3x3 drop patch in center (drop ~0.50)
                    cy, cx = h // 2, w // 2
                    arr[cy : cy + 3, cx : cx + 3, 0] = 0.18
                    arr[cy : cy + 3, cx : cx + 3, 1] = 0.28
                    tile_date = "2026-11-25T05:16:59Z"
                    tile_orig = f"{id_am_clear}_TILE"
                    sh_id = 1002
                elif from_ts == "2026-11-25T14:09:45Z":
                    # Later clear pass on same UTC day with larger drop patch (4x4)
                    cy, cx = h // 2, w // 2
                    arr[cy - 1 : cy + 3, cx - 1 : cx + 3, 0] = 0.20
                    arr[cy - 1 : cy + 3, cx - 1 : cx + 3, 1] = 0.25
                    tile_date = "2026-11-25T14:10:00Z"
                    tile_orig = f"{id_eve_clear}_TILE"
                    sh_id = 1003
                elif from_ts == "2026-11-10T05:16:44Z":
                    tile_date = "2026-11-10T05:16:59Z"
                    tile_orig = f"{id_prev}_TILE"
                    sh_id = 1000
                else:
                    return _SimpleResp(400, content=b"Unexpected timeRange")

                tar_bytes = _make_tar_response(
                    arr,
                    userdata={
                        "tiles": [
                            {
                                "date": tile_date,
                                "shId": sh_id,
                                "tileOriginalId": tile_orig,
                                "dataPath": "s3://sentinel-s2-l2a/tiles/43/P/DQ",
                            }
                        ]
                    },
                )
                return _SimpleResp(200, content=tar_bytes)
            return _SimpleResp(404)

    class _SimpleResp:
        def __init__(self, status_code: int, json_data: Any = None, content: bytes = b""):
            self.status_code = status_code
            self._json = json_data
            self.content = content

        def json(self):
            return self._json

    monkeypatch.setattr(httpx, "Client", SameDayMockHttpClient)
    monkeypatch.setattr(
        sat_svc_mod,
        "CopernicusClient",
        lambda: CopernicusClient(client_id="test-id", client_secret="test-secret"),
    )

    # Scan 1: Must reject cloudy 11:20Z, pick clear 05:16:59Z on same day 2026-11-25, compare vs 2026-11-10
    res1 = client.post(f"/api/v1/satellite-scan/fields/{field_id}/scans", json={}, headers=user_a_headers)
    assert res1.status_code == 200
    body1 = res1.json()["data"]
    assert body1["outcome"] == "COMPLETED"
    scan1 = body1["scan"]
    assert scan1["latest_capture_id"] == id_am_clear
    assert scan1["latest_capture_date"].startswith("2026-11-25T05:16:59")
    assert scan1["previous_capture_id"] == id_prev
    assert scan1["previous_capture_date"].startswith("2026-11-10T05:16:59")
    assert len(scan1["patches"]) == 1
    assert scan1["patches"][0]["pixel_count"] == 9
    assert scan1["grid_metadata"]["verified_scenes"]["latest"]["primary_sh_id"] == 1002
    assert scan1["grid_metadata"]["verified_scenes"]["previous"]["primary_sh_id"] == 1000

    # Verify narrow +/-15s windows isolated each acquisition individually
    assert [t["from"] for t in process_time_ranges] == [
        "2026-11-25T11:19:45Z",
        "2026-11-25T05:16:44Z",
        "2026-11-10T05:16:44Z",
    ]

    # Scan 2: Same catalog list -> pair cache hits on (id_am_clear, id_prev), 0 extra Process calls for prev!
    # Note: candidates[0] is id_pm_cloudy (cloudy), so 11:20Z is checked, then id_am_clear+id_prev hits pair cache!
    # 11:20Z check calls Process once, then _find_cached_pair_scan hits BEFORE fetching id_prev again!
    count_before_res2 = len(process_time_ranges)
    res2 = client.post(f"/api/v1/satellite-scan/fields/{field_id}/scans", json={}, headers=user_a_headers)
    assert res2.status_code == 200
    assert res2.json()["data"]["outcome"] == "CACHED_HIT"
    assert res2.json()["data"]["scan"]["id"] == scan1["id"]
    assert res2.json()["data"]["scan"]["latest_capture_id"] == id_am_clear
    assert len(process_time_ranges) == count_before_res2 + 1  # id_prev was NOT re-fetched

    # Scan 3: A third acquisition arrives LATER on the SAME UTC day (2026-11-25T14:10:00Z, clear)
    # Cache key MUST distinguish id_eve_clear from id_am_clear despite sharing 2026-11-25 date!
    current_catalog_features = [
        {"id": id_eve_clear, "properties": {"datetime": "2026-11-25T14:10:00Z", "eo:cloud_cover": 3.0}},
        *catalog_features_phase1,
    ]
    res3 = client.post(f"/api/v1/satellite-scan/fields/{field_id}/scans", json={}, headers=user_a_headers)
    assert res3.status_code == 200
    body3 = res3.json()["data"]
    assert body3["outcome"] == "COMPLETED"
    scan3 = body3["scan"]
    assert scan3["id"] != scan1["id"]
    assert scan3["latest_capture_id"] == id_eve_clear
    assert scan3["latest_capture_date"].startswith("2026-11-25T14:10:00")
    assert scan3["grid_metadata"]["verified_scenes"]["latest"]["primary_sh_id"] == 1003
    assert scan3["patches"][0]["pixel_count"] == 16  # 4x4 patch from 14:10:00Z imagery

    # Scan 4: Re-running with id_eve_clear as newest -> fast pre-check hits CACHED_HIT with 0 Process calls!
    count_before_res4 = len(process_time_ranges)
    res4 = client.post(f"/api/v1/satellite-scan/fields/{field_id}/scans", json={}, headers=user_a_headers)
    assert res4.status_code == 200
    assert res4.json()["data"]["outcome"] == "CACHED_HIT"
    assert res4.json()["data"]["scan"]["id"] == scan3["id"]
    assert len(process_time_ranges) == count_before_res4


