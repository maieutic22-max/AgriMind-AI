import logging
import socket
from typing import Generator, Tuple, Optional
from urllib.parse import urlparse
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from app.core.config import settings, BASE_DIR

logger = logging.getLogger("agrimind.database")

engine = None
SessionLocal = None
_db_init_error = None
_db_status_checked = False
_db_is_available = False

def _is_host_reachable(url_str: str, timeout: float = 1.0) -> Tuple[bool, str]:
    """Fast socket-level probe without DNS getaddrinfo delay."""
    try:
        parsed = urlparse(url_str)
        host = parsed.hostname or "127.0.0.1"
        if host.lower() == "localhost":
            host = "127.0.0.1"
        port = parsed.port or 5432
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(timeout)
            s.connect((host, port))
            return True, f"Port {port} on {host} is reachable"
    except Exception as e:
        return False, f"PostgreSQL port unreachable ({type(e).__name__})"

def _get_or_create_engine():
    """Lazily initializes the engine and SessionLocal if needed."""
    global engine, SessionLocal, _db_init_error
    if engine is None:
        try:
            if "postgresql" in settings.DATABASE_URL:
                reachable, _ = _is_host_reachable(settings.DATABASE_URL, timeout=0.5)
                if not reachable:
                    raise ConnectionError("PostgreSQL server unreachable")

            engine = create_engine(
                settings.DATABASE_URL,
                pool_pre_ping=True
            )
            SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
            _db_init_error = None
        except Exception as exc:
            _db_init_error = f"Database driver or URL configuration error: {type(exc).__name__}: {str(exc)}"
            logger.info(f"{_db_init_error}. Using local SQLite database fallback at backend/data/agrimind.db")
            try:
                db_path = BASE_DIR / "data" / "agrimind.db"
                db_path.parent.mkdir(parents=True, exist_ok=True)
                engine = create_engine(
                    f"sqlite:///{db_path}",
                    connect_args={"check_same_thread": False}
                )
                SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
                _db_init_error = None
            except Exception as e2:
                _db_init_error = f"Failed to initialize SQLite fallback: {e2}"
                logger.error(_db_init_error)
    return engine

try:
    _get_or_create_engine()
except Exception as exc:
    _db_init_error = str(exc)

def check_database_connection() -> Tuple[bool, str]:
    """
    Safely tests database connectivity without blocking or raising unhandled exceptions.
    Returns (is_connected: bool, message: str).
    """
    global engine, _db_init_error
    
    # Ensure engine is initialized
    _get_or_create_engine()
    if engine is None:
        return False, _db_init_error or "Database engine not initialized"

    if engine.url.drivername.startswith("sqlite"):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return True, "SQLite database connected successfully"
        except Exception as exc:
            return False, f"SQLite connection failed: {exc}"

    # Fast socket probe first to avoid TCP SYN timeouts if PostgreSQL is not running
    reachable, probe_msg = _is_host_reachable(settings.DATABASE_URL, timeout=1.0)
    if not reachable:
        return False, f"PostgreSQL pending configuration: {probe_msg}"
        
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            return True, "PostgreSQL connected successfully"
    except Exception as exc:
        msg = f"PostgreSQL connection failed: {type(exc).__name__}"
        logger.warning(msg)
        return False, msg

def init_db() -> Tuple[bool, str]:
    """
    Safely creates all database tables for registered SQLAlchemy models
    (User, FarmerProfile, Farm, FarmField, WhatIfScenario, Member 3 financial models,
    and Member 4 conversation history models) if they do not already exist.
    """
    global engine
    _get_or_create_engine()
    if engine is None:
        return False, "Database engine not initialized"
    try:
        from app.database.base import Base
        import app.database.models  # noqa: F401 - ensures models are registered
        Base.metadata.create_all(bind=engine)

        if not engine.url.drivername.startswith("sqlite"):
            # Idempotently verify and add agricultural columns to existing farm_fields table on PostgreSQL
            migration_statements = [
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS crop_type VARCHAR(100) DEFAULT 'Maize'",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS crop_variety VARCHAR(100)",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS planting_date TIMESTAMP WITH TIME ZONE",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS expected_harvest_date TIMESTAMP WITH TIME ZONE",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS soil_ph NUMERIC(4, 2)",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS nitrogen_ratio NUMERIC(6, 2)",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS phosphorus_ratio NUMERIC(6, 2)",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS potassium_ratio NUMERIC(6, 2)",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS irrigation_type VARCHAR(100) DEFAULT 'Drip Irrigation'",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS irrigation_schedule VARCHAR(100)",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS soil_moisture_pct NUMERIC(5, 2)",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS pump_discharge_lph NUMERIC(8, 2)",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS last_irrigated_at TIMESTAMP WITH TIME ZONE",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS rotation_deg NUMERIC(6, 2) DEFAULT 0",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS row_spacing_m NUMERIC(4, 2) DEFAULT 0.8",
                "ALTER TABLE farm_fields ADD COLUMN IF NOT EXISTS row_direction_deg NUMERIC(6, 2) DEFAULT 0",
                "ALTER TABLE farms ADD COLUMN IF NOT EXISTS layout_config JSON",
                "ALTER TABLE equipment_bookings ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50) DEFAULT 'PENDING_PAYMENT'",
                """
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM information_schema.tables
                        WHERE table_name = 'equipment_rental_payments'
                    ) THEN
                        UPDATE equipment_rental_payments
                        SET transaction_reference = transaction_reference || '_dup_' || substr(id::text, 1, 8)
                        WHERE id IN (
                            SELECT id FROM (
                                SELECT id, ROW_NUMBER() OVER (PARTITION BY transaction_reference ORDER BY created_at DESC) as rnum
                                FROM equipment_rental_payments
                            ) t WHERE t.rnum > 1
                        );
                    END IF;
                END $$;
                """,
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_equipment_rental_payments_tx_ref ON equipment_rental_payments (transaction_reference)",
            ]
            with engine.connect() as conn:
                for stmt in migration_statements:
                    try:
                        conn.execute(text(stmt))
                    except Exception as col_err:
                        logger.debug(f"Column verification notice: {col_err}")
                conn.commit()

        return True, "Tables verified/created successfully"
    except Exception as exc:
        return False, f"Failed to create tables: {type(exc).__name__}: {str(exc)}"

_db_status_checked = False
_db_is_available = False

def get_db() -> Generator[Optional[Session], None, None]:
    """FastAPI dependency for database sessions. Returns None if DB not configured."""
    global _db_status_checked, _db_is_available
    if SessionLocal is None:
        yield None
        return

    if not _db_status_checked:
        _db_is_available, _ = check_database_connection()
        _db_status_checked = True

    if not _db_is_available:
        yield None
        return

    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
