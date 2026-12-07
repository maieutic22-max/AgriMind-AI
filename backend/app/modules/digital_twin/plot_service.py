import uuid
from typing import List
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.database.models.farm import Farm, FarmField
from app.database.models.user import User
from app.modules.digital_twin.schemas import PlotCreate, PlotUpdate
from app.modules.digital_twin.farm_service import FarmService
from app.modules.digital_twin.spatial_engine import SpatialEngine

class PlotService:
    @staticmethod
    def create_plot(db: Session, farm_id: uuid.UUID, user: User, plot_in: PlotCreate) -> FarmField:
        """
        Creates a new plot associated with a verified user-owned farm.
        Auto-generates non-overlapping coordinates if none are provided.
        """
        # Validates farm existence and ownership
        farm = FarmService.get_farm_by_id(db, farm_id, user)

        coords = plot_in.polygon_coords
        if not coords:
            existing_fields = (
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
                    "polygon_coords": f.polygon_coords,
                }
                for f in existing_fields
            ]
            plot_dicts.append({
                "id": "new_plot",
                "name": plot_in.name,
                "area_acres": float(plot_in.area_acres),
            })
            placed_assets = (farm.layout_config or {}).get("placed_assets", [])
            auto_plots = SpatialEngine.generate_automatic_layout(
                plot_dicts,
                farm_boundary_poly=None,
                placed_assets=placed_assets,
                total_farm_acres=float(farm.total_acres),
            )
            coords = auto_plots[-1]["polygon_coords"]

        plot = FarmField(
            id=uuid.uuid4(),
            farm_id=farm.id,
            name=plot_in.name,
            area_acres=plot_in.area_acres,
            soil_type=plot_in.soil_type or "Medium Black Clay Loam",
            crop_type=plot_in.crop_type,
            crop_variety=plot_in.crop_variety,
            planting_date=plot_in.planting_date,
            expected_harvest_date=plot_in.expected_harvest_date,
            soil_ph=plot_in.soil_ph,
            nitrogen_ratio=plot_in.nitrogen_ratio,
            phosphorus_ratio=plot_in.phosphorus_ratio,
            potassium_ratio=plot_in.potassium_ratio,
            irrigation_type=plot_in.irrigation_type or "Drip Irrigation",
            irrigation_schedule=plot_in.irrigation_schedule,
            soil_moisture_pct=plot_in.soil_moisture_pct,
            pump_discharge_lph=plot_in.pump_discharge_lph,
            last_irrigated_at=plot_in.last_irrigated_at,
            rotation_deg=plot_in.rotation_deg or 0.0,
            row_spacing_m=plot_in.row_spacing_m or 0.8,
            row_direction_deg=plot_in.row_direction_deg or 0.0,
            polygon_coords=coords,
            status=plot_in.status or "ACTIVE"
        )
        db.add(plot)
        db.commit()
        db.refresh(plot)
        return plot

    @staticmethod
    def get_farm_plots(db: Session, farm_id: uuid.UUID, user: User) -> List[FarmField]:
        """
        Retrieves all plots belonging to a verified user-owned farm.
        """
        farm = FarmService.get_farm_by_id(db, farm_id, user)
        return (
            db.query(FarmField)
            .filter(FarmField.farm_id == farm.id)
            .order_by(FarmField.created_at.asc())
            .all()
        )

    @staticmethod
    def get_plot_by_id(db: Session, plot_id: uuid.UUID, user: User) -> FarmField:
        """
        Retrieves a plot by ID, joining its parent farm to verify tenant ownership.
        Raises 404 if plot does not exist, 403 if belonging to a different user.
        """
        plot = db.query(FarmField).filter(FarmField.id == plot_id).first()
        if plot is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Plot with ID '{plot_id}' was not found"
            )

        # Verify parent farm ownership
        farm = db.query(Farm).filter(Farm.id == plot.farm_id).first()
        if farm is None or farm.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have authorization to view or modify this plot"
            )

        return plot

    @staticmethod
    def update_plot(db: Session, plot_id: uuid.UUID, user: User, plot_in: PlotUpdate) -> FarmField:
        """
        Updates plot attributes with strict tenant isolation.
        """
        plot = PlotService.get_plot_by_id(db, plot_id, user)
        update_data = plot_in.model_dump(exclude_unset=True)

        for field, value in update_data.items():
            setattr(plot, field, value)

        db.commit()
        db.refresh(plot)
        return plot

    @staticmethod
    def delete_plot(db: Session, plot_id: uuid.UUID, user: User) -> None:
        """
        Deletes a plot record safely.
        """
        plot = PlotService.get_plot_by_id(db, plot_id, user)
        db.delete(plot)
        db.commit()

