import os
from pathlib import Path
from typing import List, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# File system paths for robust .env loading across root and backend directories
BASE_DIR = Path(__file__).resolve().parent.parent.parent  # backend/
ROOT_DIR = BASE_DIR.parent  # AgriMind AI/



class Settings(BaseSettings):
    APP_NAME: str = "AgriMind AI API"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = "development"
    DEBUG: bool = True
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    API_V1_PREFIX: str = "/api/v1"
    
    SECRET_KEY: str = "temporary-development-secret-key-replace-in-production-32chars"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    ALGORITHM: str = "HS256"
    
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/agrimind_db"
    DATABASE_CONNECT_TIMEOUT_SECONDS: int = 3
    
    CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
    ]
    
    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, (list, str)):
            return v
        return ["http://localhost:5173", "http://localhost:3000"]
    
    # Optional External Service Keys
    GEMINI_API_KEY: str = ""
    WEATHER_API_KEY: str = ""
    MANDI_API_KEY: str = ""
    DISEASE_API_URL: str = "http://localhost:5000/api/v1/diagnose"
    DISEASE_API_KEY: str = ""

    # Copernicus Data Space Ecosystem (Sentinel Hub APIs for Satellite Scan)
    COPERNICUS_CLIENT_ID: str = ""
    COPERNICUS_CLIENT_SECRET: str = ""
    COPERNICUS_TOKEN_URL: str = "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token"
    COPERNICUS_CATALOG_URL: str = "https://sh.dataspace.copernicus.eu/api/v1/catalog/1.0.0/search"
    COPERNICUS_PROCESS_URL: str = "https://sh.dataspace.copernicus.eu/api/v1/process"

    # Satellite Scan Configurable Analysis Defaults
    SATELLITE_LOOKBACK_DAYS: int = 90
    SATELLITE_MAX_SCENE_CLOUD_PCT: float = 35.0
    SATELLITE_MIN_USABLE_COVERAGE_PCT: float = 50.0
    SATELLITE_MIN_USABLE_PIXELS: int = 15
    SATELLITE_NDVI_DROP_THRESHOLD: float = 0.15
    SATELLITE_MIN_BASELINE_NDVI: float = 0.20
    SATELLITE_MIN_PATCH_PIXELS: int = 3
    SATELLITE_MAX_PATCHES: int = 10
    SATELLITE_RESOLUTION_M: float = 10.0
    SATELLITE_MIN_CAPTURE_GAP_DAYS: int = 1
    SATELLITE_ACQUISITION_WINDOW_SECONDS: int = 15
    
    model_config = SettingsConfigDict(
        env_file=(
            str(ROOT_DIR / ".env"),
            str(BASE_DIR / ".env"),
            ".env"
        ),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


settings = Settings()
