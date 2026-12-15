from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.security import Actor, consented_actor
from app.modules.phonetic_transcription.converter import ipa, tam2lat

router = APIRouter(prefix="/phonetic-transcription", tags=["phonetic-transcription"])


class TranscriptionRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    dialect: Literal["Jaffna Sri Lankan", "Indian"]


class TranscriptionResult(BaseModel):
    ipa: str


@router.post("", response_model=TranscriptionResult)
def transcribe(
    request: TranscriptionRequest,
    _actor: Annotated[Actor, Depends(consented_actor)],
) -> TranscriptionResult:
    text = request.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Enter Tamil text to transcribe.")
    return TranscriptionResult(ipa=ipa(tam2lat(text), request.dialect))
