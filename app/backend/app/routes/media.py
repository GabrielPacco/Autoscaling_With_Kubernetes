from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import Optional

from app.db import get_db
from app.models import MediaAsset, User
from app.schemas import MediaCreate, MediaResponse, MediaListResponse
from app.auth import require_auth

router = APIRouter()

@router.post("", response_model=MediaResponse, status_code=status.HTTP_201_CREATED)
def create_media(
    data: MediaCreate,
    current_user: User = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """
    Create a new media asset
    """
    media = MediaAsset(
        owner_id=current_user.id,
        filename=data.filename,
        storage_path=f"/tmp/{data.filename}",  # Placeholder
        size=data.size,
        mime=data.mime,
    )
    db.add(media)
    db.commit()
    db.refresh(media)
    return media

@router.get("", response_model=MediaListResponse)
def list_media(
    page: int = 1,
    size: int = 20,
    q: Optional[str] = None,
    owner_id: Optional[int] = None,
    current_user: User = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """
    List media assets with pagination and search
    """
    offset = (page - 1) * size
    query = db.query(MediaAsset)

    # Filter by search query
    if q:
        query = query.filter(MediaAsset.filename.ilike(f"%{q}%"))

    # Filter by owner
    if owner_id:
        query = query.filter(MediaAsset.owner_id == owner_id)

    total = query.count()
    items = query.offset(offset).limit(size).all()

    return MediaListResponse(items=items, total=total)

@router.get("/{media_id}", response_model=MediaResponse)
def get_media(
    media_id: int,
    current_user: User = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """
    Get media asset by ID
    """
    media = db.query(MediaAsset).filter(MediaAsset.id == media_id).first()
    if not media:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Media not found",
        )
    return media

@router.delete("/{media_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_media(
    media_id: int,
    current_user: User = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """
    Delete media asset
    """
    media = db.query(MediaAsset).filter(MediaAsset.id == media_id).first()
    if not media:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Media not found",
        )

    # Check ownership
    if media.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to delete this media",
        )

    db.delete(media)
    db.commit()
    return None
