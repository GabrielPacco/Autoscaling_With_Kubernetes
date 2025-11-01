import os, time, jwt, bcrypt
from fastapi import HTTPException, Depends
from sqlalchemy.orm import Session
from .db import SessionLocal
JWT_SECRET = os.getenv("JWT_SECRET", "change")
JWT_EXPIRE_MIN = int(os.getenv("JWT_EXPIRE_MIN", "120"))

def get_db():
    db = SessionLocal()
    try: yield db
    finally: db.close()

def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_password(pw: str, pw_hash: str) -> bool:
    return bcrypt.checkpw(pw.encode(), pw_hash.encode())

def create_token(sub: str) -> str:
    now = int(time.time())
    payload = {"sub": sub, "iat": now, "exp": now + JWT_EXPIRE_MIN*60}
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")

def require_auth(token: str | None) -> int:
    if not token: raise HTTPException(status_code=401, detail="Missing token")
    try:
        token = token.replace("Bearer ", "")
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return int(payload["sub"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")
