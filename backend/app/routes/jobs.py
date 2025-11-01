from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List
from ..auth import get_db, require_auth
from ..models import Job, MediaAsset
from ..schemas import JobCreate, JobOut

router = APIRouter(prefix="/jobs", tags=["jobs"])

@router.post("", response_model=JobOut)
def create_job(payload: JobCreate, authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    _ = require_auth(authorization)
    media = db.get(MediaAsset, payload.media_id)
    if not media:
        raise HTTPException(404, "media not found")
    job = Job(media_id=payload.media_id, type=payload.type, status="queued", params=payload.params)
    db.add(job); db.commit(); db.refresh(job)
    return job

@router.get("", response_model=List[JobOut])
def list_jobs(authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    _ = require_auth(authorization)
    rows = db.execute(select(Job)).scalars().all()
    return rows

