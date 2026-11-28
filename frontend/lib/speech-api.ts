/** Offline speech calls (backend /api/speech). */
import { API_URL, ApiError, checkSession, readErrorDetail } from "./api";

export interface Transcription {
  text: string;
  language: string;
  duration_seconds: number;
  processing_seconds: number;
}

async function post(path: string, init: RequestInit, signal?: AbortSignal, timeoutMs = 5 * 60_000): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: "include",
      cache: "no-store",
      signal: signal ?? AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError("Cannot reach the backend. Check that the API server is running.");
  }
  if (!res.ok) {
    const message = await readErrorDetail(res);
    checkSession(path, res.status, message);
    throw new ApiError(message, res.status);
  }
  return res;
}

/** POST /speech/transcribe. The first call after the server starts is slower (the model loads). */
export async function transcribeAudio(audio: Blob, fileName: string): Promise<Transcription> {
  const body = new FormData();
  body.append("audio", audio, fileName);
  const res = await post("/speech/transcribe", { method: "POST", body });
  return (await res.json()) as Transcription;
}

/** POST /speech/tts: the answer as WAV audio. */
export async function textToSpeech(text: string, signal: AbortSignal): Promise<Blob> {
  const res = await post(
    "/speech/tts",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) },
    signal,
  );
  return res.blob();
}

export interface SpeechStatus {
  enabled: boolean;
  stt: {
    enabled: boolean; found: boolean; loaded: boolean; model: string; model_dir: string;
    device: string; compute_type: string; cpu_threads: number; language: string; error: string | null;
  };
  tts: {
    enabled: boolean; found: boolean; loaded: boolean; voice: string; voice_path: string;
    max_chars: number; error: string | null;
  };
}

export async function getSpeechStatus(): Promise<SpeechStatus> {
  const res = await post("/speech/status", { method: "GET" });
  return (await res.json()) as SpeechStatus;
}
