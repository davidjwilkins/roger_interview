from typing import Optional
from datetime import datetime
from beanie import PydanticObjectId
from beanie.odm.operators.update.general import Set
from models import User, Transcript, MedicalHistory
from repositories import UserRepository, TranscriptRepository, MedicalHistoryRepository
from llm_service import LLMService

class VersionConflictException(Exception):
    def __init__(self, current_version: int, current_content: str, current_summary: Optional[str], proposed_content: Optional[str]):
        self.current_version = current_version
        self.current_content = current_content
        self.current_summary = current_summary
        self.proposed_content = proposed_content
        super().__init__("Version conflict detected")

class UserService:
    @staticmethod
    async def create_user(name: str, date_of_birth) -> User:
        user = User(name=name, date_of_birth=date_of_birth)
        return await UserRepository.create(user)
    
    @staticmethod
    async def update_user(user_id: PydanticObjectId, name: Optional[str] = None, date_of_birth=None) -> Optional[User]:
        update_data = {}
        if name is not None:
            update_data["name"] = name
        if date_of_birth is not None:
            update_data["date_of_birth"] = date_of_birth
        
        if update_data:
            return await UserRepository.update(user_id, update_data)
        return await UserRepository.get_by_id(user_id)

class TranscriptService:
    @staticmethod
    async def add_transcript(user_id: PydanticObjectId, version: int, content: str, summary: Optional[str] = None, visit_timestamp: Optional[datetime] = None) -> Optional[Transcript]:
        user = await UserRepository.get_by_id(user_id)
        if not user:
            return None
        
        # Generate LLM summary if content provided and no summary given
        if not summary and content and content.strip():
            # Get medical history summary for context
            medical_histories = await MedicalHistoryRepository.get_by_user_id(user_id)
            medical_history_summary = None
            if medical_histories and len(medical_histories) > 0:
                medical_history_summary = medical_histories[0].summary
            
            summary = await LLMService.generate_summary(content, medical_history_summary)
        
        transcript = Transcript(
            user_id=user_id,
            version=version,
            content=content,
            summary=summary,
            visit_timestamp=visit_timestamp or datetime.now()
        )
        return await TranscriptRepository.create(transcript)
    
    @staticmethod
    async def update_transcript(transcript_id: PydanticObjectId, version: Optional[int] = None, 
                              content: Optional[str] = None, summary: Optional[str] = None) -> Optional[Transcript]:
        # Use simple approach without transactions for now - can be enhanced later
        # async with await Transcript.get_pymongo_collection().start_session() as session:
        #     async with session.start_transaction():
        current_transcript = await TranscriptRepository.get_by_id(transcript_id)
        if not current_transcript:
            return None
        
        if version is not None and current_transcript.version != version:
            raise VersionConflictException(
                current_version=current_transcript.version,
                current_content=current_transcript.content,
                current_summary=current_transcript.summary,
                proposed_content=content
            )
        
        old_content = current_transcript.content
        old_summary = current_transcript.summary
        
        update_data = {}
        if version is not None:
            update_data["version"] = version + 1
        if content is not None:
            update_data["content"] = content
        
        # Generate new summary with LLM
        if content is not None and content != old_content:
            if not old_content or old_content.strip() == "":
                # First time content - generate full summary with medical history context
                # Get medical history summary for context
                medical_histories = await MedicalHistoryRepository.get_by_user_id(current_transcript.user_id)
                medical_history_summary = None
                if medical_histories and len(medical_histories) > 0:
                    medical_history_summary = medical_histories[0].summary
                
                new_summary = await LLMService.generate_summary(content, medical_history_summary)
                update_data["summary"] = new_summary
            else:
                # Update existing summary with diff (no medical history context needed)
                content_diff = LLMService.create_content_diff(old_content, content)
                new_summary = await LLMService.update_summary_with_diff(
                    old_summary or "", content_diff, content
                )
                # Only update summary if LLM didn't return "no changes"
                if new_summary.lower().strip() != "no changes":
                    update_data["summary"] = new_summary
        elif content is not None and content == old_content:
            # Content unchanged - keep existing summary
            pass  # Don't update summary
        elif summary is not None:
            update_data["summary"] = summary
        
        if update_data:
            return await TranscriptRepository.update(transcript_id, update_data)
        return current_transcript

class MedicalHistoryService:
    @staticmethod
    async def create_medical_history(user_id: PydanticObjectId, version: int, content: str, summary: Optional[str] = None) -> Optional[MedicalHistory]:
        user = await UserRepository.get_by_id(user_id)
        if not user:
            return None
        
        medical_history = MedicalHistory(
            user_id=user_id,
            version=version,
            content=content,
            summary=summary
        )
        return await MedicalHistoryRepository.create(medical_history)
    
    @staticmethod
    async def update_medical_history_by_user(user_id: PydanticObjectId, version: Optional[int] = None,
                                           content: Optional[str] = None, summary: Optional[str] = None) -> Optional[MedicalHistory]:
        # Use simple approach without transactions for now - can be enhanced later
        # async with await MedicalHistory.get_pymongo_collection().start_session() as session:
        #     async with session.start_transaction():
        user = await UserRepository.get_by_id(user_id)
        if not user:
            return None
        
        existing = await MedicalHistoryRepository.get_by_user_id(user_id)
        
        if not existing:
            # Create new medical history with LLM summary if content provided
            new_summary = summary
            if content and content.strip():
                new_summary = await LLMService.generate_summary(content)
            
            medical_history = MedicalHistory(
                user_id=user_id,
                version=version or 1,
                content=content or "",
                summary=new_summary
            )
            return await MedicalHistoryRepository.create(medical_history)
        
        current_medical_history = existing[0]
        
        if version is not None and current_medical_history.version != version:
            raise VersionConflictException(
                current_version=current_medical_history.version,
                current_content=current_medical_history.content,
                current_summary=current_medical_history.summary,
                proposed_content=content
            )
        
        old_content = current_medical_history.content
        old_summary = current_medical_history.summary
        
        update_data = {}
        if version is not None:
            update_data["version"] = version + 1
        if content is not None:
            update_data["content"] = content
        
        # Generate new summary with LLM
        if content is not None and content != old_content:
            if not old_content or old_content.strip() == "":
                # First time content - generate full summary
                new_summary = await LLMService.generate_summary(content)
                update_data["summary"] = new_summary
            else:
                # Update existing summary with diff
                content_diff = LLMService.create_content_diff(old_content, content)
                new_summary = await LLMService.update_summary_with_diff(
                    old_summary or "", content_diff, content
                )
                # Only update summary if LLM didn't return "no changes"
                if new_summary.lower().strip() != "no changes":
                    update_data["summary"] = new_summary
        elif content is not None and content == old_content:
            # Content unchanged - keep existing summary
            pass  # Don't update summary
        elif summary is not None:
            update_data["summary"] = summary
        
        if update_data:
            return await MedicalHistoryRepository.update_by_user_id(user_id, update_data)
        
        return current_medical_history
    
    @staticmethod
    async def update_medical_history(medical_history_id: PydanticObjectId, version: Optional[int] = None,
                                   content: Optional[str] = None, summary: Optional[str] = None) -> Optional[MedicalHistory]:
        update_data = {}
        if version is not None:
            update_data["version"] = version
        if content is not None:
            update_data["content"] = content
        if summary is not None:
            update_data["summary"] = summary
        
        if update_data:
            return await MedicalHistoryRepository.update(medical_history_id, update_data)
        return await MedicalHistoryRepository.get_by_id(medical_history_id)