import type {HydrogenRouterContextProvider} from '@shopify/hydrogen';
import {toAppLocale} from '~/lib/i18n';
import {
  buildFallbackReply,
  parseLlmAnswer,
  rankCandidates,
  resolveLlmAnswer,
} from './answer';
import {readGeminiConfig, requestGeminiAnswer} from './llm.server';
import {extractSearchTerms} from './question';
import {searchChatProducts} from './retrieval.server';
import type {ChatReply} from './types';

type ChatContext = Pick<HydrogenRouterContextProvider, 'storefront' | 'env'>;

export type AnswerChatOptions = {
  question: string;
  context: ChatContext;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

/** Shopify retrieval failed; the caller should show a retryable error. */
export class ChatUnavailableError extends Error {
  constructor() {
    super('Chat product search unavailable');
    this.name = 'ChatUnavailableError';
  }
}

/**
 * Answers a product question from the store catalog:
 * 1. extract search terms and retrieve matching Shopify products;
 * 2. rank them locally and drop weak/fuzzy matches;
 * 3. if Gemini is configured, ask it to choose and word the answer from those
 *    records only (falling back to deterministic product results on failure);
 * 4. validate its JSON and map handles back to trusted product data.
 */
export async function answerProductQuestion({
  question,
  context,
  fetchImpl,
  timeoutMs,
}: AnswerChatOptions): Promise<ChatReply> {
  const terms = extractSearchTerms(question);
  if (!terms.length) return {kind: 'unknown'};

  let products;
  try {
    products = await searchChatProducts(context, terms.join(' '));
  } catch (error) {
    console.error(
      '[chat] Catalog search failed:',
      error instanceof Error ? error.name : 'unknown',
    );
    throw new ChatUnavailableError();
  }

  const candidates = rankCandidates(question, products);
  if (!candidates.length) return {kind: 'unknown'};

  const config = readGeminiConfig(context.env);
  if (!config) return buildFallbackReply(candidates);

  const raw = await requestGeminiAnswer({
    config,
    options: {
      question,
      localeTag: toAppLocale(context.storefront.i18n).tag,
      candidates,
    },
    ...(fetchImpl ? {fetchImpl} : {}),
    ...(timeoutMs ? {timeoutMs} : {}),
  });

  if (raw === null) return buildFallbackReply(candidates);

  const parsed = parseLlmAnswer(raw);
  if (!parsed) return buildFallbackReply(candidates);

  return resolveLlmAnswer(parsed, candidates);
}
