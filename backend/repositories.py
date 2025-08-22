from typing import List, Optional
from beanie import PydanticObjectId
from models import User, Transcript, MedicalHistory

class UserRepository:
    @staticmethod
    async def get_all() -> List[User]:
        return await User.find_all().to_list()
    
    @staticmethod
    async def get_by_id(user_id: PydanticObjectId) -> Optional[User]:
        return await User.get(user_id)
    
    @staticmethod
    async def create(user: User) -> User:
        return await user.insert()
    
    @staticmethod
    async def update(user_id: PydanticObjectId, update_data: dict) -> Optional[User]:
        user = await User.get(user_id)
        if user:
            await user.update({"$set": update_data})
            return await User.get(user_id)
        return None
    
    @staticmethod
    async def delete(user_id: PydanticObjectId) -> bool:
        user = await User.get(user_id)
        if user:
            await user.delete()
            return True
        return False

class TranscriptRepository:
    @staticmethod
    async def get_all() -> List[Transcript]:
        return await Transcript.find_all().to_list()
    
    @staticmethod
    async def get_by_id(transcript_id: PydanticObjectId) -> Optional[Transcript]:
        return await Transcript.get(transcript_id)
    
    @staticmethod
    async def get_by_user_id(user_id: PydanticObjectId) -> List[Transcript]:
        return await Transcript.find(Transcript.user_id == user_id).to_list()
    
    @staticmethod
    async def get_most_recent_by_user_id(user_id: PydanticObjectId) -> Optional[Transcript]:
        return await Transcript.find(Transcript.user_id == user_id).sort(-Transcript.visit_timestamp).first_or_none()
    
    @staticmethod
    async def get_most_recent_with_summary_by_user_id(user_id: PydanticObjectId) -> Optional[Transcript]:
        """Get the most recent transcript that has a non-empty summary."""
        return await Transcript.find(
            Transcript.user_id == user_id,
            Transcript.summary != None,
            Transcript.summary != ""
        ).sort(-Transcript.visit_timestamp).first_or_none()
    
    @staticmethod
    async def get_by_user_id_with_pagination(user_id: PydanticObjectId, limit: Optional[int] = None, after: Optional[PydanticObjectId] = None) -> List[Transcript]:
        query = Transcript.find(Transcript.user_id == user_id)
        
        if after:
            after_transcript = await Transcript.get(after)
            if after_transcript:
                query = query.find(Transcript.visit_timestamp < after_transcript.visit_timestamp)
        
        query = query.sort(-Transcript.visit_timestamp)
        
        if limit:
            query = query.limit(limit)
        
        return await query.to_list()
    
    @staticmethod
    async def create(transcript: Transcript) -> Transcript:
        return await transcript.insert()
    
    @staticmethod
    async def update(transcript_id: PydanticObjectId, update_data: dict) -> Optional[Transcript]:
        transcript = await Transcript.get(transcript_id)
        if transcript:
            await transcript.update({"$set": update_data})
            return await Transcript.get(transcript_id)
        return None
    
    @staticmethod
    async def delete(transcript_id: PydanticObjectId) -> bool:
        transcript = await Transcript.get(transcript_id)
        if transcript:
            await transcript.delete()
            return True
        return False

class MedicalHistoryRepository:
    @staticmethod
    async def get_all() -> List[MedicalHistory]:
        return await MedicalHistory.find_all().to_list()
    
    @staticmethod
    async def get_by_id(medical_history_id: PydanticObjectId) -> Optional[MedicalHistory]:
        return await MedicalHistory.get(medical_history_id)
    
    @staticmethod
    async def get_by_user_id(user_id: PydanticObjectId) -> List[MedicalHistory]:
        return await MedicalHistory.find(MedicalHistory.user_id == user_id).to_list()
    
    @staticmethod
    async def create(medical_history: MedicalHistory) -> MedicalHistory:
        return await medical_history.insert()
    
    @staticmethod
    async def update(medical_history_id: PydanticObjectId, update_data: dict) -> Optional[MedicalHistory]:
        medical_history = await MedicalHistory.get(medical_history_id)
        if medical_history:
            await medical_history.update({"$set": update_data})
            return await MedicalHistory.get(medical_history_id)
        return None
    
    @staticmethod
    async def update_by_user_id(user_id: PydanticObjectId, update_data: dict) -> Optional[MedicalHistory]:
        medical_history = await MedicalHistory.find_one(MedicalHistory.user_id == user_id)
        if medical_history:
            await medical_history.update({"$set": update_data})
            return await MedicalHistory.find_one(MedicalHistory.user_id == user_id)
        return None
    
    @staticmethod
    async def delete(medical_history_id: PydanticObjectId) -> bool:
        medical_history = await MedicalHistory.get(medical_history_id)
        if medical_history:
            await medical_history.delete()
            return True
        return False