// ElevenLabs text-to-speech "with timestamps": the audio AND the time of every character, which drives the lips and the
// word-by-word captions. https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps

import { z } from 'zod';
import type { ResolvedVoice } from './clips';

const API = 'https://api.elevenlabs.io/v1';
const OUTPUT_FORMAT = 'mp3_44100_128';
const TIMEOUT_MS = 90_000;
/** Context sentences keep the intonation continuous across separately generated lines (not offered by v3). */
const CONTEXT_UNSUPPORTED = /^eleven_v3/;

const Alignment = z.object({
  characters: z.array(z.string()),
  character_start_times_seconds: z.array(z.number()),
  character_end_times_seconds: z.array(z.number()),
});
const Response = z.object({ audio_base64: z.string().min(1), alignment: Alignment.nullable().optional() });

export interface SpeechRequest {
  apiKey: string;
  voice: ResolvedVoice;
  text: string;
  previousText?: string;
  nextText?: string;
  seed: number;
}

export interface Speech {
  audio: Buffer;
  chars: Array<{ char: string; start: number; end: number }>;
}

export class VoiceApiError extends Error {
  override name = 'VoiceApiError';
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function explain(status: number, body: string): string {
  if (status === 401) return 'Clé ElevenLabs refusée (ELEVENLABS_API_KEY dans .env).';
  if (status === 402 || /quota|credits/i.test(body)) return 'Crédits ElevenLabs épuisés.';
  if (status === 404) return 'Voix introuvable : vérifie l’identifiant de voix de la mascotte.';
  if (status === 429) return 'Trop de demandes à ElevenLabs : réessaie dans une minute.';
  return `ElevenLabs a répondu ${status} : ${body.slice(0, 300)}`;
}

export async function synthesize(request: SpeechRequest): Promise<Speech> {
  const { voice } = request;
  const withContext = !CONTEXT_UNSUPPORTED.test(voice.model);
  const body = {
    text: request.text,
    model_id: voice.model,
    seed: request.seed,
    voice_settings: {
      stability: voice.stability,
      similarity_boost: voice.similarity,
      style: voice.style,
      use_speaker_boost: true,
      speed: voice.speed,
    },
    ...(withContext && request.previousText ? { previous_text: request.previousText } : {}),
    ...(withContext && request.nextText ? { next_text: request.nextText } : {}),
  };
  const url = `${API}/text-to-speech/${encodeURIComponent(voice.voiceId)}/with-timestamps?output_format=${OUTPUT_FORMAT}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'xi-api-key': request.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  if (!response.ok) throw new VoiceApiError(explain(response.status, text), response.status);
  const parsed = Response.safeParse(JSON.parse(text));
  if (!parsed.success) throw new VoiceApiError('Réponse ElevenLabs inattendue (format changé ?)', response.status);
  const alignment = parsed.data.alignment;
  if (!alignment) throw new VoiceApiError('ElevenLabs n’a pas renvoyé le minutage des lettres', response.status);
  const chars = alignment.characters.map((char, i) => ({
    char,
    start: alignment.character_start_times_seconds[i] ?? 0,
    end: alignment.character_end_times_seconds[i] ?? 0,
  }));
  return { audio: Buffer.from(parsed.data.audio_base64, 'base64'), chars };
}
