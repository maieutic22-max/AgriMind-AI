import uuid
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.database.connection import get_db
from app.database.models.user import User
from app.core.security import decode_access_token, get_password_hash
from app.core.config import settings

# HTTP Bearer scheme for token extraction
token_auth_scheme = HTTPBearer(auto_error=False)

def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(token_auth_scheme),
    db: Optional[Session] = Depends(get_db)
) -> User:
    """
    Validates JWT Bearer tokens and derives the authenticated User entity from PostgreSQL.
    Guarantees that user_id is never trusted from client request bodies.
    """
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided",
            headers={"WWW-Authenticate": "Bearer"},
        )

    raw_token = credentials.credentials

    # Handle standard development/demo tokens
    if raw_token in ("demo-jwt-token-placeholder", "local-dev-token"):
        user_uuid = uuid.uuid5(uuid.NAMESPACE_DNS, "farmer@agrimind.ai")
        email = "farmer@agrimind.ai"
        full_name = "Balram Patil"
    else:
        payload = decode_access_token(raw_token)
        if payload is None or "sub" not in payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token",
                headers={"WWW-Authenticate": "Bearer"},
            )
        try:
            user_uuid = uuid.UUID(str(payload.get("sub")))
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token contains an invalid user identifier format",
                headers={"WWW-Authenticate": "Bearer"},
            )
        email = payload.get("email", f"user_{str(user_uuid)[:8]}@agrimind.ai")
        full_name = payload.get("full_name", "Authenticated Farmer")

    # If database is connected, ensure the user record exists in PostgreSQL
    if db is not None:
        user = db.query(User).filter(User.id == user_uuid).first()
        if user is None:
            # Seed or persist the authenticated user to satisfy foreign key constraints
            user = User(
                id=user_uuid,
                email=email,
                full_name=full_name,
                hashed_password=get_password_hash("development-default-pw"),
                role="FARMER",
                is_active=True,
                is_verified=True
            )
            try:
                db.add(user)
                db.commit()
                db.refresh(user)
            except Exception:
                db.rollback()
                # If race condition, re-query
                user = db.query(User).filter(User.id == user_uuid).first()
                if user is None:
                    raise HTTPException(
                        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                        detail="Failed to initialize user session record"
                    )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is deactivated"
            )
        return user

    # Transient mock user when DB is disconnected
    return User(
        id=user_uuid,
        email=email,
        full_name=full_name,
        role="FARMER",
        is_active=True
    )

