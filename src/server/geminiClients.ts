import { GoogleGenAI } from '@google/genai';

let cachedKey: string | undefined;
let cachedAi: GoogleGenAI | null = null;
let cachedDecisionsAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;
let cachedLiveAi: GoogleGenAI | null = null;

function ensureClients(apiKey: string) {
  if (cachedKey !== apiKey || !cachedAi || !cachedDecisionsAi || !cachedAudioAi || !cachedLiveAi) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedDecisionsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return {
    ai: cachedAi,
    decisionsAi: cachedDecisionsAi,
    audioAi: cachedAudioAi,
    liveAi: cachedLiveAi,
  };
}

export function getServerGeminiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return ensureClients(apiKey);
}

export function formatGeminiHttpError(err: unknown): { status: number; code: string; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('403')) {
    return { status: 403, code: 'PERMISSION_DENIED', message: msg };
  }
  if (lower.includes('api_key_invalid') || (lower.includes('400') && lower.includes('key'))) {
    return { status: 400, code: 'API_KEY_INVALID', message: msg };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return { status: 429, code: 'RESOURCE_EXHAUSTED', message: msg };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return { status: 404, code: 'MODEL_NOT_FOUND', message: msg };
  }
  return { status: 502, code: 'GEMINI_UPSTREAM_ERROR', message: msg };
}
