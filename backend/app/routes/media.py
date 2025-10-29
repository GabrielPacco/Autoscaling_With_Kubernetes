from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from ..auth import get_db, require_auth
from ..models import MediaAsset

router = APIRouter(prefix="/media", tags=["media"])

@router.get("")  # lista con búsqueda y paginación
def list_media(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
    q: str | None = Query(None, description="buscar por filename"),
    page: int = Query(1, ge=1),
    size: int = Query(10, ge=1, le=100),
):
    _ = require_auth(authorization)

    stmt = select(MediaAsset)
    if q:
        stmt = stmt.where(MediaAsset.filename.ilike(f"%{q}%"))

    total = db.execute(select(func.count()).select_from(stmt.subquery())).scalar_one()
    rows = db.execute(stmt.order_by(MediaAsset.id.desc()).offset((page-1)*size).limit(size)).scalars().all()

    return {
        "items": [
            {"id": m.id, "filename": m.filename, "size": m.size, "mime": m.mime}
            for m in rows
        ],
        "page": page, "size": size, "total": total,
    }

@router.post("")  # crear (demo, sin upload)
def create_media(
    payload: dict,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    _ = require_auth(authorization)
    filename = payload.get("filename")
    if not filename:
        raise HTTPException(422, "filename is required")

    m = MediaAsset(
        owner_id=1,
        filename=filename,
        storage_path=payload.get("storage_path", f"/tmp/{filename}"),
        size=int(payload.get("size") or 0),
        mime=payload.get("mime", "application/octet-stream"),
    )
    db.add(m); db.commit(); db.refresh(m)
    return {"id": m.id}
