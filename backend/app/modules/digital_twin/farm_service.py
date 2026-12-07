import uuid
import copy
import logging
from typing import List, Optional, Dict, Any
import requests
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from app.database.models.farm import Farm, FarmField
from app.database.models.user import User
from app.modules.digital_twin.schemas import (
    FarmCreate,
    FarmUpdate,
    FarmLayoutUpdateRequest,
    FarmLayoutResponse,
    SpatialValidationResponse,
    SpatialErrorSchema,
    PlotResponse,
)
from app.modules.digital_twin.spatial_engine import SpatialEngine

logger = logging.getLogger("agrimind.farm_service")

# In-memory geocoding cache to minimize duplicate upstream calls
_GEOCODE_CACHE: Dict[str, Dict[str, Any]] = {}

class FarmService:
    @staticmethod
    def create_farm(db: Session, user: User, farm_in: FarmCreate) -> Farm:
        """
        Creates a new farm record belonging exclusively to the authenticated user.
        Optionally creates any nested initial plots within the same atomic transaction.
        Enforces transaction rollback on any failure.
        """
        try:
            # 1. Determine composite location name
            loc_parts = [p.strip() for p in [farm_in.village, farm_in.district, farm_in.state] if p and p.strip()]
            if farm_in.location_name and farm_in.location_name.strip():
                location_name = farm_in.location_name.strip()
            elif loc_parts:
                location_name = ", ".join(loc_parts)
            else:
                location_name = "Undisclosed Farm Location"

            # 2. Determine normalized acreage and original input area
            area_unit = (farm_in.area_unit or "acres").lower().strip()
            if farm_in.total_acres is not None and farm_in.total_acres > 0:
                total_acres = float(farm_in.total_acres)
                total_area = float(farm_in.total_area) if farm_in.total_area else total_acres
            elif farm_in.total_area is not None and farm_in.total_area > 0:
                total_area = float(farm_in.total_area)
                if area_unit == "hectares":
                    total_acres = round(total_area * 2.47105, 2)
                else:
                    total_acres = total_area
            else:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Total land area (acres or hectares) must be greater than 0"
                )

            # 3. Assemble boundary GeoJSON with structured metadata
            boundary_geojson = farm_in.boundary_geojson
            if boundary_geojson is None:
                coords = None
                if farm_in.longitude is not None and farm_in.latitude is not None:
                    coords = [farm_in.longitude, farm_in.latitude]
                boundary_geojson = {
                    "type": "Feature",
                    "geometry": {
                        "type": "Point" if coords else "Polygon",
                        "coordinates": coords if coords else []
                    },
                    "properties": {}
                }
            elif isinstance(boundary_geojson, dict) and "properties" not in boundary_geojson:
                boundary_geojson = dict(boundary_geojson)
                boundary_geojson["properties"] = {}

            if isinstance(boundary_geojson, dict):
                props = boundary_geojson.setdefault("properties", {})
                if farm_in.state:
                    props["state"] = farm_in.state.strip()
                if farm_in.district:
                    props["district"] = farm_in.district.strip()
                if farm_in.village:
                    props["village"] = farm_in.village.strip()
                if farm_in.address:
                    props["address"] = farm_in.address.strip()
                if farm_in.description:
                    props["description"] = farm_in.description.strip()
                if farm_in.latitude is not None:
                    props["latitude"] = float(farm_in.latitude)
                if farm_in.longitude is not None:
                    props["longitude"] = float(farm_in.longitude)
                props["area_unit"] = area_unit
                props["total_area"] = total_area

            farm = Farm(
                id=uuid.uuid4(),
                user_id=user.id,
                name=farm_in.name.strip(),
                location_name=location_name,
                total_acres=total_acres,
                boundary_geojson=boundary_geojson
            )
            db.add(farm)
            db.flush()  # obtain farm.id for nested relationships

            if farm_in.plots:
                # Check if incoming plots need automatic layout generation
                raw_plots_dict = [
                    {
                        "id": str(i),
                        "name": p.name.strip(),
                        "area_acres": float(p.area_acres),
                        "polygon_coords": p.polygon_coords,
                        "crop_type": getattr(p, "crop_type", None) or "Maize",
                    }
                    for i, p in enumerate(farm_in.plots)
                ]

                # Automatic layout is triggered if any plot is missing coords or has overlapping/colliding coordinates
                needs_auto_layout = any(not p["polygon_coords"] for p in raw_plots_dict)
                if not needs_auto_layout:
                    val = SpatialEngine.validate_layout(None, raw_plots_dict, [])
                    if not val.is_valid:
                        needs_auto_layout = True

                if needs_auto_layout:
                    default_assets = FarmService.get_default_layout_config().get("placed_assets", [])
                    raw_plots_dict = SpatialEngine.generate_automatic_layout(
                        raw_plots_dict,
                        farm_boundary_poly=None,
                        placed_assets=default_assets,
                        total_farm_acres=total_acres,
                    )

                for idx, plot_data in enumerate(farm_in.plots):
                    assigned_coords = (
                        raw_plots_dict[idx]["polygon_coords"]
                        if needs_auto_layout
                        else plot_data.polygon_coords
                    )
                    plot = FarmField(
                        id=uuid.uuid4(),
                        farm_id=farm.id,
                        name=plot_data.name.strip(),
                        area_acres=float(plot_data.area_acres),
                        soil_type=plot_data.soil_type,
                        crop_type=getattr(plot_data, "crop_type", None),
                        crop_variety=getattr(plot_data, "crop_variety", None),
                        planting_date=getattr(plot_data, "planting_date", None),
                        expected_harvest_date=getattr(plot_data, "expected_harvest_date", None),
                        soil_ph=getattr(plot_data, "soil_ph", None),
                        nitrogen_ratio=getattr(plot_data, "nitrogen_ratio", None),
                        phosphorus_ratio=getattr(plot_data, "phosphorus_ratio", None),
                        potassium_ratio=getattr(plot_data, "potassium_ratio", None),
                        irrigation_type=getattr(plot_data, "irrigation_type", None) or "Drip Irrigation",
                        irrigation_schedule=getattr(plot_data, "irrigation_schedule", None),
                        soil_moisture_pct=getattr(plot_data, "soil_moisture_pct", None),
                        polygon_coords=assigned_coords,
                        status=plot_data.status or "ACTIVE"
                    )
                    db.add(plot)

            db.commit()
            db.refresh(farm)
            return farm
        except HTTPException:
            db.rollback()
            raise
        except Exception as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Database transaction error while creating farm: {type(exc).__name__}"
            )

    @staticmethod
    def get_user_farms(db: Session, user: User) -> List[Farm]:
        """
        Retrieves all farms owned by the authenticated farmer.
        """
        return (
            db.query(Farm)
            .filter(Farm.user_id == user.id)
            .order_by(Farm.created_at.desc())
            .all()
        )

    @staticmethod
    def get_farm_by_id(db: Session, farm_id: uuid.UUID, user: User) -> Farm:
        """
        Retrieves a single farm by ID and guarantees tenant isolation.
        Raises 404 if not found, 403 if belonging to a different user.
        """
        farm = db.query(Farm).filter(Farm.id == farm_id).first()
        if farm is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Farm with ID '{farm_id}' was not found"
            )
        if farm.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have authorization to view or modify this farm"
            )
        return farm

    @staticmethod
    def update_farm(db: Session, farm_id: uuid.UUID, user: User, farm_in: FarmUpdate) -> Farm:
        """
        Updates farm attributes with strict ownership verification.
        Preserves unedited fields and ensures database transaction safety with rollback.
        """
        farm = FarmService.get_farm_by_id(db, farm_id, user)
        update_data = farm_in.model_dump(exclude_unset=True)

        try:
            # Preserve existing properties in boundary_geojson via deepcopy
            current_geojson = copy.deepcopy(farm.boundary_geojson) if isinstance(farm.boundary_geojson, dict) else {"type": "Feature", "properties": {}}
            props = current_geojson.setdefault("properties", {})
            old_lat = props.get("latitude")
            old_lon = props.get("longitude")

            # Update name if provided
            if "name" in update_data and update_data["name"] is not None:
                farm.name = update_data["name"].strip()

            # Update structured metadata
            for field in ["state", "district", "village", "address", "description"]:
                if field in update_data and update_data[field] is not None:
                    props[field] = update_data[field].strip()

            for coord_field in ["latitude", "longitude"]:
                if coord_field in update_data and update_data[coord_field] is not None:
                    props[coord_field] = float(update_data[coord_field])

            # Update area unit & total area
            area_unit = update_data.get("area_unit") or props.get("area_unit", "acres")
            props["area_unit"] = area_unit

            if "total_acres" in update_data and update_data["total_acres"] is not None:
                farm.total_acres = float(update_data["total_acres"])
                props["total_area"] = float(update_data.get("total_area") or update_data["total_acres"])
            elif "total_area" in update_data and update_data["total_area"] is not None:
                total_area = float(update_data["total_area"])
                props["total_area"] = total_area
                if area_unit == "hectares":
                    farm.total_acres = round(total_area * 2.47105, 2)
                else:
                    farm.total_acres = total_area

            # Update location name
            if "location_name" in update_data and update_data["location_name"] is not None:
                farm.location_name = update_data["location_name"].strip()
            elif any(k in update_data for k in ["village", "district", "state"]):
                parts = [props.get("village"), props.get("district"), props.get("state")]
                new_loc = ", ".join([p for p in parts if p])
                if new_loc:
                    farm.location_name = new_loc

            # If user provided a new boundary_geojson, merge properties into it
            if "boundary_geojson" in update_data and update_data["boundary_geojson"] is not None:
                new_geojson = copy.deepcopy(update_data["boundary_geojson"])
                new_props = new_geojson.setdefault("properties", {})
                for k, v in props.items():
                    if k not in new_props:
                        new_props[k] = v
                farm.boundary_geojson = new_geojson
            else:
                farm.boundary_geojson = current_geojson

            flag_modified(farm, "boundary_geojson")
            db.commit()
            db.refresh(farm)

            # Invalidate weather cache when coordinates change
            from app.modules.digital_twin.weather_service import WeatherService
            new_lat = props.get("latitude")
            new_lon = props.get("longitude")
            if (old_lat != new_lat or old_lon != new_lon):
                if old_lat is not None and old_lon is not None:
                    WeatherService.invalidate_cache(old_lat, old_lon)
                if new_lat is not None and new_lon is not None:
                    WeatherService.invalidate_cache(new_lat, new_lon)

            return farm
        except HTTPException:
            db.rollback()
            raise
        except Exception as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Database transaction error while updating farm: {type(exc).__name__}"
            )

    @staticmethod
    def delete_farm(db: Session, farm_id: uuid.UUID, user: User) -> None:
        """
        Deletes a farm and safely cascades deletion to all child plots.
        Ensures database transaction rollback on any failure.
        """
        farm = FarmService.get_farm_by_id(db, farm_id, user)
        try:
            db.delete(farm)
            db.commit()
        except Exception as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Database transaction error while deleting farm: {type(exc).__name__}"
            )

    @staticmethod
    def get_default_layout_config() -> dict:
        """Generate a realistic, balanced default infrastructure layout for an Indian farm."""
        return {
            "placed_assets": [
                {
                    "id": "farmhouse_main",
                    "type": "farmhouse",
                    "name": "Kisan Bhavan (Farmhouse)",
                    "position": [-52.0, 0.0, -10.0],
                    "rotation": [0.0, 0.0, 0.0],
                    "scale": [1.0, 1.0, 1.0],
                    "metadata": {"has_solar_roof": True, "verandah": True}
                },
                {
                    "id": "equipment_shed_1",
                    "type": "equipment_shed",
                    "name": "Machinery Shed & Implement Bay",
                    "position": [47.0, 0.0, 14.0],
                    "rotation": [0.0, 0.0, 0.0],
                    "scale": [1.0, 1.0, 1.0],
                    "metadata": {"capacity": 3}
                },
                {
                    "id": "water_tank_elevated",
                    "type": "water_tank",
                    "name": "Elevated Irrigation Water Tank",
                    "position": [47.0, 0.0, -25.0],
                    "rotation": [0.0, 0.0, 0.0],
                    "scale": [1.0, 1.0, 1.0],
                    "metadata": {"capacity_litres": 20000}
                },
                {
                    "id": "borewell_pumphouse",
                    "type": "borewell",
                    "name": "Borewell & Electric Pump House",
                    "position": [47.0, 0.0, -14.0],
                    "rotation": [0.0, 1.57, 0.0],
                    "scale": [1.0, 1.0, 1.0],
                    "metadata": {"discharge_lph": 5000}
                },
                {
                    "id": "parking_bay_1",
                    "type": "equipment_parking",
                    "name": "Tractor & Implement Parking",
                    "position": [42.0, 0.0, 7.0],
                    "rotation": [0.0, 3.14, 0.0],
                    "scale": [1.0, 1.0, 1.0],
                    "metadata": {}
                },
                {
                    "id": "tree_coconut_1",
                    "type": "tree_coconut",
                    "name": "Perimeter Coconut Palm 1",
                    "position": [-58.0, 0.0, -24.0],
                    "rotation": [0.0, 0.5, 0.0],
                    "scale": [1.0, 1.0, 1.0],
                },
                {
                    "id": "tree_coconut_2",
                    "type": "tree_coconut",
                    "name": "Perimeter Coconut Palm 2",
                    "position": [-58.0, 0.0, 24.0],
                    "rotation": [0.0, 1.2, 0.0],
                    "scale": [1.0, 1.0, 1.0],
                },
                {
                    "id": "tree_neem_1",
                    "type": "tree_neem",
                    "name": "Courtyard Shade Neem Tree",
                    "position": [-44.0, 0.0, -18.0],
                    "rotation": [0.0, 2.1, 0.0],
                    "scale": [1.1, 1.1, 1.1],
                }
            ],
            "roads": [
                {"id": "main_road_ew", "start": [-70.0, 0.0], "end": [55.0, 0.0], "width": 5.0},
                {"id": "lane_1", "start": [-40.0, -22.0], "end": [-40.0, 22.0], "width": 2.5},
                {"id": "lane_2", "start": [-20.0, -22.0], "end": [-20.0, 22.0], "width": 2.5},
                {"id": "lane_3", "start": [0.0, -22.0], "end": [0.0, 22.0], "width": 2.5},
                {"id": "lane_4", "start": [20.0, -22.0], "end": [20.0, 22.0], "width": 2.5},
                {"id": "lane_5", "start": [40.0, -22.0], "end": [40.0, 22.0], "width": 2.5},
            ]
        }

    @staticmethod
    def get_farm_layout(db: Session, farm_id: uuid.UUID, user: User) -> FarmLayoutResponse:
        """
        Retrieves complete farm layout including placed infrastructure assets,
        child fields with their orientations and boundaries, and live spatial validation.
        """
        farm = FarmService.get_farm_by_id(db, farm_id, user)
        layout_cfg = farm.layout_config or FarmService.get_default_layout_config()
        placed_assets = layout_cfg.get("placed_assets", [])

        # Fetch child fields
        fields = (
            db.query(FarmField)
            .filter(FarmField.farm_id == farm.id)
            .order_by(FarmField.created_at.asc())
            .all()
        )

        # Convert fields to serializable dictionaries for spatial validation
        plot_dicts = []
        for f in fields:
            plot_dicts.append({
                "id": str(f.id),
                "name": f.name,
                "crop_type": f.crop_type or "Maize",
                "polygon_coords": f.polygon_coords,
                "rotation_deg": float(f.rotation_deg or 0.0),
            })

        # Run spatial validation
        boundary_poly = None
        if farm.boundary_geojson and isinstance(farm.boundary_geojson, dict):
            coords = farm.boundary_geojson.get("coordinates")
            if coords and len(coords) > 0:
                boundary_poly = SpatialEngine.parse_polygon_coords(coords)

        val_result = SpatialEngine.validate_layout(boundary_poly, plot_dicts, placed_assets)

        val_response = SpatialValidationResponse(
            is_valid=val_result.is_valid,
            errors=[
                SpatialErrorSchema(
                    code=e.code,
                    message=e.message,
                    entity_type=e.entity_type,
                    entity_id=e.entity_id,
                    conflicting_entity_id=e.conflicting_entity_id,
                    details=e.details,
                )
                for e in val_result.errors
            ],
            warnings=val_result.warnings,
        )

        return FarmLayoutResponse(
            farm_id=farm.id,
            farm_name=farm.name,
            boundary_geojson=farm.boundary_geojson,
            placed_assets=placed_assets,
            plots=[PlotResponse.model_validate(f) for f in fields],
            validation=val_response,
        )

    @staticmethod
    def update_farm_layout(
        db: Session,
        farm_id: uuid.UUID,
        user: User,
        layout_in: FarmLayoutUpdateRequest,
    ) -> FarmLayoutResponse:
        """
        Persists customized farm layout to PostgreSQL in an atomic transaction:
        - Validates user farm ownership.
        - Updates placed infrastructure assets, roads, and metadata in farm.layout_config.
        - Updates field spatial coordinates, rotations, and agronomic parameters if provided.
        - Executes spatial validation and returns validation feedback.
        """
        farm = FarmService.get_farm_by_id(db, farm_id, user)
        try:
            # 1. Update layout_config
            current_config = dict(farm.layout_config or {})
            current_config["placed_assets"] = [
                asset.model_dump(exclude_unset=True) for asset in layout_in.placed_assets
            ]
            if layout_in.roads is not None:
                current_config["roads"] = layout_in.roads
            if layout_in.pipelines is not None:
                current_config["pipelines"] = layout_in.pipelines
            if layout_in.fences is not None:
                current_config["fences"] = layout_in.fences

            farm.layout_config = current_config
            flag_modified(farm, "layout_config")

            # 2. Update boundary if provided
            if layout_in.boundary_geojson is not None:
                farm.boundary_geojson = layout_in.boundary_geojson
                flag_modified(farm, "boundary_geojson")

            # 3. Update field records if provided
            if layout_in.plots:
                for plot_item in layout_in.plots:
                    if not plot_item.id:
                        continue
                    try:
                        plot_uuid = uuid.UUID(plot_item.id)
                    except ValueError:
                        continue

                    field_rec = (
                        db.query(FarmField)
                        .filter(FarmField.id == plot_uuid, FarmField.farm_id == farm.id)
                        .first()
                    )
                    if field_rec:
                        if plot_item.polygon_coords is not None:
                            field_rec.polygon_coords = plot_item.polygon_coords
                            flag_modified(field_rec, "polygon_coords")
                        if plot_item.rotation_deg is not None:
                            field_rec.rotation_deg = plot_item.rotation_deg
                        if plot_item.row_spacing_m is not None:
                            field_rec.row_spacing_m = plot_item.row_spacing_m
                        if plot_item.row_direction_deg is not None:
                            field_rec.row_direction_deg = plot_item.row_direction_deg
                        if plot_item.crop_type:
                            field_rec.crop_type = plot_item.crop_type
                        if plot_item.crop_variety is not None:
                            field_rec.crop_variety = plot_item.crop_variety
                        if plot_item.planting_date is not None:
                            field_rec.planting_date = plot_item.planting_date
                        if plot_item.irrigation_type:
                            field_rec.irrigation_type = plot_item.irrigation_type
                        if plot_item.area_acres and plot_item.area_acres > 0:
                            field_rec.area_acres = plot_item.area_acres

            db.commit()
            db.refresh(farm)
            return FarmService.get_farm_layout(db, farm.id, user)
        except Exception as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Database transaction error while persisting farm layout: {type(exc).__name__}: {str(exc)}",
            )

    @staticmethod
    def reset_farm_layout(db: Session, farm_id: uuid.UUID, user: User) -> FarmLayoutResponse:
        """
        Resets farm layout to default assets and dynamically computed, collision-free,
        area-proportional plot layout coordinates.
        """
        farm = FarmService.get_farm_by_id(db, farm_id, user)
        try:
            farm.layout_config = FarmService.get_default_layout_config()
            flag_modified(farm, "layout_config")

            fields = (
                db.query(FarmField)
                .filter(FarmField.farm_id == farm.id)
                .order_by(FarmField.created_at.asc())
                .all()
            )
            plot_dicts = [
                {
                    "id": str(f.id),
                    "name": f.name,
                    "area_acres": float(f.area_acres),
                    "crop_type": f.crop_type,
                    "row_spacing_m": float(f.row_spacing_m or 0.8),
                }
                for f in fields
            ]
            placed_assets = farm.layout_config.get("placed_assets", [])
            auto_plots = SpatialEngine.generate_automatic_layout(
                plot_dicts,
                farm_boundary_poly=None,
                placed_assets=placed_assets,
                total_farm_acres=float(farm.total_acres),
            )
            for idx, f in enumerate(fields):
                f.rotation_deg = 0.0
                f.row_spacing_m = auto_plots[idx]["row_spacing_m"]
                f.row_direction_deg = 0.0
                f.polygon_coords = auto_plots[idx]["polygon_coords"]
                flag_modified(f, "polygon_coords")

            db.commit()
            db.refresh(farm)
            return FarmService.get_farm_layout(db, farm.id, user)
        except Exception as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Database error resetting farm layout: {str(exc)}",
            )

    @staticmethod
    def regenerate_farm_layout(db: Session, farm_id: uuid.UUID, user: User) -> FarmLayoutResponse:
        """
        Auto-arranges fields into non-overlapping, area-proportional positions
        while preserving all agricultural data, IDs, crop varieties, sowing dates,
        and customized placed infrastructure assets.
        """
        farm = FarmService.get_farm_by_id(db, farm_id, user)
        try:
            fields = (
                db.query(FarmField)
                .filter(FarmField.farm_id == farm.id)
                .order_by(FarmField.created_at.asc())
                .all()
            )
            plot_dicts = [
                {
                    "id": str(f.id),
                    "name": f.name,
                    "area_acres": float(f.area_acres),
                    "crop_type": f.crop_type,
                    "row_spacing_m": float(f.row_spacing_m or 0.8),
                }
                for f in fields
            ]
            layout_cfg = farm.layout_config or FarmService.get_default_layout_config()
            placed_assets = layout_cfg.get("placed_assets", [])
            auto_plots = SpatialEngine.generate_automatic_layout(
                plot_dicts,
                farm_boundary_poly=None,
                placed_assets=placed_assets,
                total_farm_acres=float(farm.total_acres),
            )
            for idx, f in enumerate(fields):
                f.rotation_deg = 0.0
                f.row_spacing_m = auto_plots[idx]["row_spacing_m"]
                f.row_direction_deg = 0.0
                f.polygon_coords = auto_plots[idx]["polygon_coords"]
                flag_modified(f, "polygon_coords")

            db.commit()
            db.refresh(farm)
            return FarmService.get_farm_layout(db, farm.id, user)
        except Exception as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Database error regenerating farm layout: {str(exc)}",
            )

    @staticmethod
    def reverse_geocode(latitude: float, longitude: float) -> Dict[str, Any]:
        """
        Reverse geocodes GPS coordinates into structured administrative and address details
        (State, District, Village/Taluka, Road, Postcode, Full Formatted Address).
        Uses Nominatim with automatic fallback to BigDataCloud and coordinate-level fallback.
        """
        cache_key = f"{round(latitude, 4)}_{round(longitude, 4)}"
        if cache_key in _GEOCODE_CACHE:
            return _GEOCODE_CACHE[cache_key]

        # 1. Primary: Nominatim (OpenStreetMap)
        try:
            url = f"https://nominatim.openstreetmap.org/reverse?lat={latitude}&lon={longitude}&format=jsonv2&addressdetails=1"
            headers = {"User-Agent": "AgriMind-AI/1.0 (contact: info@agrimind.ai)"}
            resp = requests.get(url, headers=headers, timeout=4)
            if resp.status_code == 200:
                d = resp.json()
                addr = d.get("address", {})
                village = (
                    addr.get("village")
                    or addr.get("town")
                    or addr.get("city")
                    or addr.get("suburb")
                    or addr.get("hamlet")
                    or addr.get("municipality")
                )
                district = (
                    addr.get("state_district")
                    or addr.get("district")
                    or addr.get("county")
                )
                state = addr.get("state")
                postcode = addr.get("postcode")
                country = addr.get("country", "India")
                parts = [addr.get("road"), addr.get("suburb"), village, district, state, postcode]
                address_str = ", ".join([p for p in parts if p])

                res = {
                    "latitude": latitude,
                    "longitude": longitude,
                    "state": state,
                    "district": district,
                    "village": village,
                    "address": address_str or d.get("display_name"),
                    "full_name": d.get("display_name") or address_str,
                    "postcode": postcode,
                    "country": country,
                }
                _GEOCODE_CACHE[cache_key] = res
                return res
        except Exception as e:
            logger.warning(f"Nominatim reverse geocode error for ({latitude}, {longitude}): {e}")

        # 2. Secondary fallback: BigDataCloud client API
        try:
            url = f"https://api.bigdatacloud.net/data/reverse-geocode-client?latitude={latitude}&longitude={longitude}&localityLanguage=en"
            resp = requests.get(url, timeout=4)
            if resp.status_code == 200:
                d = resp.json()
                state = d.get("principalSubdivision")
                village = d.get("locality") or d.get("city")
                district = d.get("city") or village
                country = d.get("countryName", "India")
                addr_parts = [village, state, country]
                address_str = ", ".join([p for p in addr_parts if p])

                res = {
                    "latitude": latitude,
                    "longitude": longitude,
                    "state": state,
                    "district": district,
                    "village": village,
                    "address": address_str,
                    "full_name": address_str,
                    "postcode": d.get("postcode"),
                    "country": country,
                }
                _GEOCODE_CACHE[cache_key] = res
                return res
        except Exception as e:
            logger.warning(f"BigDataCloud reverse geocode error for ({latitude}, {longitude}): {e}")

        # 3. Clean fallback when external services are unreachable
        fallback = {
            "latitude": latitude,
            "longitude": longitude,
            "state": None,
            "district": None,
            "village": None,
            "address": None,
            "full_name": f"{latitude:.4f}° N, {longitude:.4f}° E",
            "postcode": None,
            "country": "India",
        }
        return fallback

