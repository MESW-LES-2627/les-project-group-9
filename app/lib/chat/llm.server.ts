import {buildPromptInput, RESPONSE_SCHEMA, SYSTEM_INSTRUCTION} from './prompt';
import type {ChatCandidate} from './types';

export const GEMINI_INTERACTIONS_URL =
  'https://generativelanguage.googleapis.com/v1beta/interactions';
export const GEMINI_API_REVISION = '2026-05-20';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const REQUEST_TIMEOUT_MS = 15_000;

export type ChatLlmEnv = {
  CHAT_LLM_PROVIDER?: string;
  CHAT_LLM_API_KEY?: string;
  CHAT_LLM_MODEL?: string;
};

export type GeminiConfig = {apiKey: string; model: string};

/**
 * Reads the server-only model configuration. Returns null when no key is set
 * (or an unsupported provider is selected), so the caller can use the
 * deterministic fallback.
 */
export function readGeminiConfig(
  env: ChatLlmEnv | null | undefined,
): GeminiConfig | null {
  if (!env) return null;
  const provider = env.CHAT_LLM_PROVIDER?.trim().toLowerCase() || 'gemini';
  if (provider !== 'gemini') return null;

  const apiKey = env.CHAT_LLM_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    apiKey,
    model: env.CHAT_LLM_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
  };
}

export type GeminiRequestOptions = {
  question: string;
  localeTag: string;
  candidates: readonly ChatCandidate[];
  bestSelling?: boolean;
};

export function buildGeminiRequest(
  config: GeminiConfig,
  {question, localeTag, candidates, bestSelling = false}: GeminiRequestOptions,
) {
  return {
    model: config.model,
    store: false,
    system_instruction: SYSTEM_INSTRUCTION,
    input: buildPromptInput(question, localeTag, candidates, bestSelling),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: RESPONSE_SCHEMA,
    },
  };
}

/** Extracts the model text from a Gemini Interactions API response. */
export function parseGeminiResponse(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  if (record.error) return null;
  if (!Array.isArray(record.steps)) return null;

  const parts: string[] = [];
  for (const step of record.steps) {
    if (!step || typeof step !== 'object') continue;
    const value = step as Record<string, unknown>;
    if (value.type !== 'model_output' || !Array.isArray(value.content)) {
      continue;
    }
    for (const content of value.content) {
      if (!content || typeof content !== 'object') continue;
      const item = content as Record<string, unknown>;
      if (item.type === 'text' && typeof item.text === 'string') {
        parts.push(item.text);
      }
    }
  }

  const text = parts.join('').trim();
  return text || null;
}

/**
 * Calls Gemini and returns the raw JSON text, or null on any failure (missing
 * configuration is checked by the caller). Never logs the question or answer.
 */
export async function requestGeminiAnswer({
  config,
  options,
  fetchImpl = fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
}: {
  config: GeminiConfig;
  options: GeminiRequestOptions;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<string | null> {
  const fetcher = fetchImpl;
  let response: Response;
  try {
    response = await fetcher(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-goog-api-key': config.apiKey,
        'Api-Revision': GEMINI_API_REVISION,
      },
      body: JSON.stringify(buildGeminiRequest(config, options)),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    console.error(
      '[chat] Model request failed:',
      error instanceof Error ? error.name : 'unknown',
    );
    return null;
  }

  if (!response.ok) {
    console.error(`[chat] Model HTTP ${response.status}`);
    return null;
  }

  const body = await response.json().catch(() => null);
  const text = parseGeminiResponse(body);
  if (!text) {
    console.error('[chat] Model response had no answer text');
    return null;
  }
  return text;
}
