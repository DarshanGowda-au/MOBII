# Backend/models.py
from sqlalchemy import Column, Integer, String, DateTime, func
from sqlalchemy.dialects.postgresql import JSONB
from .db import Base  # <<< make sure this import exists

class ColumnMetadataRecord(Base):
    __tablename__ = "column_metadata"

    id            = Column(Integer, primary_key=True, index=True)
    file_name     = Column(String,  nullable=False)
    total_rows    = Column(Integer, nullable=False, server_default="0")
    total_columns = Column(Integer, nullable=False, server_default="0")
    created_at    = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    columns       = Column(JSONB,   nullable=False, server_default='[]')
    payload       = Column(JSONB,   nullable=False, server_default='{}')
