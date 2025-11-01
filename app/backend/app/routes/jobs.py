from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from app.db import get_db
from app.models import Job, User
from app.schemas import JobCreate, JobResponse, JobListResponse
from app.auth import require_auth

router = APIRouter()

@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
def create_job(
    data: JobCreate,
    current_user: User = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """
    Create a new job
    """
    job = Job(
        media_id=data.media_id,
        type=data.type,
        params=data.params,
        status="queued",
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job

@router.get("", response_model=JobListResponse)
def list_jobs(
    page: int = 1,
    size: int = 20,
    current_user: User = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """
    List all jobs with pagination
    """
    offset = (page - 1) * size
    query = db.query(Job)

    total = query.count()
    items = query.offset(offset).limit(size).all()

    return JobListResponse(items=items, total=total)

@router.get("/{job_id}", response_model=JobResponse)
def get_job(
    job_id: int,
    current_user: User = Depends(require_auth),
    db: Session = Depends(get_db),
):
    """
    Get job by ID
    """
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found",
        )
    return job
