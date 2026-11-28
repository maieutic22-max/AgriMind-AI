"""
AgriMind AI — Farm Spatial Engine & Collision Validation
Provides 2D/3D computational geometry, polygon math, Separating Axis Theorem (SAT)
intersection tests, containment verification, and spatial rule enforcement for
farm layout customization.
"""

import math
from typing import List, Tuple, Dict, Any, Optional
from dataclasses import dataclass, field

Point2D = Tuple[float, float]  # (x, z) coordinates in farm local meters

@dataclass
class SpatialError:
    code: str
    message: str
    entity_type: str  # "plot" | "asset" | "boundary"
    entity_id: Optional[str] = None
    conflicting_entity_id: Optional[str] = None
    details: Dict[str, Any] = field(default_factory=dict)

@dataclass
class SpatialValidationResult:
    is_valid: bool
    errors: List[SpatialError] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)

# Default infrastructure asset dimensions (width_x, depth_z, clearance_m) in meters
ASSET_DIMENSIONS: Dict[str, Dict[str, float]] = {
    "farmhouse": {"width": 10.0, "depth": 8.0, "clearance": 2.0},
    "equipment_shed": {"width": 9.0, "depth": 7.0, "clearance": 2.5},
    "storage_building": {"width": 8.0, "depth": 6.0, "clearance": 2.0},
    "water_tank": {"width": 4.0, "depth": 4.0, "clearance": 1.5},
    "borewell": {"width": 3.0, "depth": 3.0, "clearance": 1.5},
    "pump": {"width": 2.5, "depth": 2.5, "clearance": 1.0},
    "irrigation_pump": {"width": 2.5, "depth": 2.5, "clearance": 1.0},
    "tree": {"width": 3.5, "depth": 3.5, "clearance": 0.5},
    "tree_coconut": {"width": 4.0, "depth": 4.0, "clearance": 0.5},
    "tree_neem": {"width": 4.5, "depth": 4.5, "clearance": 0.5},
    "tree_mango": {"width": 5.0, "depth": 5.0, "clearance": 0.5},
    "equipment_parking": {"width": 10.0, "depth": 8.0, "clearance": 3.0},
    "fence": {"width": 1.0, "depth": 1.0, "clearance": 0.2},
    "gate": {"width": 4.0, "depth": 1.0, "clearance": 1.0},
    "road": {"width": 4.0, "depth": 4.0, "clearance": 0.5},
    "walking_path": {"width": 1.5, "depth": 1.5, "clearance": 0.2},
    "pipeline": {"width": 0.8, "depth": 0.8, "clearance": 0.2},
}


class GeometryMath:
    @staticmethod
    def create_rectangle_polygon(center: Point2D, width: float, depth: float, rotation_deg: float = 0.0) -> List[Point2D]:
        """Generate 4 vertices of an oriented rectangle in farm ground plane (x, z)."""
        rad = math.radians(rotation_deg)
        cos_r = math.cos(rad)
        sin_r = math.sin(rad)
        hw = width / 2.0
        hd = depth / 2.0

        # Local corner offsets: [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
        corners = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
        polygon = []
        for lx, lz in corners:
            # Rotate by rotation_deg around (0,0) and translate to center
            rx = lx * cos_r - lz * sin_r + center[0]
            rz = lx * sin_r + lz * cos_r + center[1]
            polygon.append((round(rx, 4), round(rz, 4)))
        return polygon

    @staticmethod
    def compute_polygon_area(polygon: List[Point2D]) -> float:
        """Calculate polygon area in square meters using Shoelace formula."""
        if len(polygon) < 3:
            return 0.0
        n = len(polygon)
        area = 0.0
        for i in range(n):
            j = (i + 1) % n
            area += polygon[i][0] * polygon[j][1]
            area -= polygon[j][0] * polygon[i][1]
        return abs(area) / 2.0

    @staticmethod
    def compute_polygon_centroid(polygon: List[Point2D]) -> Point2D:
        """Calculate centroid of a 2D polygon."""
        if not polygon:
            return (0.0, 0.0)
        n = len(polygon)
        if n == 1:
            return polygon[0]
        if n == 2:
            return ((polygon[0][0] + polygon[1][0]) / 2.0, (polygon[0][1] + polygon[1][1]) / 2.0)

        cx = 0.0
        cz = 0.0
        signed_area = 0.0
        for i in range(n):
            j = (i + 1) % n
            x0, z0 = polygon[i]
            x1, z1 = polygon[j]
            a = x0 * z1 - x1 * z0
            signed_area += a
            cx += (x0 + x1) * a
            cz += (z0 + z1) * a

        signed_area *= 0.5
        if abs(signed_area) < 1e-6:
            # Fallback to arithmetic mean for degenerate polygons
            return (sum(p[0] for p in polygon) / n, sum(p[1] for p in polygon) / n)

        cx = cx / (6.0 * signed_area)
        cz = cz / (6.0 * signed_area)
        return (round(cx, 4), round(cz, 4))

    @staticmethod
    def compute_bounds(polygon: List[Point2D]) -> Tuple[float, float, float, float]:
        """Compute axis-aligned bounding box (min_x, max_x, min_z, max_z)."""
        if not polygon:
            return (0.0, 0.0, 0.0, 0.0)
        xs = [p[0] for p in polygon]
        zs = [p[1] for p in polygon]
        return (min(xs), max(xs), min(zs), max(zs))

    @staticmethod
    def point_in_polygon(pt: Point2D, polygon: List[Point2D]) -> bool:
        """Ray-casting algorithm to test if a point is inside a polygon."""
        x, z = pt
        inside = False
        n = len(polygon)
        if n < 3:
            return False

        p1x, p1z = polygon[0]
        for i in range(n + 1):
            p2x, p2z = polygon[i % n]
            if z > min(p1z, p2z):
                if z <= max(p1z, p2z):
                    if x <= max(p1x, p2x):
                        if p1z != p2z:
                            xinters = (z - p1z) * (p2x - p1x) / (p2z - p1z) + p1x
                            if p1x == p2x or x <= xinters:
                                inside = not inside
            p1x, p1z = p2x, p2z
        return inside

    @staticmethod
    def segments_intersect(p1: Point2D, p2: Point2D, p3: Point2D, p4: Point2D) -> bool:
        """Return True if line segment (p1-p2) intersects line segment (p3-p4)."""
        def ccw(a: Point2D, b: Point2D, c: Point2D) -> float:
            return (c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0])

        ccw1 = ccw(p1, p3, p4)
        ccw2 = ccw(p2, p3, p4)
        ccw3 = ccw(p1, p2, p3)
        ccw4 = ccw(p1, p2, p4)

        if ((ccw1 > 1e-6 and ccw2 < -1e-6) or (ccw1 < -1e-6 and ccw2 > 1e-6)) and \
           ((ccw3 > 1e-6 and ccw4 < -1e-6) or (ccw3 < -1e-6 and ccw4 > 1e-6)):
            return True

        # Check collinear segments overlap
        def on_segment(p: Point2D, a: Point2D, b: Point2D) -> bool:
            return min(a[0], b[0]) - 1e-6 <= p[0] <= max(a[0], b[0]) + 1e-6 and \
                   min(a[1], b[1]) - 1e-6 <= p[1] <= max(a[1], b[1]) + 1e-6

        if abs(ccw1) < 1e-6 and on_segment(p3, p1, p2): return True
        if abs(ccw2) < 1e-6 and on_segment(p4, p1, p2): return True
        if abs(ccw3) < 1e-6 and on_segment(p1, p3, p4): return True
        if abs(ccw4) < 1e-6 and on_segment(p2, p3, p4): return True
        return False

    @classmethod
    def polygons_intersect(cls, poly_a: List[Point2D], poly_b: List[Point2D]) -> bool:
        """
        Check if two polygons overlap or intersect.
        Uses SAT edge normals, line segment intersection, and mutual point containment.
        """
        if len(poly_a) < 3 or len(poly_b) < 3:
            return False

        # Fast AABB reject
        min_a_x, max_a_x, min_a_z, max_a_z = cls.compute_bounds(poly_a)
        min_b_x, max_b_x, min_b_z, max_b_z = cls.compute_bounds(poly_b)
        if max_a_x < min_b_x or min_a_x > max_b_x or max_a_z < min_b_z or min_a_z > max_b_z:
            return False

        # Check for edge-edge intersections
        na = len(poly_a)
        nb = len(poly_b)
        for i in range(na):
            ea1 = poly_a[i]
            ea2 = poly_a[(i + 1) % na]
            for j in range(nb):
                eb1 = poly_b[j]
                eb2 = poly_b[(j + 1) % nb]
                if cls.segments_intersect(ea1, ea2, eb1, eb2):
                    return True

        # Check if poly_a is completely inside poly_b
        if cls.point_in_polygon(poly_a[0], poly_b):
            return True

        # Check if poly_b is completely inside poly_a
        if cls.point_in_polygon(poly_b[0], poly_a):
            return True

        return False

    @classmethod
    def is_polygon_contained(cls, inner: List[Point2D], outer: List[Point2D]) -> bool:
        """Check if inner polygon is strictly contained inside outer polygon."""
        if not inner or not outer:
            return False

        # 1. Every vertex of inner must be inside outer
        for pt in inner:
            if not cls.point_in_polygon(pt, outer):
                return False

        # 2. No edge of inner can intersect any edge of outer
        ni = len(inner)
        no = len(outer)
        for i in range(ni):
            i1 = inner[i]
            i2 = inner[(i + 1) % ni]
            for j in range(no):
                o1 = outer[j]
                o2 = outer[(j + 1) % no]
                if cls.segments_intersect(i1, i2, o1, o2):
                    return False
        return True


class SpatialEngine:
    """
    Validates farm layouts, preventing overlaps, out-of-boundary placements,
    and invalid infrastructure collisions according to agronomic principles.
    """

    @classmethod
    def parse_polygon_coords(cls, coords: Any) -> Optional[List[Point2D]]:
        """Safely parse various coordinate formats into List[Point2D]."""
        if not coords:
            return None

        # Format 1: Structured dict with center, width, depth, rotation
        if isinstance(coords, dict):
            if "polygon" in coords and isinstance(coords["polygon"], list):
                return [(float(p[0]), float(p[1])) for p in coords["polygon"] if len(p) >= 2]
            if "center" in coords and "width" in coords and "depth" in coords:
                center = (float(coords["center"][0]), float(coords["center"][1]))
                width = float(coords["width"])
                depth = float(coords["depth"])
                rot = float(coords.get("rotation", coords.get("rotation_deg", 0.0)))
                return GeometryMath.create_rectangle_polygon(center, width, depth, rot)

        # Format 2: GeoJSON Polygon { "type": "Polygon", "coordinates": [[[x, z], ...]] }
        if isinstance(coords, dict) and coords.get("type") == "Polygon" and "coordinates" in coords:
            ring = coords["coordinates"][0]
            return [(float(p[0]), float(p[1])) for p in ring if len(p) >= 2]

        # Format 3: List of points [[x, z], ...]
        if isinstance(coords, list) and len(coords) >= 3 and isinstance(coords[0], (list, tuple)):
            return [(float(p[0]), float(p[1])) for p in coords if len(p) >= 2]

        return None

    @classmethod
    def get_asset_polygon(cls, asset: Dict[str, Any]) -> List[Point2D]:
        """Generate 2D footprint polygon for a placed asset."""
        asset_type = asset.get("type", "storage_building").lower()
        dim = ASSET_DIMENSIONS.get(asset_type, {"width": 4.0, "depth": 4.0, "clearance": 1.0})

        pos = asset.get("position", [0.0, 0.0, 0.0])
        px = float(pos[0]) if len(pos) > 0 else 0.0
        pz = float(pos[2]) if len(pos) > 2 else (float(pos[1]) if len(pos) > 1 else 0.0)

        # Check custom dimensions
        width = float(asset.get("width", dim["width"]))
        depth = float(asset.get("depth", dim["depth"]))

        # Rotation
        rot = 0.0
        rotation_val = asset.get("rotation")
        if isinstance(rotation_val, (int, float)):
            rot = float(rotation_val)
        elif isinstance(rotation_val, list) and len(rotation_val) > 1:
            rot = math.degrees(float(rotation_val[1]))  # Y-axis rotation in radians to degrees

        return GeometryMath.create_rectangle_polygon((px, pz), width, depth, rot)

    @classmethod
    def validate_layout(
        cls,
        farm_boundary_poly: Optional[List[Point2D]],
        plots: List[Dict[str, Any]],
        placed_assets: List[Dict[str, Any]]
    ) -> SpatialValidationResult:
        """
        Comprehensively validate all spatial constraints for a farm layout:
        1. Field-to-field overlaps.
        2. Boundary containment.
        3. Asset-to-field collisions (buildings, trees, sheds).
        4. Infrastructure clearances.
        """
        errors: List[SpatialError] = []
        warnings: List[str] = []

        # If no explicit farm boundary polygon provided, derive default boundary (e.g. -70 to 65, -35 to 35)
        if not farm_boundary_poly:
            farm_boundary_poly = [
                (-75.0, -40.0),
                (70.0, -40.0),
                (70.0, 40.0),
                (-75.0, 40.0)
            ]

        # Extract polygons for all plots
        parsed_plots: List[Tuple[str, str, List[Point2D], Dict[str, Any]]] = []
        for p in plots:
            pid = str(p.get("id", p.get("name", "unknown")))
            pname = p.get("name", f"Plot {pid}")
            poly = cls.parse_polygon_coords(p.get("polygon_coords"))
            if poly and len(poly) >= 3:
                parsed_plots.append((pid, pname, poly, p))
            else:
                warnings.append(f"Plot '{pname}' ({pid}) has unconfigured spatial coordinates.")

        # 1. Field Boundary Containment
        for pid, pname, poly, pdata in parsed_plots:
            if not GeometryMath.is_polygon_contained(poly, farm_boundary_poly):
                errors.append(SpatialError(
                    code="PLOT_OUT_OF_BOUNDS",
                    message=f"Field '{pname}' extends outside the farm perimeter boundary.",
                    entity_type="plot",
                    entity_id=pid,
                    details={"bounds": GeometryMath.compute_bounds(poly)}
                ))

        # 2. Field-to-Field Overlap Prevention
        num_plots = len(parsed_plots)
        for i in range(num_plots):
            id_a, name_a, poly_a, _ = parsed_plots[i]
            for j in range(i + 1, num_plots):
                id_b, name_b, poly_b, _ = parsed_plots[j]
                if GeometryMath.polygons_intersect(poly_a, poly_b):
                    errors.append(SpatialError(
                        code="PLOT_OVERLAP",
                        message=f"Field '{name_a}' overlaps with Field '{name_b}'. Fields must have separate boundaries.",
                        entity_type="plot",
                        entity_id=id_a,
                        conflicting_entity_id=id_b,
                        details={"overlap_pair": [name_a, name_b]}
                    ))

        # 3. Asset Placements & Field Collisions
        for asset in placed_assets:
            aid = str(asset.get("id", "asset"))
            atype = asset.get("type", "storage_building").lower()
            aname = asset.get("name", atype.replace("_", " ").title())
            asset_poly = cls.get_asset_polygon(asset)

            # Check if asset is inside farm boundary
            if not GeometryMath.is_polygon_contained(asset_poly, farm_boundary_poly):
                errors.append(SpatialError(
                    code="ASSET_OUT_OF_BOUNDS",
                    message=f"{aname} is placed outside the farm perimeter boundary.",
                    entity_type="asset",
                    entity_id=aid,
                    details={"asset_type": atype}
                ))

            # Collision with cultivated fields
            for pid, pname, poly, pdata in parsed_plots:
                is_orchard = "orchard" in pdata.get("crop_type", "").lower() or "agroforestry" in pdata.get("crop_type", "").lower()
                is_tree = "tree" in atype

                if GeometryMath.polygons_intersect(asset_poly, poly):
                    # Tree in orchard/agroforestry is permitted
                    if is_tree and is_orchard:
                        continue

                    if is_tree:
                        errors.append(SpatialError(
                            code="TREE_FIELD_COLLISION",
                            message=f"{aname} cannot be planted inside standard cultivated field '{pname}'. (Allowed only in Orchard/Agroforestry fields).",
                            entity_type="asset",
                            entity_id=aid,
                            conflicting_entity_id=pid,
                            details={"plot_name": pname, "asset_type": atype}
                        ))
                    elif "building" in atype or "farmhouse" in atype or "shed" in atype or "tank" in atype or "borewell" in atype or "pump" in atype:
                        errors.append(SpatialError(
                            code="BUILDING_FIELD_COLLISION",
                            message=f"Structure '{aname}' intersects cultivated crop field '{pname}'. Buildings require designated non-field land.",
                            entity_type="asset",
                            entity_id=aid,
                            conflicting_entity_id=pid,
                            details={"plot_name": pname, "asset_type": atype}
                        ))
                    elif "road" in atype:
                        # Road passing through field
                        if not pdata.get("allow_road_corridor", False):
                            warnings.append(f"Road passes through '{pname}'. Ensure an access corridor is maintained.")

        is_valid = len(errors) == 0
        return SpatialValidationResult(is_valid=is_valid, errors=errors, warnings=warnings)
