from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import os

from app.db import init_db, engine
from app.routes import health, jobs, media
from app import auth

# Create FastAPI app
app = FastAPI(
    title="Media Jobs API",
    description="Backend API for Media Jobs application",
    version="1.0.0",
)

# CORS configuration
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize database (create tables)
@app.on_event("startup")
async def startup_event():
    init_db()

# Include routers
app.include_router(health.router, tags=["health"])
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(jobs.router, prefix="/api/jobs", tags=["jobs"])
app.include_router(media.router, prefix="/api/media", tags=["media"])

# Root endpoint
@app.get("/")
async def root():
    return {"message": "Media Jobs API", "version": "1.0.0"}
