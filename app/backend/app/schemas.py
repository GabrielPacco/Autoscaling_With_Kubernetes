from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime

# ==================== User Schemas ====================

class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: int
    email: str
    role: str
    created_at: datetime

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

# ==================== Media Schemas ====================

class MediaCreate(BaseModel):
    filename: str
    size: int
    mime: str

class MediaResponse(BaseModel):
    id: int
    owner_id: int
    filename: str
    storage_path: str
    size: int
    mime: str
    created_at: datetime

    class Config:
        from_attributes = True

class MediaListResponse(BaseModel):
    items: list[MediaResponse]
    total: int

# ==================== Job Schemas ====================

class JobCreate(BaseModel):
    media_id: int
    type: str
    params: Optional[str] = None

class JobResponse(BaseModel):
    id: int
    media_id: int
    type: str
    status: str
    params: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class JobListResponse(BaseModel):
    items: list[JobResponse]
    total: int
