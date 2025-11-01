#!/usr/bin/env python3
"""
Database seeding script for Media Jobs

Usage:
    export DATABASE_URL="postgresql://user:pass@host:5432/dbname"
    python seed_db.py
"""

import os
import sys
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from passlib.context import CryptContext

# Add backend app to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'app', 'backend'))

from app.models import Base, User, MediaAsset, Job
from app.db import DATABASE_URL

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def seed_database(database_url: str = None):
    """Seed the database with test data"""

    if not database_url:
        database_url = os.getenv("DATABASE_URL")

    if not database_url:
        print("Error: DATABASE_URL environment variable not set")
        sys.exit(1)

    print(f"Connecting to database...")
    engine = create_engine(database_url)
    Session = sessionmaker(bind=engine)
    session = Session()

    try:
        # Create tables if they don't exist
        Base.metadata.create_all(engine)

        # Check if data already exists
        if session.query(User).count() > 0:
            print("Database already contains data. Skipping seed.")
            return

        print("Seeding database...")

        # Create test users
        users = [
            User(
                email="admin@example.com",
                password_hash=pwd_context.hash("password123"),
                role="admin"
            ),
            User(
                email="test@example.com",
                password_hash=pwd_context.hash("password123"),
                role="user"
            ),
        ]
        session.add_all(users)
        session.commit()
        print(f"✅ Created {len(users)} users")

        # Create test media assets
        media_assets = [
            MediaAsset(
                owner_id=users[0].id,
                filename="video1.mp4",
                storage_path="/tmp/video1.mp4",
                size=1024 * 1024 * 100,  # 100 MB
                mime="video/mp4"
            ),
            MediaAsset(
                owner_id=users[0].id,
                filename="video2.mp4",
                storage_path="/tmp/video2.mp4",
                size=1024 * 1024 * 200,  # 200 MB
                mime="video/mp4"
            ),
            MediaAsset(
                owner_id=users[1].id,
                filename="audio1.mp3",
                storage_path="/tmp/audio1.mp3",
                size=1024 * 1024 * 5,  # 5 MB
                mime="audio/mpeg"
            ),
        ]
        session.add_all(media_assets)
        session.commit()
        print(f"✅ Created {len(media_assets)} media assets")

        # Create test jobs
        jobs = [
            Job(
                media_id=media_assets[0].id,
                type="transcode",
                status="done",
                params='{"format": "webm", "quality": "high"}'
            ),
            Job(
                media_id=media_assets[1].id,
                type="transcode",
                status="running",
                params='{"format": "webm", "quality": "medium"}'
            ),
            Job(
                media_id=media_assets[2].id,
                type="transcode",
                status="queued",
                params='{"format": "aac", "bitrate": "128k"}'
            ),
        ]
        session.add_all(jobs)
        session.commit()
        print(f"✅ Created {len(jobs)} jobs")

        print("\n🎉 Database seeded successfully!")
        print("\nTest credentials:")
        print("  Email: admin@example.com")
        print("  Password: password123")
        print()
        print("  Email: test@example.com")
        print("  Password: password123")

    except Exception as e:
        print(f"❌ Error seeding database: {e}")
        session.rollback()
        sys.exit(1)
    finally:
        session.close()

if __name__ == "__main__":
    seed_database()
