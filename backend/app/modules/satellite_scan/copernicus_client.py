"""
Copernicus Data Space Ecosystem (CDSE) Sentinel Hub Client
Supports:
1. OAuth2 Client Credentials authentication (backend-only)
2. Sentinel Hub Catalog API (STAC search over sentinel-2-l2a)
3. Sentinel Hub Processing API (FLOAT32 GeoTIFF retrieval of B04, B08, SCL, dataMask
   + JSON scene metadata via userdata.json) tied strictly to a single Catalog acquisition.

Official docs:
- https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Catalog.html
- https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Process.html
"""

import io
import json
import logging
import re
import tarfile
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
import numpy as np
import tifffile

from app.core.config import settings

logger = logging.getLogger("agrimind.satellite_scan.copernicus")

_MGRS_TILE_RE = re.compile(r"_T([0-9]{2}[A-Z]{3})(?:_|$)")


def _extract_mgrs_tile_code(capture_id: Optional[str], props: Optional[Dict[str, Any]] = None) -> Optional[str]:
    """Extract normalized 5-char MGRS tile code (e.g. '43PDQ') from Catalog ID or properties."""
    if props:
        for key in ("s2:mgrs_tile", "grid:code"):
            val = props.get(key)
            if isinstance(val, str) and val.strip():
                cleaned = val.strip().upper().replace("MGRS-", "")
                if len(cleaned) == 5:
                    return cleaned
    if capture_id:
        m = _MGRS_TILE_RE.search(capture_id.upper())
        if m:
            return m.group(1)
    return None


def _build_evalscript(expected_mgrs_tile: Optional[str] = None) -> str:
    """
    Build Evalscript v3 using Mosaicking.TILE so each Processing API request
    selects pixels from the isolated Catalog acquisition tile and exports exact scene metadata
    into userdata.json via updateOutputMetadata().
    """
    mgrs_slash = (
        f"{expected_mgrs_tile[:2]}/{expected_mgrs_tile[2]}/{expected_mgrs_tile[3:]}"
        if expected_mgrs_tile and len(expected_mgrs_tile) == 5
        else ""
    )
    mgrs_literal = json.dumps(expected_mgrs_tile or "")
    mgrs_slash_literal = json.dumps(mgrs_slash)

    return f"""//VERSION=3
function setup() {{
  return {{
    input: [{{
      bands: ["B04", "B08", "SCL", "dataMask"]
    }}],
    output: [{{
      id: "default",
      bands: 4,
      sampleType: "FLOAT32"
    }}],
    mosaicking: Mosaicking.TILE
  }};
}}

function _tileMatchesTarget(tileInfo) {{
  var target = {mgrs_literal};
  var targetPath = {mgrs_slash_literal};
  if (!target) return true;
  var orig = (tileInfo && tileInfo.tileOriginalId) ? String(tileInfo.tileOriginalId).toUpperCase() : "";
  var path = (tileInfo && tileInfo.dataPath) ? String(tileInfo.dataPath).toUpperCase() : "";
  if (!orig && !path) return true;
  return (orig.indexOf("T" + target) !== -1) || (path.indexOf(targetPath) !== -1) || (path.indexOf(target) !== -1);
}}

function evaluatePixel(samples, scenes) {{
  var tiles = (scenes && scenes.tiles) ? scenes.tiles : [];
  for (var i = 0; i < samples.length; i++) {{
    var s = samples[i];
    if (s.dataMask > 0.5 && _tileMatchesTarget(tiles[i])) {{
      return [s.B04, s.B08, s.SCL, s.dataMask];
    }}
  }}
  for (var j = 0; j < samples.length; j++) {{
    var fallback = samples[j];
    if (fallback.dataMask > 0.5) {{
      return [fallback.B04, fallback.B08, fallback.SCL, fallback.dataMask];
    }}
  }}
  return [0, 0, 0, 0];
}}

function updateOutputMetadata(scenes, inputMetadata, outputMetadata) {{
  var tiles = (scenes && scenes.tiles) ? scenes.tiles : [];
  outputMetadata.userData = {{
    tiles: tiles.map(function(t) {{
      return {{
        date: t.date || null,
        shId: t.shId !== undefined ? t.shId : null,
        tileOriginalId: t.tileOriginalId || null,
        dataPath: t.dataPath || null,
        cloudCoverage: t.cloudCoverage !== undefined ? t.cloudCoverage : null
      }};
    }}),
    from: inputMetadata && inputMetadata.from ? inputMetadata.from : null,
    to: inputMetadata && inputMetadata.to ? inputMetadata.to : null
  }};
}}
"""


class CopernicusConfigError(RuntimeError):
    """Raised when Copernicus OAuth credentials are not configured on the backend."""
    pass


class CopernicusProviderError(RuntimeError):
    """Raised when Copernicus CDSE authentication, catalog search, or process API fails."""
    def __init__(self, message: str, status_code: Optional[int] = None, error_code: str = "PROVIDER_ERROR"):
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code


@dataclass
class CaptureCandidate:
    capture_id: str
    capture_datetime: datetime
    capture_date_str: str  # YYYY-MM-DD in UTC
    cloud_cover_pct: Optional[float]
    mgrs_tile: Optional[str] = None


@dataclass
class CaptureBandsResult:
    bands: np.ndarray  # FLOAT32 shape (H, W, 4): [B04, B08, SCL, dataMask]
    scene_metadata: Dict[str, Any]


def decode_sentinel_tiff(tiff_bytes: bytes, expected_height: int, expected_width: int) -> np.ndarray:
    """
    Decode raw 4-band FLOAT32 GeoTIFF bytes into shape (height, width, 4):
    [B04, B08, SCL, dataMask].
    """
    if not tiff_bytes:
        raise CopernicusProviderError("Copernicus Processing API returned an empty GeoTIFF payload.")
    try:
        arr = tifffile.imread(io.BytesIO(tiff_bytes)).astype(np.float32)
    except Exception as exc:
        raise CopernicusProviderError(
            f"Unable to decode Sentinel-2 GeoTIFF response: {type(exc).__name__}"
        ) from exc

    if arr.ndim == 3 and arr.shape[0] == 4 and arr.shape[2] != 4:
        arr = np.transpose(arr, (1, 2, 0))

    if arr.ndim != 3 or arr.shape[2] < 4:
        raise CopernicusProviderError(
            f"Unexpected GeoTIFF band shape {arr.shape}; expected (H, W, 4) with B04, B08, SCL, dataMask."
        )

    if arr.shape[0] != expected_height or arr.shape[1] != expected_width:
        raise CopernicusProviderError(
            f"GeoTIFF grid mismatch: expected ({expected_height}, {expected_width}), got ({arr.shape[0]}, {arr.shape[1]})."
        )

    return arr[:, :, :4]


def _decode_tar_process_response(
    content_bytes: bytes,
    expected_height: int,
    expected_width: int,
) -> Tuple[np.ndarray, Optional[Dict[str, Any]]]:
    """
    Extract default.tif and userdata.json from a Sentinel Hub TAR archive response.
    Supports raw GeoTIFF fallback if a non-TAR TIFF stream is returned.
    """
    if not content_bytes:
        raise CopernicusProviderError("Copernicus Processing API returned an empty payload.")

    if content_bytes[:4] in (b"II*\x00", b"MM\x00*"):
        return decode_sentinel_tiff(content_bytes, expected_height, expected_width), None

    tiff_bytes: Optional[bytes] = None
    userdata: Optional[Dict[str, Any]] = None

    try:
        with tarfile.open(fileobj=io.BytesIO(content_bytes), mode="r:*") as tf:
            for member in tf.getmembers():
                if not member.isfile():
                    continue
                f_obj = tf.extractfile(member)
                if f_obj is None:
                    continue
                data = f_obj.read()
                lower_name = member.name.lower()
                if lower_name.endswith(".tif") or lower_name.endswith(".tiff"):
                    tiff_bytes = data
                elif lower_name.endswith(".json"):
                    userdata = json.loads(data.decode("utf-8"))
    except tarfile.TarError as exc:
        raise CopernicusProviderError(
            f"Unable to unpack Copernicus Processing API archive: {type(exc).__name__}"
        ) from exc

    if tiff_bytes is None:
        raise CopernicusProviderError("Copernicus Processing API archive did not include GeoTIFF raster bands.")

    bands = decode_sentinel_tiff(tiff_bytes, expected_height, expected_width)
    return bands, userdata


def verify_returned_scene_metadata(
    userdata: Optional[Dict[str, Any]],
    expected_capture_id: Optional[str],
    expected_capture_datetime: Optional[datetime],
    expected_mgrs_tile: Optional[str] = None,
    max_skew_seconds: float = 30.0,
) -> Dict[str, Any]:
    """
    Verify that the scene metadata returned by Copernicus Processing API (userdata.json)
    matches the selected Catalog acquisition (no silent blending of different passes).
    """
    if userdata is None:
        raise CopernicusProviderError(
            "Copernicus Processing API did not return scene metadata (userdata.json) to verify the selected capture."
        )

    tiles = userdata.get("tiles")
    if not isinstance(tiles, list) or len(tiles) == 0:
        raise CopernicusProviderError(
            f"No matching Sentinel-2 tile metadata returned by Processing API for capture '{expected_capture_id or 'unknown'}'."
        )

    matched_tiles: List[Dict[str, Any]] = []
    verified_dates: List[datetime] = []

    for tile in tiles:
        if not isinstance(tile, dict):
            continue
        tile_date_raw = tile.get("date")
        if tile_date_raw and expected_capture_datetime is not None:
            try:
                tile_dt = datetime.fromisoformat(str(tile_date_raw).replace("Z", "+00:00")).astimezone(timezone.utc)
            except ValueError as exc:
                raise CopernicusProviderError(f"Invalid tile date returned in scene metadata: '{tile_date_raw}'.") from exc

            expected_utc = expected_capture_datetime.astimezone(timezone.utc)
            skew = abs((tile_dt - expected_utc).total_seconds())
            if skew > max_skew_seconds:
                raise CopernicusProviderError(
                    f"Returned Processing API scene timestamp ({tile_dt.isoformat()}) does not match selected "
                    f"Catalog acquisition ({expected_utc.isoformat()}, diff={skew:.1f}s)."
                )
            verified_dates.append(tile_dt)

        tile_orig = str(tile.get("tileOriginalId") or "")
        tile_path = str(tile.get("dataPath") or "")
        if expected_mgrs_tile and (tile_orig or tile_path):
            mgrs_upper = expected_mgrs_tile.upper()
            mgrs_slash = f"{mgrs_upper[:2]}/{mgrs_upper[2]}/{mgrs_upper[3:]}"
            orig_match = f"T{mgrs_upper}" in tile_orig.upper()
            path_match = mgrs_slash in tile_path.upper() or mgrs_upper in tile_path.upper()
            if orig_match or path_match:
                matched_tiles.append(tile)
        else:
            matched_tiles.append(tile)

    if expected_mgrs_tile and any((t.get("tileOriginalId") or t.get("dataPath")) for t in tiles) and not matched_tiles:
        raise CopernicusProviderError(
            f"Returned Processing API tiles did not match expected Catalog MGRS tile T{expected_mgrs_tile} "
            f"for acquisition '{expected_capture_id}'."
        )

    primary_tile = matched_tiles[0] if matched_tiles else tiles[0]
    primary_date_str = primary_tile.get("date")
    primary_dt = verified_dates[0] if verified_dates else expected_capture_datetime

    return {
        "expected_capture_id": expected_capture_id,
        "expected_capture_datetime": expected_capture_datetime.astimezone(timezone.utc).isoformat()
        if expected_capture_datetime
        else None,
        "verified_tile_count": len(tiles),
        "primary_tile_date": primary_date_str,
        "verified_capture_datetime": primary_dt.astimezone(timezone.utc).isoformat() if primary_dt else None,
        "verified_capture_date": primary_dt.astimezone(timezone.utc).strftime("%Y-%m-%d") if primary_dt else None,
        "primary_sh_id": primary_tile.get("shId"),
        "primary_tile_original_id": primary_tile.get("tileOriginalId"),
        "primary_data_path": primary_tile.get("dataPath"),
        "tiles": tiles,
    }


class CopernicusClient:
    """Thread-safe HTTP client for Copernicus Data Space Sentinel Hub APIs."""

    def __init__(
        self,
        client_id: Optional[str] = None,
        client_secret: Optional[str] = None,
        token_url: Optional[str] = None,
        catalog_url: Optional[str] = None,
        process_url: Optional[str] = None,
        timeout_seconds: float = 30.0,
    ) -> None:
        self.client_id = (client_id if client_id is not None else settings.COPERNICUS_CLIENT_ID).strip()
        self.client_secret = (client_secret if client_secret is not None else settings.COPERNICUS_CLIENT_SECRET).strip()
        self.token_url = token_url or settings.COPERNICUS_TOKEN_URL
        self.catalog_url = catalog_url or settings.COPERNICUS_CATALOG_URL
        self.process_url = process_url or settings.COPERNICUS_PROCESS_URL
        self.timeout_seconds = timeout_seconds

        self._lock = threading.Lock()
        self._access_token: Optional[str] = None
        self._token_expires_at: float = 0.0

    def is_configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def _get_access_token(self, http_client: httpx.Client) -> str:
        if not self.is_configured():
            raise CopernicusConfigError(
                "Copernicus Data Space OAuth credentials (COPERNICUS_CLIENT_ID / COPERNICUS_CLIENT_SECRET) "
                "are not configured on the server."
            )

        with self._lock:
            now = time.time()
            if self._access_token and now < (self._token_expires_at - 60.0):
                return self._access_token

            try:
                resp = http_client.post(
                    self.token_url,
                    data={
                        "grant_type": "client_credentials",
                        "client_id": self.client_id,
                        "client_secret": self.client_secret,
                    },
                    headers={"Content-Type": "application/x-www-form-urlencoded"},
                )
            except httpx.RequestError as exc:
                raise CopernicusProviderError(
                    f"Could not reach Copernicus authentication service: {type(exc).__name__}",
                    error_code="PROVIDER_NETWORK_ERROR",
                ) from exc

            if resp.status_code != 200:
                raise CopernicusProviderError(
                    f"Copernicus OAuth authentication failed (HTTP {resp.status_code}). Check backend credentials.",
                    status_code=resp.status_code,
                    error_code="PROVIDER_AUTH_ERROR",
                )

            data = resp.json()
            token = data.get("access_token")
            expires_in = float(data.get("expires_in", 600))
            if not token:
                raise CopernicusProviderError("Copernicus OAuth response did not contain an access token.")

            self._access_token = token
            self._token_expires_at = now + expires_in
            return token

    def search_captures(
        self,
        polygon_geojson: Dict[str, Any],
        start_dt: datetime,
        end_dt: datetime,
        max_cloud_cover_pct: float = 35.0,
        limit: int = 40,
    ) -> List[CaptureCandidate]:
        """
        Query Sentinel Hub Catalog API for Sentinel-2 L2A acquisitions intersecting the field polygon.
        Preserves every distinct Catalog acquisition (including multiple passes on the same UTC day),
        deduplicating strictly by capture_id and sorting newest -> oldest.
        """
        start_iso = start_dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        end_iso = end_dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        payload = {
            "collections": ["sentinel-2-l2a"],
            "datetime": f"{start_iso}/{end_iso}",
            "intersects": polygon_geojson,
            "filter-lang": "cql2-json",
            "filter": {
                "op": "<=",
                "args": [
                    {"property": "eo:cloud_cover"},
                    float(max_cloud_cover_pct),
                ],
            },
            "limit": limit,
        }

        with httpx.Client(timeout=self.timeout_seconds) as http_client:
            token = self._get_access_token(http_client)
            try:
                resp = http_client.post(
                    self.catalog_url,
                    json=payload,
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": "application/json",
                    },
                )
            except httpx.RequestError as exc:
                raise CopernicusProviderError(
                    f"Network error contacting Copernicus Catalog API: {type(exc).__name__}",
                    error_code="PROVIDER_NETWORK_ERROR",
                ) from exc

        if resp.status_code == 429:
            raise CopernicusProviderError(
                "Copernicus quota/rate limit reached. Please wait a moment and try again.",
                status_code=429,
                error_code="PROVIDER_QUOTA_ERROR",
            )
        if resp.status_code >= 400:
            raise CopernicusProviderError(
                f"Copernicus Catalog API error (HTTP {resp.status_code}).",
                status_code=resp.status_code,
            )

        features = resp.json().get("features", [])
        candidates_by_id: Dict[str, CaptureCandidate] = {}

        for feat in features:
            props = feat.get("properties") or {}
            dt_str = props.get("datetime")
            feat_id = feat.get("id")
            if not dt_str or not feat_id:
                continue

            try:
                dt_parsed = datetime.fromisoformat(dt_str.replace("Z", "+00:00")).astimezone(timezone.utc)
            except ValueError:
                continue

            date_key = dt_parsed.strftime("%Y-%m-%d")
            cc = props.get("eo:cloud_cover")
            cc_val = float(cc) if cc is not None else None
            mgrs_tile = _extract_mgrs_tile_code(str(feat_id), props)

            candidates_by_id[str(feat_id)] = CaptureCandidate(
                capture_id=str(feat_id),
                capture_datetime=dt_parsed,
                capture_date_str=date_key,
                cloud_cover_pct=cc_val,
                mgrs_tile=mgrs_tile,
            )

        candidates = list(candidates_by_id.values())
        candidates.sort(
            key=lambda c: (
                c.capture_datetime,
                -(c.cloud_cover_pct if c.cloud_cover_pct is not None else 100.0),
                c.capture_id,
            ),
            reverse=True,
        )
        return candidates

    def fetch_capture_bands(
        self,
        polygon_geojson: Dict[str, Any],
        bbox: Tuple[float, float, float, float],
        width: int,
        height: int,
        capture: Optional[CaptureCandidate] = None,
        capture_date_str: Optional[str] = None,
        capture_datetime: Optional[datetime] = None,
        capture_id: Optional[str] = None,
        window_seconds: Optional[int] = None,
    ) -> CaptureBandsResult:
        """
        Retrieve B04 (Red), B08 (NIR), SCL, and dataMask as FLOAT32 GeoTIFF AND userdata.json
        for a single Catalog acquisition using a narrow timestamp window around acquisition time
        (default +/-15 seconds), verifying the returned scene metadata matches the requested capture.
        """
        sel_dt = capture.capture_datetime if capture else capture_datetime
        sel_id = capture.capture_id if capture else capture_id
        sel_date_str = capture.capture_date_str if capture else capture_date_str
        sel_mgrs = capture.mgrs_tile if capture else _extract_mgrs_tile_code(sel_id)
        win_sec = int(window_seconds if window_seconds is not None else settings.SATELLITE_ACQUISITION_WINDOW_SECONDS)

        if sel_dt is not None:
            dt_utc = sel_dt.astimezone(timezone.utc)
            from_iso = (dt_utc - timedelta(seconds=win_sec)).strftime("%Y-%m-%dT%H:%M:%SZ")
            to_iso = (dt_utc + timedelta(seconds=win_sec)).strftime("%Y-%m-%dT%H:%M:%SZ")
        elif sel_date_str:
            from_iso = f"{sel_date_str}T00:00:00Z"
            to_iso = f"{sel_date_str}T23:59:59Z"
        else:
            raise ValueError("Either capture, capture_datetime, or capture_date_str must be provided.")

        payload = {
            "input": {
                "bounds": {
                    "bbox": [float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3])],
                    "geometry": polygon_geojson,
                    "properties": {
                        "crs": "http://www.opengis.net/def/crs/OGC/1.3/CRS84",
                    },
                },
                "data": [
                    {
                        "type": "sentinel-2-l2a",
                        "dataFilter": {
                            "timeRange": {
                                "from": from_iso,
                                "to": to_iso,
                            },
                            "mosaickingOrder": "leastCC",
                        },
                    }
                ],
            },
            "output": {
                "width": int(width),
                "height": int(height),
                "responses": [
                    {
                        "identifier": "default",
                        "format": {"type": "image/tiff"},
                    },
                    {
                        "identifier": "userdata",
                        "format": {"type": "application/json"},
                    },
                ],
            },
            "evalscript": _build_evalscript(sel_mgrs),
        }

        with httpx.Client(timeout=self.timeout_seconds) as http_client:
            token = self._get_access_token(http_client)
            try:
                resp = http_client.post(
                    self.process_url,
                    json=payload,
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": "application/json",
                        "Accept": "application/tar",
                    },
                )
            except httpx.RequestError as exc:
                raise CopernicusProviderError(
                    f"Network error contacting Copernicus Processing API: {type(exc).__name__}",
                    error_code="PROVIDER_NETWORK_ERROR",
                ) from exc

        if resp.status_code == 429:
            raise CopernicusProviderError(
                "Copernicus Processing API quota/rate limit reached. Cached scans remain available.",
                status_code=429,
                error_code="PROVIDER_QUOTA_ERROR",
            )
        if resp.status_code >= 400:
            raise CopernicusProviderError(
                f"Copernicus Processing API failed for capture {sel_id or sel_date_str} (HTTP {resp.status_code}).",
                status_code=resp.status_code,
            )

        bands, userdata = _decode_tar_process_response(
            resp.content,
            expected_height=height,
            expected_width=width,
        )
        scene_meta = verify_returned_scene_metadata(
            userdata=userdata,
            expected_capture_id=sel_id,
            expected_capture_datetime=sel_dt,
            expected_mgrs_tile=sel_mgrs,
            max_skew_seconds=max(30.0, float(win_sec * 2)),
        )
        return CaptureBandsResult(bands=bands, scene_metadata=scene_meta)
