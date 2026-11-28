"""
Unit and Integration Tests for Farm Spatial Engine & Layout Persistence
Tests 2D geometry math, polygon intersection (SAT), boundary containment,
collision rules, and layout API persistence.
"""

import pytest
import uuid
from app.modules.digital_twin.spatial_engine import (
    GeometryMath,
    SpatialEngine,
    SpatialValidationResult,
    ASSET_DIMENSIONS
)
from app.database.connection import check_database_connection, init_db

# Initialize database schema if available
if check_database_connection()[0]:
    init_db()


def test_rectangle_polygon_generation():
    """Verify oriented bounding box corners generation at 0 and 90 degrees."""
    # 0 degrees: center (0, 0), width 10 (along x), depth 6 (along z)
    poly = GeometryMath.create_rectangle_polygon((0.0, 0.0), 10.0, 6.0, 0.0)
    assert len(poly) == 4
    assert (-5.0, -3.0) in poly
    assert (5.0, -3.0) in poly
    assert (5.0, 3.0) in poly
    assert (-5.0, 3.0) in poly

    # 90 degrees: width along z, depth along x
    poly_rot = GeometryMath.create_rectangle_polygon((0.0, 0.0), 10.0, 6.0, 90.0)
    assert len(poly_rot) == 4
    bounds = GeometryMath.compute_bounds(poly_rot)
    # x bounds should be ~ -3 to 3, z bounds ~ -5 to 5
    assert abs(bounds[0] - (-3.0)) < 1e-3
    assert abs(bounds[1] - 3.0) < 1e-3
    assert abs(bounds[2] - (-5.0)) < 1e-3
    assert abs(bounds[3] - 5.0) < 1e-3


def test_polygon_area_and_centroid():
    """Verify Shoelace formula area and centroid calculations."""
    square = [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0)]
    area = GeometryMath.compute_polygon_area(square)
    assert abs(area - 100.0) < 1e-3

    centroid = GeometryMath.compute_polygon_centroid(square)
    assert abs(centroid[0] - 5.0) < 1e-3
    assert abs(centroid[1] - 5.0) < 1e-3


def test_point_in_polygon():
    """Verify ray-casting point-in-polygon containment test."""
    poly = [(-10.0, -10.0), (10.0, -10.0), (10.0, 10.0), (-10.0, 10.0)]
    assert GeometryMath.point_in_polygon((0.0, 0.0), poly) is True
    assert GeometryMath.point_in_polygon((5.0, -5.0), poly) is True
    assert GeometryMath.point_in_polygon((15.0, 0.0), poly) is False
    assert GeometryMath.point_in_polygon((0.0, -15.0), poly) is False


def test_segments_intersect():
    """Verify line segment intersection."""
    # Cross intersection
    p1, p2 = (-5.0, 0.0), (5.0, 0.0)
    p3, p4 = (0.0, -5.0), (0.0, 5.0)
    assert GeometryMath.segments_intersect(p1, p2, p3, p4) is True

    # Parallel disjoint
    p5, p6 = (-5.0, 2.0), (5.0, 2.0)
    assert GeometryMath.segments_intersect(p1, p2, p5, p6) is False


def test_polygons_intersect():
    """Verify polygon intersection and disjointness."""
    poly_a = [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0)]
    # Overlapping polygon
    poly_b = [(5.0, 5.0), (15.0, 5.0), (15.0, 15.0), (5.0, 15.0)]
    assert GeometryMath.polygons_intersect(poly_a, poly_b) is True

    # Disjoint polygon
    poly_c = [(20.0, 20.0), (30.0, 20.0), (30.0, 30.0), (20.0, 30.0)]
    assert GeometryMath.polygons_intersect(poly_a, poly_c) is False


def test_polygon_containment():
    """Verify strict containment of inner polygon within outer polygon."""
    outer = [(-50.0, -50.0), (50.0, -50.0), (50.0, 50.0), (-50.0, 50.0)]
    inner = [(-10.0, -10.0), (10.0, -10.0), (10.0, 10.0), (-10.0, 10.0)]
    assert GeometryMath.is_polygon_contained(inner, outer) is True

    # Partially outside
    overlapping_outer = [(40.0, 40.0), (60.0, 40.0), (60.0, 60.0), (40.0, 60.0)]
    assert GeometryMath.is_polygon_contained(overlapping_outer, outer) is False


def test_spatial_engine_no_overlap_valid():
    """Verify clean layout passes spatial validation with is_valid=True."""
    boundary = [(-60.0, -30.0), (60.0, -30.0), (60.0, 30.0), (-60.0, 30.0)]
    plots = [
        {
            "id": "plot_1",
            "name": "North Field",
            "crop_type": "Maize",
            "polygon_coords": [(-30.0, -20.0), (-10.0, -20.0), (-10.0, -5.0), (-30.0, -5.0)]
        },
        {
            "id": "plot_2",
            "name": "South Field",
            "crop_type": "Rice",
            "polygon_coords": [(-30.0, 5.0), (-10.0, 5.0), (-10.0, 20.0), (-30.0, 20.0)]
        }
    ]
    assets = [
        {
            "id": "house_1",
            "type": "farmhouse",
            "position": [40.0, 0.0, 0.0],
            "rotation": 0.0
        }
    ]

    result = SpatialEngine.validate_layout(boundary, plots, assets)
    assert result.is_valid is True
    assert len(result.errors) == 0


def test_spatial_engine_detects_field_overlap():
    """Verify overlapping fields are flagged with PLOT_OVERLAP error."""
    boundary = [(-60.0, -30.0), (60.0, -30.0), (60.0, 30.0), (-60.0, 30.0)]
    plots = [
        {
            "id": "plot_1",
            "name": "Plot A",
            "polygon_coords": [(0.0, 0.0), (15.0, 0.0), (15.0, 15.0), (0.0, 15.0)]
        },
        {
            "id": "plot_2",
            "name": "Plot B",
            "polygon_coords": [(10.0, 10.0), (25.0, 10.0), (25.0, 25.0), (10.0, 25.0)]
        }
    ]
    result = SpatialEngine.validate_layout(boundary, plots, [])
    assert result.is_valid is False
    assert any(e.code == "PLOT_OVERLAP" for e in result.errors)


def test_spatial_engine_detects_out_of_bounds():
    """Verify field outside perimeter boundary is flagged with PLOT_OUT_OF_BOUNDS."""
    boundary = [(-30.0, -30.0), (30.0, -30.0), (30.0, 30.0), (-30.0, 30.0)]
    plots = [
        {
            "id": "plot_1",
            "name": "Border Crossing Plot",
            "polygon_coords": [(20.0, 20.0), (45.0, 20.0), (45.0, 45.0), (20.0, 45.0)]
        }
    ]
    result = SpatialEngine.validate_layout(boundary, plots, [])
    assert result.is_valid is False
    assert any(e.code == "PLOT_OUT_OF_BOUNDS" for e in result.errors)


def test_spatial_engine_building_collision_rules():
    """Verify buildings placed inside crop fields are rejected."""
    boundary = [(-60.0, -30.0), (60.0, -30.0), (60.0, 30.0), (-60.0, 30.0)]
    plots = [
        {
            "id": "plot_1",
            "name": "Cotton Patch",
            "crop_type": "Cotton",
            "polygon_coords": [(-20.0, -10.0), (0.0, -10.0), (0.0, 10.0), (-20.0, 10.0)]
        }
    ]
    # Building placed right in the middle of plot_1
    assets = [
        {
            "id": "shed_1",
            "type": "equipment_shed",
            "position": [-10.0, 0.0, 0.0],
            "rotation": 0.0
        }
    ]
    result = SpatialEngine.validate_layout(boundary, plots, assets)
    assert result.is_valid is False
    assert any(e.code == "BUILDING_FIELD_COLLISION" for e in result.errors)


def test_spatial_engine_tree_orchard_exception():
    """
    Trees cannot be placed inside normal crop fields (Wheat, Maize),
    but ARE permitted inside Orchard or Agroforestry fields.
    """
    boundary = [(-60.0, -30.0), (60.0, -30.0), (60.0, 30.0), (-60.0, 30.0)]

    # 1. Standard Wheat Field with Tree -> Should FAIL
    normal_plots = [
        {
            "id": "plot_wheat",
            "name": "Wheat Field",
            "crop_type": "Wheat",
            "polygon_coords": [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0)]
        }
    ]
    tree_asset = [
        {
            "id": "tree_1",
            "type": "tree_mango",
            "position": [5.0, 0.0, 5.0]
        }
    ]
    res_normal = SpatialEngine.validate_layout(boundary, normal_plots, tree_asset)
    assert res_normal.is_valid is False
    assert any(e.code == "TREE_FIELD_COLLISION" for e in res_normal.errors)

    # 2. Mango Orchard Field with Tree -> Should PASS
    orchard_plots = [
        {
            "id": "plot_orchard",
            "name": "Mango Grove",
            "crop_type": "Mango (Orchard)",
            "polygon_coords": [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0)]
        }
    ]
    res_orchard = SpatialEngine.validate_layout(boundary, orchard_plots, tree_asset)
    assert res_orchard.is_valid is True
