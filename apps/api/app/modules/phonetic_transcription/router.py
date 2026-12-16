from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.dependencies import Container, get_container
from app.core.security import Actor, consented_actor
from app.modules.phonetic_transcription.converter import ipa, tam2lat
from app.platform.records import policy_from_headers

router = APIRouter(prefix="/phonetic-transcription", tags=["phonetic-transcription"])


class TranscriptionRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    dialect: Literal["Jaffna Sri Lankan", "Indian"]


class TranscriptionResult(BaseModel):
    ipa: str


@router.post("", response_model=TranscriptionResult)
async def transcribe(
    request: TranscriptionRequest,
    http_request: Request,
    actor: Annotated[Actor, Depends(consented_actor)],
    container: Annotated[Container, Depends(get_container)],
    save_history: Annotated[str | None, Header(alias="X-Save-History")] = None,
    improvement_consent: Annotated[str | None, Header(alias="X-Improvement-Consent")] = None,
    admin_history_consent: Annotated[str | None, Header(alias="X-Admin-History-Consent")] = None,
    admin_consent_version: Annotated[str | None, Header(alias="X-Admin-Consent-Version")] = None,
) -> TranscriptionResult:
    text = request.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Enter Tamil text to transcribe.")
    transcription = ipa(tam2lat(text), request.dialect)
    policy = policy_from_headers(
        save_history,
        improvement_consent,
        admin_history_consent
        if await container.records.has_history_save_consent(actor.user_id)
        else None,
        admin_consent_version,
    )
    interaction_id = await container.records.create_interaction(
        user_id=actor.user_id,
        module_id="phonetic-transcription",
        query_text=text,
        answer_text=transcription,
        provider_id="thamizhi-ipatrans",
        model_id=request.dialect,
        language="ta-LK",
        policy=policy,
    )
    if interaction_id:
        http_request.state.interaction_id = interaction_id
    return TranscriptionResult(ipa=transcription)
