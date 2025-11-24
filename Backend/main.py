# Backend/main.py
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .db import get_db, init_db
from .models import ColumnMetadataRecord
from .schemas import MetadataIn, MetadataOut

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_methods=["*"], allow_headers=["*"], allow_credentials=True
)

@app.on_event("startup")
def _startup():
    init_db()

@app.get("/health")
def health():
    return {"ok": True}

@app.post("/api/metadata")
def create_metadata(body: MetadataIn, db: Session = Depends(get_db)):
    # Pydantic v2 -> use model_dump(); (v1 would be .dict())
    columns_list = [c.model_dump() for c in body.columns]

    rec = ColumnMetadataRecord(
        file_name=body.file_name,
        total_rows=body.total_rows,
        total_columns=body.total_columns,
        columns=columns_list,          # <- now plain list[dict]
        payload=body.payload or {},    # <- already a plain dict
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec

@app.get("/api/metadata")
def list_metadata(limit: int = 20, db: Session = Depends(get_db)):
    return db.query(ColumnMetadataRecord)\
             .order_by(ColumnMetadataRecord.id.desc())\
             .limit(limit).all()
