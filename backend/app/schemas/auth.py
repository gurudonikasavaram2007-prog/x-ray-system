"""Authentication and user management schemas."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.core.security import UserRole


class LoginRequest(BaseModel):
    """Email/password login payload."""

    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=4, max_length=128)


class UserCreate(BaseModel):
    """Create a new user account."""

    email: str = Field(..., min_length=3, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole = UserRole.PHYSICIAN


class UserUpdate(BaseModel):
    """Update user role or active status (Admin only)."""

    full_name: Optional[str] = Field(None, min_length=2, max_length=255)
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None


class UserOut(BaseModel):
    """Public user representation."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime


class Token(BaseModel):
    """JWT token response with authenticated user profile."""

    access_token: str
    token_type: str = "bearer"
    user: UserOut
