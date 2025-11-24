# Backend/db.py
import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# Load .env if present (optional when you set env var in shell)
load_dotenv("Backend/.env")

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://mobii_user:drc123@localhost:5432/mobii_db",
)

engine = create_engine(DATABASE_URL, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

# >>> This is the Base your models will inherit from
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    # Import models **inside** this function to avoid circular imports
    from . import models  # noqa: F401
    Base.metadata.create_all(bind=engine)
