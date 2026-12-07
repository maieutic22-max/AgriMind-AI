import uuid
from sqlalchemy import Column, String, Numeric, Integer, ForeignKey, JSON, DateTime, Boolean
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database.base import Base, TimestampMixin


class SatelliteScan(Base, TimestampMixin):
    """
    Persisted comparison scan between two real Sentinel-2 L2A captures
    for a confirmed WGS84 field boundary.
    Caches results keyed by (field_id, boundary_hash, latest_capture_id, previous_capture_id).
    """
    __tablename__ = "satellite_scans"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    field_id = Column(UUID(as_uuid=True), ForeignKey("farm_fields.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(UUID(as_uuid=True), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    boundary_hash = Column(String(64), nullable=False, index=True)
    boundary_geojson = Column(JSON, nullable=False)

    # COMPLETED | INADEQUATE_CLEAR_IMAGERY | INSUFFICIENT_USABLE_PIXELS | PROVIDER_ERROR
    status = Column(String(50), nullable=False, default="COMPLETED", index=True)
    status_message = Column(String(1000), nullable=True)

    # Actual Sentinel-2 capture dates & IDs (strictly kept separate per date)
    latest_capture_id = Column(String(255), nullable=True)
    latest_capture_date = Column(DateTime(timezone=True), nullable=True)
    latest_cloud_cover_pct = Column(Numeric(6, 2), nullable=True)

    previous_capture_id = Column(String(255), nullable=True)
    previous_capture_date = Column(DateTime(timezone=True), nullable=True)
    previous_cloud_cover_pct = Column(Numeric(6, 2), nullable=True)

    # Grid & usability metrics
    usable_pixel_count = Column(Integer, nullable=False, default=0)
    total_field_pixel_count = Column(Integer, nullable=False, default=0)
    usable_coverage_pct = Column(Numeric(6, 2), nullable=False, default=0.0)

    # NDVI greenness summary across usable joint pixels inside the field
    mean_ndvi_latest = Column(Numeric(6, 4), nullable=True)
    mean_ndvi_previous = Column(Numeric(6, 4), nullable=True)
    mean_ndvi_delta = Column(Numeric(6, 4), nullable=True)

    thresholds_used = Column(JSON, nullable=True)
    grid_metadata = Column(JSON, nullable=True)
    is_cached_result = Column(Boolean, nullable=False, default=False)
    provider_name = Column(String(100), nullable=False, default="Copernicus Data Space Sentinel Hub (Sentinel-2 L2A)")

    field = relationship("FarmField", back_populates="satellite_scans")
    farm = relationship("Farm")
    patches = relationship(
        "SatellitePatch",
        back_populates="scan",
        cascade="all, delete-orphan",
        order_by="asc(SatellitePatch.patch_index)",
    )
    observations = relationship(
        "FieldObservation",
        back_populates="scan",
        cascade="all, delete-orphan",
        order_by="desc(FieldObservation.observed_at)",
    )


class SatellitePatch(Base, TimestampMixin):
    """
    A connected cluster of in-field pixels exhibiting a meaningful NDVI greenness drop
    between two Sentinel-2 L2A captures. Isolated noisy pixels are filtered out.
    """
    __tablename__ = "satellite_patches"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    scan_id = Column(UUID(as_uuid=True), ForeignKey("satellite_scans.id", ondelete="CASCADE"), nullable=False, index=True)
    field_id = Column(UUID(as_uuid=True), ForeignKey("farm_fields.id", ondelete="CASCADE"), nullable=False, index=True)

    patch_index = Column(Integer, nullable=False)
    label = Column(String(100), nullable=False)
    geometry_geojson = Column(JSON, nullable=False)

    centroid_lat = Column(Numeric(10, 7), nullable=False)
    centroid_lon = Column(Numeric(10, 7), nullable=False)

    pixel_count = Column(Integer, nullable=False)
    area_sqm = Column(Numeric(12, 2), nullable=False)

    mean_ndvi_previous = Column(Numeric(6, 4), nullable=False)
    mean_ndvi_latest = Column(Numeric(6, 4), nullable=False)
    mean_ndvi_drop = Column(Numeric(6, 4), nullable=False)
    max_ndvi_drop = Column(Numeric(6, 4), nullable=False)

    severity = Column(String(30), nullable=False, default="MODERATE")
    prompt_message = Column(
        String(500),
        nullable=False,
        default="This patch looks less green than in the previous image. Check here first.",
    )

    scan = relationship("SatelliteScan", back_populates="patches")
    observations = relationship(
        "FieldObservation",
        back_populates="patch",
        cascade="all, delete-orphan",
        order_by="desc(FieldObservation.observed_at)",
    )


class FieldObservation(Base, TimestampMixin):
    """
    Farmer's ground-truth inspection observation recorded after checking a highlighted spot
    or the field in person.
    """
    __tablename__ = "satellite_observations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    patch_id = Column(UUID(as_uuid=True), ForeignKey("satellite_patches.id", ondelete="CASCADE"), nullable=True, index=True)
    scan_id = Column(UUID(as_uuid=True), ForeignKey("satellite_scans.id", ondelete="CASCADE"), nullable=False, index=True)
    field_id = Column(UUID(as_uuid=True), ForeignKey("farm_fields.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    note = Column(String(2000), nullable=False)
    photo_filename = Column(String(255), nullable=True)
    observed_at = Column(DateTime(timezone=True), nullable=False)

    patch = relationship("SatellitePatch", back_populates="observations")
    scan = relationship("SatelliteScan", back_populates="observations")
    field = relationship("FarmField")
