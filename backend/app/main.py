import os
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import select
from .db import engine, SessionLocal
from .models import Base, User, MediaAsset
from .auth import get_db, hash_password, verify_password, create_token
from pydantic import BaseModel, EmailStr
from .routes import media, jobs

# Crear tablas
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Media Jobs API")

origins = [o.strip() for o in os.getenv("CORS_ORIGINS","").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RegisterIn(BaseModel):
    email: EmailStr; password: str

@app.get("/health")
def health(): return {"status": "ok"}

@app.post("/auth/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if len(body.password) < 8:
        raise HTTPException(422, "Password must be at least 8 characters long")
    exists = db.execute(select(User).where(User.email==body.email)).scalar_one_or_none()
    if exists: raise HTTPException(409, "email already registered")
    u = User(email=body.email, password_hash=hash_password(body.password))
    db.add(u); db.commit(); db.refresh(u)
    return {"id": u.id, "email": u.email}

@app.post("/auth/login")
def login(body: RegisterIn, db: Session = Depends(get_db)):
    u = db.execute(select(User).where(User.email==body.email)).scalar_one_or_none()
    if not u: raise HTTPException(401, "invalid credentials")
    if not verify_password(body.password, u.password_hash):
        raise HTTPException(401, "invalid credentials")
    return {"access_token": create_token(str(u.id)), "token_type": "bearer"}


app.include_router(media.router)
app.include_router(jobs.router)
