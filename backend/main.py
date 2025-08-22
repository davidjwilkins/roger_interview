from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from beanie import init_beanie, PydanticObjectId
from motor.motor_asyncio import AsyncIOMotorClient
from contextlib import asynccontextmanager
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
import os
import difflib
from dotenv import load_dotenv
from models import User, Transcript, MedicalHistory
from repositories import UserRepository, TranscriptRepository, MedicalHistoryRepository
from services import UserService, TranscriptService, MedicalHistoryService, VersionConflictException

# Load environment variables from .env file
load_dotenv()

class TranscriptRequest(BaseModel):
    version: int
    content: str
    summary: Optional[str] = None
    visit_timestamp: Optional[str] = None

class TranscriptUpdateRequest(BaseModel):
    version: Optional[int] = None
    content: Optional[str] = None
    summary: Optional[str] = None

class MedicalHistoryUpdateRequest(BaseModel):
    version: Optional[int] = None
    content: Optional[str] = None
    summary: Optional[str] = None

class UserCreateRequest(BaseModel):
    name: str
    date_of_birth: str

class UserWithRecentTranscript(BaseModel):
    id: Optional[str] = None
    name: str
    date_of_birth: str
    recent_transcript_summary: Optional[str] = None

class VersionConflictError(BaseModel):
    error: str = "Version conflict"
    current_version: int
    current_content: str
    current_summary: Optional[str] = None
    proposed_content: Optional[str] = None
    content_diff: List[str]

def create_diff(current_content: str, proposed_content: str) -> List[str]:
    current_lines = current_content.splitlines(keepends=True)
    proposed_lines = proposed_content.splitlines(keepends=True)
    diff = list(difflib.unified_diff(
        current_lines, 
        proposed_lines, 
        fromfile='current', 
        tofile='proposed',
        n=3
    ))
    return diff

@asynccontextmanager
async def lifespan(app: FastAPI):
    mongodb_url = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
    database_name = os.getenv("DATABASE_NAME", "roger_db")
    client = AsyncIOMotorClient(mongodb_url)
    await init_beanie(database=client[database_name], document_models=[User, Transcript, MedicalHistory])
    yield

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
async def root():
    return {"message": "Hello World"}

@app.get("/users", response_model=List[User])
async def list_users():
    return await UserRepository.get_all()

@app.get("/users/{user_id}", response_model=UserWithRecentTranscript)
async def get_user(user_id: PydanticObjectId):
    user = await UserRepository.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get the most recent transcript with a non-empty summary
    recent_transcript = await TranscriptRepository.get_most_recent_with_summary_by_user_id(user_id)
    recent_summary = recent_transcript.summary if recent_transcript else None
    
    return UserWithRecentTranscript(
        id=str(user.id),
        name=user.name,
        date_of_birth=user.date_of_birth.isoformat(),
        recent_transcript_summary=recent_summary
    )

@app.post("/users", response_model=User)
async def create_user(request: UserCreateRequest):
    from datetime import datetime
    date_of_birth = datetime.strptime(request.date_of_birth, "%Y-%m-%d").date()
    return await UserService.create_user(name=request.name, date_of_birth=date_of_birth)

@app.get("/users/{user_id}/transcripts", response_model=List[Transcript])
async def get_user_transcripts(
    user_id: PydanticObjectId, 
    limit: Optional[int] = None, 
    after: Optional[PydanticObjectId] = None
):
    user = await UserRepository.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return await TranscriptRepository.get_by_user_id_with_pagination(user_id, limit, after)

@app.get("/users/{user_id}/medical-history", response_model=List[MedicalHistory])
async def get_user_medical_history(user_id: PydanticObjectId):
    user = await UserRepository.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return await MedicalHistoryRepository.get_by_user_id(user_id)

@app.post("/users/{user_id}/transcripts", response_model=Transcript)
async def add_transcript(user_id: PydanticObjectId, request: TranscriptRequest):
    visit_timestamp = None
    if request.visit_timestamp:
        visit_timestamp = datetime.fromisoformat(request.visit_timestamp.replace('Z', '+00:00'))
    
    transcript = await TranscriptService.add_transcript(
        user_id=user_id,
        version=request.version,
        content=request.content,
        summary=request.summary,
        visit_timestamp=visit_timestamp
    )
    if not transcript:
        raise HTTPException(status_code=404, detail="User not found")
    return transcript

@app.patch("/transcripts/{transcript_id}", response_model=Transcript)
async def update_transcript(transcript_id: PydanticObjectId, request: TranscriptUpdateRequest):
    try:
        transcript = await TranscriptService.update_transcript(
            transcript_id=transcript_id,
            version=request.version,
            content=request.content,
            summary=request.summary
        )
        if not transcript:
            raise HTTPException(status_code=404, detail="Transcript not found")
        return transcript
    except VersionConflictException as e:
        content_diff = create_diff(e.current_content, e.proposed_content or "")
        conflict_error = VersionConflictError(
            current_version=e.current_version,
            current_content=e.current_content,
            current_summary=e.current_summary,
            proposed_content=e.proposed_content,
            content_diff=content_diff
        )
        raise HTTPException(status_code=409, detail=conflict_error.dict())

@app.patch("/users/{user_id}/medical-history", response_model=MedicalHistory)
async def update_medical_history(user_id: PydanticObjectId, request: MedicalHistoryUpdateRequest):
    try:
        medical_history = await MedicalHistoryService.update_medical_history_by_user(
            user_id=user_id,
            version=request.version,
            content=request.content,
            summary=request.summary
        )
        if not medical_history:
            raise HTTPException(status_code=404, detail="User not found or medical history not found")
        return medical_history
    except VersionConflictException as e:
        content_diff = create_diff(e.current_content, e.proposed_content or "")
        conflict_error = VersionConflictError(
            current_version=e.current_version,
            current_content=e.current_content,
            current_summary=e.current_summary,
            proposed_content=e.proposed_content,
            content_diff=content_diff
        )
        raise HTTPException(status_code=409, detail=conflict_error.dict())