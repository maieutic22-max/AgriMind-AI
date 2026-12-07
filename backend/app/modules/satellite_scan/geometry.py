"""
WGS84 Geospatial Polygon Validation, Grid Alignment, Masking, and Patch Contour Utilities.
Strictly separates real-world WGS84 longitude/latitude polygons from Digital Twin local meters.
"""

import hashlib
import json
import math
from typing import Any, Dict, List, Optional, Set, Tuple
import numpy as np


LngLat = Tuple[float, float]  # (longitude, latitude) in WGS84 decimal degrees


class InvalidFieldBoundaryError(ValueError):
    """Raised when a GeoJSON field boundary fails WGS84 validity checks."""
    pass


def _segments_properly_intersect(
    p1: LngLat, p2: LngLat, p3: LngLat, p4: LngLat
) -> bool:
    """Return True if segment p1-p2 intersects segment p3-p4 (excluding shared endpoints)."""
    def ccw(a: LngLat, b: LngLat, c: LngLat) -> float:
        return (c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0])

    # Fast bounding box reject
    if (
        max(p1[0], p2[0]) < min(p3[0], p4[0]) - 1e-12
        or max(p3[0], p4[0]) < min(p1[0], p2[0]) - 1e-12
        or max(p1[1], p2[1]) < min(p3[1], p4[1]) - 1e-12
        or max(p3[1], p4[1]) < min(p1[1], p2[1]) - 1e-12
    ):
        return False

    c1 = ccw(p1, p3, p4)
    c2 = ccw(p2, p3, p4)
    c3 = ccw(p1, p2, p3)
    c4 = ccw(p1, p2, p4)

    if ((c1 > 1e-12 and c2 < -1e-12) or (c1 < -1e-12 and c2 > 1e-12)) and (
        (c3 > 1e-12 and c4 < -1e-12) or (c3 < -1e-12 and c4 > 1e-12)
    ):
        return True

    def on_seg(p: LngLat, a: LngLat, b: LngLat) -> bool:
        return (
            min(a[0], b[0]) - 1e-12 <= p[0] <= max(a[0], b[0]) + 1e-12
            and min(a[1], b[1]) - 1e-12 <= p[1] <= max(a[1], b[1]) + 1e-12
        )

    if abs(c1) <= 1e-12 and on_seg(p3, p1, p2):
        return True
    if abs(c2) <= 1e-12 and on_seg(p4, p1, p2):
        return True
    if abs(c3) <= 1e-12 and on_seg(p1, p3, p4):
        return True
    if abs(c4) <= 1e-12 and on_seg(p2, p3, p4):
        return True
    return False


def _has_self_intersection(ring: List[LngLat]) -> bool:
    """Check whether a closed polygon exterior ring self-intersects."""
    # ring has n points where ring[0] == ring[-1]
    edges_count = len(ring) - 1
    if edges_count < 3:
        return True

    for i in range(edges_count):
        a1, a2 = ring[i], ring[i + 1]
        for j in range(i + 1, edges_count):
            # Skip adjacent edges sharing a vertex
            if j == i or j == i + 1 or (i == 0 and j == edges_count - 1):
                continue
            b1, b2 = ring[j], ring[j + 1]
            if _segments_properly_intersect(a1, a2, b1, b2):
                return True
    return False


def compute_geodesic_area_sqm(ring: List[LngLat]) -> float:
    """
    Calculate approximate geodesic area in square meters for a closed WGS84 ring
    using local equirectangular metric projection around the polygon centroid.
    """
    if len(ring) < 4:
        return 0.0
    pts = ring[:-1]
    mean_lat = sum(p[1] for p in pts) / len(pts)
    meters_per_deg_lat = 111320.0
    meters_per_deg_lon = max(1e-6, 111320.0 * math.cos(math.radians(mean_lat)))

    ref_lon, ref_lat = pts[0]
    xy = [
        ((p[0] - ref_lon) * meters_per_deg_lon, (p[1] - ref_lat) * meters_per_deg_lat)
        for p in pts
    ]

    area = 0.0
    n = len(xy)
    for i in range(n):
        j = (i + 1) % n
        area += xy[i][0] * xy[j][1]
        area -= xy[j][0] * xy[i][1]
    return abs(area) / 2.0


def compute_polygon_centroid(ring: List[LngLat]) -> LngLat:
    """Compute centroid (lon, lat) of a closed WGS84 polygon ring."""
    pts = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring
    if not pts:
        return (0.0, 0.0)
    return (
        round(sum(p[0] for p in pts) / len(pts), 7),
        round(sum(p[1] for p in pts) / len(pts), 7),
    )


def compute_boundary_hash(normalized_polygon: Dict[str, Any]) -> str:
    """Deterministic SHA-256 hash of a normalized WGS84 GeoJSON Polygon."""
    ring = normalized_polygon["coordinates"][0]
    rounded = [[round(float(pt[0]), 7), round(float(pt[1]), 7)] for pt in ring]
    canonical = json.dumps({"type": "Polygon", "coordinates": [rounded]}, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def validate_wgs84_polygon(
    geojson_input: Any,
    min_area_sqm: float = 100.0,
    max_area_sqm: float = 50_000_000.0,
) -> Dict[str, Any]:
    """
    Validate and normalize a GeoJSON Polygon or Feature(Polygon) in WGS84 [longitude, latitude].

    Rejects:
    - Non-dict or raw coordinate arrays (such as Digital Twin local meter rectangles)
    - Missing/empty rings or fewer than 3 distinct vertices
    - Non-finite or out-of-range coordinates (lon outside [-180, 180], lat outside [-90, 90])
    - Self-intersecting polygon rings
    - Degenerate (< 100 m²) or oversized (> 5000 ha) polygons

    Returns canonical dict containing:
    - geojson: {"type": "Polygon", "coordinates": [closed_ring]}
    - boundary_hash: str
    - area_sqm: float
    - area_acres: float
    - centroid: {"lon": float, "lat": float}
    - bbox: (min_lon, min_lat, max_lon, max_lat)
    """
    if not isinstance(geojson_input, dict):
        raise InvalidFieldBoundaryError(
            "Field boundary must be a valid GeoJSON Polygon object in WGS84 coordinates."
        )

    geom = geojson_input
    if geojson_input.get("type") == "Feature":
        geom = geojson_input.get("geometry")
        if not isinstance(geom, dict):
            raise InvalidFieldBoundaryError("GeoJSON Feature must contain a Polygon geometry.")

    if geom.get("type") != "Polygon":
        raise InvalidFieldBoundaryError(
            f"Unsupported GeoJSON geometry type '{geom.get('type')}'. Expected 'Polygon'."
        )

    coords = geom.get("coordinates")
    if not isinstance(coords, list) or len(coords) == 0 or not isinstance(coords[0], list):
        raise InvalidFieldBoundaryError("GeoJSON Polygon must contain a non-empty outer coordinate ring.")

    raw_ring = coords[0]
    if len(raw_ring) < 3:
        raise InvalidFieldBoundaryError("Field boundary polygon must have at least 3 vertices.")

    parsed_ring: List[LngLat] = []
    for idx, pt in enumerate(raw_ring):
        if not isinstance(pt, (list, tuple)) or len(pt) < 2:
            raise InvalidFieldBoundaryError(f"Coordinate #{idx + 1} must be a [longitude, latitude] pair.")
        try:
            lon = float(pt[0])
            lat = float(pt[1])
        except (TypeError, ValueError):
            raise InvalidFieldBoundaryError(f"Coordinate #{idx + 1} contains non-numeric values.")

        if not (math.isfinite(lon) and math.isfinite(lat)):
            raise InvalidFieldBoundaryError(f"Coordinate #{idx + 1} must be finite.")
        if not (-180.0 <= lon <= 180.0):
            raise InvalidFieldBoundaryError(
                f"Longitude {lon} at vertex #{idx + 1} is outside valid WGS84 bounds [-180, 180]."
            )
        if not (-90.0 <= lat <= 90.0):
            raise InvalidFieldBoundaryError(
                f"Latitude {lat} at vertex #{idx + 1} is outside valid WGS84 bounds [-90, 90]."
            )
        parsed_ring.append((round(lon, 7), round(lat, 7)))

    # Ensure closed ring (first == last)
    if parsed_ring[0] != parsed_ring[-1]:
        parsed_ring.append(parsed_ring[0])

    # Remove consecutive duplicate vertices (except closing point)
    dedup_ring: List[LngLat] = [parsed_ring[0]]
    for pt in parsed_ring[1:-1]:
        if pt != dedup_ring[-1]:
            dedup_ring.append(pt)
    dedup_ring.append(dedup_ring[0])

    if len(dedup_ring) < 4 or len(set(dedup_ring[:-1])) < 3:
        raise InvalidFieldBoundaryError("Field boundary must contain at least 3 distinct vertices.")

    # Reject exact (0, 0) null-island polygons
    if all(abs(p[0]) < 1e-6 and abs(p[1]) < 1e-6 for p in dedup_ring):
        raise InvalidFieldBoundaryError("Invalid Null Island (0, 0) field boundary coordinates.")

    if _has_self_intersection(dedup_ring):
        raise InvalidFieldBoundaryError(
            "Field boundary edges cross each other (self-intersecting polygon). Please redraw cleanly."
        )

    area_sqm = compute_geodesic_area_sqm(dedup_ring)
    if area_sqm < min_area_sqm:
        raise InvalidFieldBoundaryError(
            f"Field boundary area ({area_sqm:.1f} m²) is too small for Sentinel-2 10m analysis (minimum {min_area_sqm:.0f} m²)."
        )
    if area_sqm > max_area_sqm:
        raise InvalidFieldBoundaryError(
            f"Field boundary area ({area_sqm / 10000:.1f} ha) exceeds single-field scan limit ({max_area_sqm / 10000:.0f} ha)."
        )

    lons = [p[0] for p in dedup_ring]
    lats = [p[1] for p in dedup_ring]
    bbox = (min(lons), min(lats), max(lons), max(lats))
    centroid = compute_polygon_centroid(dedup_ring)

    canonical_geojson = {
        "type": "Polygon",
        "coordinates": [[[p[0], p[1]] for p in dedup_ring]],
    }
    b_hash = compute_boundary_hash(canonical_geojson)

    return {
        "geojson": canonical_geojson,
        "boundary_hash": b_hash,
        "area_sqm": round(area_sqm, 2),
        "area_acres": round(area_sqm / 4046.8564224, 4),
        "centroid": {"lon": centroid[0], "lat": centroid[1]},
        "bbox": bbox,
    }


def compute_grid_spec(
    bbox: Tuple[float, float, float, float],
    target_resolution_m: float = 10.0,
    min_dim: int = 12,
    max_dim: int = 512,
) -> Dict[str, Any]:
    """
    Compute aligned raster grid dimensions (width, height) over a WGS84 bounding box
    so both capture dates are retrieved on the exact same pixel grid.
    """
    min_lon, min_lat, max_lon, max_lat = bbox
    mid_lat = (min_lat + max_lat) / 2.0
    meters_per_deg_lat = 111320.0
    meters_per_deg_lon = max(1000.0, 111320.0 * math.cos(math.radians(mid_lat)))

    width_m = max(1.0, (max_lon - min_lon) * meters_per_deg_lon)
    height_m = max(1.0, (max_lat - min_lat) * meters_per_deg_lat)

    res_m = max(1.0, float(target_resolution_m))
    width_px = max(min_dim, min(max_dim, int(round(width_m / res_m))))
    height_px = max(min_dim, min(max_dim, int(round(height_m / res_m))))

    pixel_width_m = width_m / width_px
    pixel_height_m = height_m / height_px

    return {
        "bbox": [round(min_lon, 7), round(min_lat, 7), round(max_lon, 7), round(max_lat, 7)],
        "width": width_px,
        "height": height_px,
        "width_m": round(width_m, 2),
        "height_m": round(height_m, 2),
        "pixel_area_sqm": round(pixel_width_m * pixel_height_m, 2),
        "effective_resolution_m": round((pixel_width_m + pixel_height_m) / 2.0, 2),
    }


def rasterize_polygon_mask(
    geojson_polygon: Dict[str, Any],
    bbox: Tuple[float, float, float, float],
    width: int,
    height: int,
) -> np.ndarray:
    """
    Generate a boolean (height, width) mask indicating which pixel centers fall inside
    the WGS84 field polygon. Row 0 corresponds to the northernmost row (max_lat).
    """
    ring = geojson_polygon["coordinates"][0]
    min_lon, min_lat, max_lon, max_lat = bbox

    col_centers = min_lon + ((np.arange(width) + 0.5) / width) * (max_lon - min_lon)
    row_centers = max_lat - ((np.arange(height) + 0.5) / height) * (max_lat - min_lat)
    grid_x, grid_y = np.meshgrid(col_centers, row_centers)

    inside = np.zeros((height, width), dtype=bool)
    n = len(ring) - 1
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[i + 1]
        cond_y = (y1 > grid_y) != (y2 > grid_y)
        denom = (y2 - y1) if abs(y2 - y1) > 1e-15 else 1e-15
        x_intersect = (x2 - x1) * (grid_y - y1) / denom + x1
        inside ^= cond_y & (grid_x < x_intersect)

    return inside


def _simplify_orthogonal_loop(loop: List[Tuple[int, int]]) -> List[Tuple[int, int]]:
    """Remove collinear intermediate points along an axis-aligned grid boundary loop."""
    if len(loop) <= 4:
        return loop
    pts = loop[:-1]
    simplified: List[Tuple[int, int]] = []
    n = len(pts)
    for i in range(n):
        prev_pt = pts[(i - 1) % n]
        curr_pt = pts[i]
        next_pt = pts[(i + 1) % n]
        dx1, dy1 = curr_pt[0] - prev_pt[0], curr_pt[1] - prev_pt[1]
        dx2, dy2 = next_pt[0] - curr_pt[0], next_pt[1] - curr_pt[1]
        if dx1 * dy2 - dy1 * dx2 != 0:
            simplified.append(curr_pt)
    if len(simplified) < 3:
        return loop
    simplified.append(simplified[0])
    return simplified


def pixels_to_polygon_geojson(
    pixel_coords: List[Tuple[int, int]],
    bbox: Tuple[float, float, float, float],
    width: int,
    height: int,
) -> Dict[str, Any]:
    """
    Convert a connected set of grid cells [(row, col), ...] into a clean WGS84 GeoJSON Polygon
    tracing the outer boundary of the pixel cluster.
    """
    pixel_set: Set[Tuple[int, int]] = set(pixel_coords)
    min_lon, min_lat, max_lon, max_lat = bbox

    # Collect directed boundary edges around unit squares [c, c+1] x [r, r+1]
    # Coordinate convention: (c, r) in integer grid vertex space
    outgoing: Dict[Tuple[int, int], List[Tuple[int, int]]] = {}

    def add_edge(start: Tuple[int, int], end: Tuple[int, int]) -> None:
        outgoing.setdefault(start, []).append(end)

    for r, c in pixel_set:
        if (r - 1, c) not in pixel_set:  # Top edge
            add_edge((c, r), (c + 1, r))
        if (r, c + 1) not in pixel_set:  # Right edge
            add_edge((c + 1, r), (c + 1, r + 1))
        if (r + 1, c) not in pixel_set:  # Bottom edge
            add_edge((c + 1, r + 1), (c, r + 1))
        if (r, c - 1) not in pixel_set:  # Left edge
            add_edge((c, r + 1), (c, r))

    # Extract closed boundary loops
    loops: List[List[Tuple[int, int]]] = []
    remaining = {k: list(v) for k, v in outgoing.items()}

    while any(remaining.values()):
        start = next((k for k, v in remaining.items() if v), None)
        if start is None:
            break
        loop = [start]
        curr = start
        prev_dir: Optional[Tuple[int, int]] = None
        while True:
            candidates = remaining.get(curr, [])
            if not candidates:
                break
            # Prefer turning right / continuing cleanly if vertex has degree > 1
            nxt = candidates.pop(0)
            if not candidates:
                remaining.pop(curr, None)
            prev_dir = (nxt[0] - curr[0], nxt[1] - curr[1])
            _ = prev_dir
            loop.append(nxt)
            curr = nxt
            if curr == start:
                break
        if len(loop) >= 4 and loop[0] == loop[-1]:
            loops.append(loop)

    if not loops:
        # Fallback bounding rectangle
        rs = [r for r, _ in pixel_set]
        cs = [c for _, c in pixel_set]
        min_r, max_r = min(rs), max(rs) + 1
        min_c, max_c = min(cs), max(cs) + 1
        chosen_loop = [(min_c, min_r), (max_c, min_r), (max_c, max_r), (min_c, max_r), (min_c, min_r)]
    else:
        # Pick the outer loop with largest polygon area in grid coordinates
        def loop_area(lp: List[Tuple[int, int]]) -> float:
            a = 0.0
            for idx in range(len(lp) - 1):
                a += lp[idx][0] * lp[idx + 1][1] - lp[idx + 1][0] * lp[idx][1]
            return abs(a) / 2.0

        chosen_loop = max(loops, key=loop_area)

    chosen_loop = _simplify_orthogonal_loop(chosen_loop)

    # Map grid vertices back to WGS84 (lon, lat)
    ring_coords: List[List[float]] = []
    for c_idx, r_idx in chosen_loop:
        lon = min_lon + (c_idx / width) * (max_lon - min_lon)
        lat = max_lat - (r_idx / height) * (max_lat - min_lat)
        ring_coords.append([round(lon, 7), round(lat, 7)])

    if ring_coords[0] != ring_coords[-1]:
        ring_coords.append(ring_coords[0])

    return {
        "type": "Polygon",
        "coordinates": [ring_coords],
    }
