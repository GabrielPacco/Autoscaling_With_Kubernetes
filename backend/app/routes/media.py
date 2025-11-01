from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from typing import List
from ..auth import get_db, require_auth
from ..models import MediaAsset
from ..schemas import MediaCreate, MediaOut, MediaOutWithTotal

router = APIRouter(prefix="/media", tags=["media"])

@router.get("", response_model=MediaOutWithTotal)
def list_media(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
    q: str | None = Query(None, description="buscar por filename"),
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
):
    user_id = require_auth(authorization)

    stmt = select(MediaAsset).where(MediaAsset.owner_id == user_id)
    if q:
        stmt = stmt.where(MediaAsset.filename.ilike(f"%{q}%"))

    total = db.execute(select(func.count()).select_from(stmt.subquery())).scalar_one()
    rows = db.execute(stmt.order_by(MediaAsset.id.desc()).offset((page - 1) * size).limit(size)).scalars().all()

    return {
        "items": rows,
        "total": total,
    }

@router.post("", response_model=MediaOut)
def create_media(
    payload: MediaCreate,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    user_id = require_auth(authorization)

    m = MediaAsset(
        owner_id=user_id,
        filename=payload.filename,
        storage_path=f"/tmp/{payload.filename}",
        size=payload.size,
        mime=payload.mime,
    )
    db.add(m); db.commit(); db.refresh(m)
    return m
