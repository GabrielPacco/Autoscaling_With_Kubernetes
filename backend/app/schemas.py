from pydantic import BaseModel, EmailStr
from typing import Optional, Any

class UserCreate(BaseModel):
    email: EmailStr
    password: str

class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"

class MediaCreate(BaseModel):
    filename: str
    size: int
    mime: str

class MediaOut(BaseModel):
    id: int
    filename: str
    size: int
    mime: str
    class Config: from_attributes = True

class MediaOutWithTotal(BaseModel):
    items: list[MediaOut]
    total: int

class JobOut(BaseModel):
    id: int
    media_id: int
    type: str
    status: str
    class Config:
        from_attributes = True

class JobCreate(BaseModel):
    media_id: int
    type: str
    params: Optional[dict[str, Any]] = None
