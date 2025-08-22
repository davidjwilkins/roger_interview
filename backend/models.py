from beanie import Document, PydanticObjectId
from datetime import date, datetime
from typing import Optional

class User(Document):
    name: str
    date_of_birth: date
    
    class Settings:
        name = "users"

class Transcript(Document):
    user_id: PydanticObjectId
    version: int
    content: str
    summary: Optional[str] = None
    visit_timestamp: datetime
    
    class Settings:
        name = "transcripts"

class MedicalHistory(Document):
    user_id: PydanticObjectId
    version: int
    content: str
    summary: Optional[str] = None
    
    class Settings:
        name = "medical_histories"