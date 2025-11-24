# Backend/schemas.py
from pydantic import BaseModel
from typing import List, Optional, Any, Dict

class ColumnDef(BaseModel):
    source_column: Optional[str] = None
    type: Optional[str] = None
    description: Optional[str] = ""
    sample: List[Any] = []

class MetadataIn(BaseModel):
    file_name: str
    total_rows: int = 0
    total_columns: int = 0
    columns: List[ColumnDef] = []
    # >>> This is the field your traceback shows is missing
    payload: Dict[str, Any] = {}

class MetadataOut(MetadataIn):
    id: int
    created_at: str
