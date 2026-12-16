"use client";

import { useRef, useState } from "react";
import {
  createASRSession,
  getASRWebSocketUrl,
  transcribe,
  type Locale,
  type RecordPreferences,
} from "../lib/api";
import { ResultFeedback } from "./ResultFeedback";
import { Status } from "./Status";

type ASRModelId = "base" | "whisper_large_v3";

async function recordingToWav(recording: Blob): Promise<Blob> {
  const audioContext = new AudioContext();
  try {
    const decoded = await audioContext.decodeAudioData(await recording.arrayBuffer());
    const sampleRate = 16000;
    const offlineContext = new OfflineAudioContext(
      1,
      Math.ceil(decoded.duration * sampleRate),
      sampleRate,
    );
    const source = offlineContext.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineContext.destination);
    source.start();
    const rendered = await offlineContext.startRendering();
    const samples = rendered.getChannelData(0);
    const wav = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(wav);
    const writeText = (offset: number, value: string) => {
      for (let i = 0; i < value.length; i += 1) {
        view.setUint8(offset + i, value.charCodeAt(i));
      }
    };
    writeText(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeText(8, "WAVE");
    writeText(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeText(36, "data");
    view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }
    return new Blob([wav], { type: "audio/wav" });
  } finally {
    await audioContext.close();
  }
}

export function ASRPanel({
  locale,
  enabled,
  preferences,
  onUsed,
}: {
  locale: Locale;
  enabled: boolean;
  preferences: RecordPreferences;
  onUsed: (interactionId?: string) => void;
}) {
  const recorder = useRef<MediaRecorder | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const chunks = useRef<Blob[]>([]);
  const finalReceived = useRef(false);
  const [modelId, setModelId] = useState<ASRModelId>("base");
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const [interactionId, setInteractionId] = useState<string>();

  async function submit(blob: Blob) {
    setState("busy");
    setMessage(locale === "en" ? "Transcribing…" : "எழுத்தாக்கப்படுகிறது…");
    try {
      const result = await transcribe(blob, locale, enabled, preferences, modelId);
      setTranscript(result.text);
      setInteractionId(result.interaction_id);
      onUsed(result.interaction_id);
      setState("done");
      setMessage(
        `${locale === "en" ? "Completed with" : "முடிக்கப்பட்டது"} ${result.provider_id}`,
      );
    } catch (error) {
      setState("error");
      setMessage(
        error instanceof Error
          ? error.message
          : locale === "en"
            ? "ASR failed"
            : "எழுத்தாக்கம் தோல்வியடைந்தது",
      );
    }
  }

  async function toggleRecording() {
    if (recording) {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: "end" }));
        setState("busy");
        setMessage(locale === "en" ? "Transcribing…" : "எழுத்தாக்கப்படுகிறது…");
      }
      recorder.current?.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks.current = [];
      finalReceived.current = false;
      setTranscript("");
      setInteractionId(undefined);

      // Attempt to establish WebSocket session
      let socket: WebSocket | null = null;
      try {
        if (modelId !== "base") {
          const session = await createASRSession(locale, enabled, modelId);
          const wsUrl = getASRWebSocketUrl(session.stream_url, enabled);
          if (wsUrl) {
          socket = new WebSocket(wsUrl);
          socketRef.current = socket;

          socket.onopen = () => {
            setState("idle");
            setMessage(locale === "en" ? "Listening…" : "கேட்கிறது…");
          };

          socket.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data);
              if (data.type === "ready") {
                setMessage(locale === "en" ? "Listening…" : "கேட்கிறது…");
              } else if (data.type === "partial" && data.text) {
                if (data.text !== "…") {
                  setTranscript(data.text);
                }
              } else if (data.type === "final") {
                finalReceived.current = true;
                if (data.text) setTranscript(data.text);
                setInteractionId(data.interaction_id);
                onUsed(data.interaction_id);
                setState("done");
                setMessage(
                  `${locale === "en" ? "Completed with" : "முடிக்கப்பட்டது"} ${data.provider_id || "external-asr"}`,
                );
              }
            } catch {
              // Ignore non-JSON
            }
          };

          socket.onerror = () => {
            // Keep going, fallback onstop
          };

          socket.onclose = () => {
            socketRef.current = null;
          };
          }
        }
      } catch {
        socketRef.current = null;
      }

      const next = new MediaRecorder(stream);
      next.ondataavailable = async (event) => {
        if (event.data && event.data.size > 0) {
          chunks.current.push(event.data);
          if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
            try {
              const buffer = await event.data.arrayBuffer();
              socketRef.current.send(buffer);
            } catch {
              // Ignore buffer send error
            }
          }
        }
      };

      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (modelId === "base") {
          const blob = new Blob(chunks.current, { type: next.mimeType || "audio/webm" });
          void recordingToWav(blob).then(submit).catch((error: unknown) => {
            setState("error");
            setMessage(error instanceof Error ? error.message : "Could not prepare recorded audio.");
          });
          return;
        }
        // If final transcript was not received via WebSocket within 1.5s, fallback to HTTP upload
        setTimeout(() => {
          if (!finalReceived.current && chunks.current.length > 0) {
            const blob = new Blob(chunks.current, {
              type: next.mimeType || "audio/webm",
            });
            void submit(blob);
          }
        }, 1500);
      };

      next.start(250);
      recorder.current = next;
      setRecording(true);
      setState("idle");
      setMessage(locale === "en" ? "Recording…" : "பதிவு செய்யப்படுகிறது…");
    } catch {
      setState("error");
      setMessage(
        locale === "en"
          ? "Microphone access was not granted."
          : "ஒலிவாங்கி அணுகல் வழங்கப்படவில்லை.",
      );
    }
  }

  async function upload(file?: File) {
    if (file) {
      setTranscript("");
      setInteractionId(undefined);
      await submit(file);
    }
  }

  return (
    <section className="module-panel" aria-labelledby="asr-title">
      <div className="tts-hero">
        <div>
          <h2 id="asr-title">
            {locale === "en" ? "Speech to Text" : "பேச்சிலிருந்து எழுத்து"}
          </h2>
          <p>
            {locale === "en"
              ? "Record or upload audio, choose a recognition model, and read the transcript."
              : "ஒலியைப் பதிவு செய்யுங்கள் அல்லது பதிவேற்றுங்கள். பேச்சறிதல் மாதிரியைத் தேர்ந்தெடுத்து, உரையைப் படியுங்கள்."}
          </p>
        </div>
        <span className="tts-format">ASR</span>
      </div>
      <div className="asr-model-row">
        <div className="asr-model-info">
          <label htmlFor="asr-model">
            {locale === "en" ? "Recognition model" : "ASR model"}
          </label>
          <span>
            {locale === "en" ? "Choose the model for this transcription" : "Choose a model"}
          </span>
        </div>
        <select
          id="asr-model"
          className="asr-model-select"
          value={modelId}
          onChange={(event) => setModelId(event.target.value as ASRModelId)}
          disabled={!enabled || recording || state === "busy"}
        >
          <option value="base">Whisper Tamil Large-v2</option>
          <option value="whisper_large_v3">Finetuned Whisper Large v3</option>
        </select>
      </div>
      <div className="recording-box">
        <button className={recording ? "record recording" : "record"} disabled={!enabled || state === "busy"} onClick={toggleRecording}><span className="record-dot" />{recording ? (locale === "en" ? "Stop recording" : "பதிவை நிறுத்து") : (locale === "en" ? "Start recording" : "பதிவைத் தொடங்கு")}</button>
        <span>{locale === "en" ? "or" : "அல்லது"}</span>
        <label className="file-button">{locale === "en" ? "Upload audio" : "ஒலியைப் பதிவேற்று"}<input type="file" accept="audio/*" disabled={!enabled || state === "busy"} onChange={(event) => void upload(event.target.files?.[0])} /></label>
      </div>
      <Status state={state} message={message} />
      {transcript && <div className="result-card"><span className="result-label">{locale === "en" ? "Transcript" : "எழுத்தாக்கம்"}</span><p>{transcript}</p></div>}
      <ResultFeedback interactionId={interactionId} locale={locale} />
    </section>
  );
}
