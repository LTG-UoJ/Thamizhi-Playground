from typing import Literal

from pydantic import BaseModel

from typing import Literal

from pydantic import BaseModel

ASRModelId = Literal["base", "whisper_large_v3"]

class ASRSessionRequest(BaseModel):
    language: Literal["en", "ta-LK"] = "en"
    mode: Literal["live", "batch"] = "live"
    model_id: ASRModelId = "base"


class ASRSession(BaseModel):
    session_id: str
    status: str
    stream_url: str
    provider_id: str


class Transcript(BaseModel):
    text: str
    language: str
    provider_id: str
    confidence: float | None = None
    interaction_id: str | None = None
