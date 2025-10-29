from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from sqlalchemy import select
from datetime import datetime
from ..auth import get_db, require_auth
from ..models import Job, MediaAsset

router = APIRouter(prefix="/jobs", tags=["jobs"])

@router.post("")
def create_job(payload: dict, authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    _ = require_auth(authorization)
    media_id = int(payload.get("media_id", 0))
    job_type = payload.get("type", "transcode")
    params = payload.get("params", {})
    media = db.get(MediaAsset, media_id)
    if not media:
        raise HTTPException(404, "media not found")
    job = Job(media_id=media_id, type=job_type, status="queued", params=params)
    db.add(job); db.commit(); db.refresh(job)
    job.status = "running"; job.started_at = datetime.utcnow(); db.commit()
    job.status = "done"; job.finished_at = datetime.utcnow(); db.commit()
    return {"id": job.id, "status": job.status}

@router.get("")
def list_jobs(authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    _ = require_auth(authorization)
    rows = db.execute(select(Job)).scalars().all()
    return [{"id": j.id, "status": j.status, "type": j.type, "media_id": j.media_id} for j in rows]
