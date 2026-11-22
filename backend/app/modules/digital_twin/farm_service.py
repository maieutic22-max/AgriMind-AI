import uuid
import copy
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from app.database.models.farm import Farm, FarmField
from app.database.models.user import User
from app.modules.digital_twin.schemas import FarmCreate, FarmUpdate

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
                for plot_data in farm_in.plots:
                    plot = FarmField(
                        id=uuid.uuid4(),
                        farm_id=farm.id,
                        name=plot_data.name.strip(),
                        area_acres=float(plot_data.area_acres),
                        soil_type=plot_data.soil_type,
                        crop_type=getattr(plot_data, "crop_type", None) or "Maize",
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
                        polygon_coords=plot_data.polygon_coords,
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

