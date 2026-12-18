import type {HydrogenRouterContextProvider} from '@shopify/hydrogen';
import {toAppLocale} from '~/lib/i18n';
import {
  buildFallbackReply,
  MAX_CONTEXT_PRODUCTS,
  parseLlmAnswer,
  rankCandidates,
  resolveLlmAnswer,
} from './answer';
import {detectChatIntent, isStoreTopic, type StoreTopic} from './intent';
import {readGeminiConfig, requestGeminiAnswer} from './llm.server';
import {extractSearchTerms} from './question';
import {
  getBestSellingChatProducts,
  getStoreInfoDocument,
  searchChatProducts,
} from './retrieval.server';
import {excerpt, pickSection, toSections} from './store-info';
import type {ChatCandidate, ChatReply} from './types';

type StoreContext = Pick<HydrogenRouterContextProvider, 'storefront' | 'env'>;
type ChatContext = StoreContext &
  Pick<HydrogenRouterContextProvider, 'customerAccount'>;

type ModelOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

export type AnswerChatOptions = ModelOptions & {
  question: string;
  context: ChatContext;
};

/** Shopify retrieval failed; the caller should show a retryable error. */
export class ChatUnavailableError extends Error {
  constructor() {
    super('Chat store data unavailable');
    this.name = 'ChatUnavailableError';
  }
}

/**
 * Answers a shopper question from the source that covers it:
 * - shipping, returns and sizing: the store's own policy or size guide;
 * - orders: where to see them, after login (order data is never read here);
 * - a request for a person: the contact form;
 * - anything else: the catalog (`answerProductQuestion`).
 */
export async function answerQuestion({
  question,
  context,
  ...modelOptions
}: AnswerChatOptions): Promise<ChatReply> {
  const intent = detectChatIntent(question);

  if (intent === 'handoff') return {kind: 'handoff'};
  if (intent === 'orders') {
    const loggedIn = await context.customerAccount
      .isLoggedIn()
      .catch(() => false);
    return {kind: 'orders', loggedIn};
  }
  if (isStoreTopic(intent)) {
    return answerStoreQuestion(question, intent, context);
  }
  return answerProductQuestion({
    question,
    context,
    bestSelling: intent === 'best-selling',
    ...modelOptions,
  });
}

/** Runs a Shopify read, turning any failure into a retryable chat error. */
async function retrieve<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    console.error(
      '[chat] Store data request failed:',
      error instanceof Error ? error.name : 'unknown',
    );
    throw new ChatUnavailableError();
  }
}

/**
 * Quotes the part of the policy or size guide that fits the question. The text
 * is never reworded by the model: shoppers rely on policies as written.
 */
async function answerStoreQuestion(
  question: string,
  topic: StoreTopic,
  context: StoreContext,
): Promise<ChatReply> {
  const document = await retrieve(() => getStoreInfoDocument(context, topic));
  const section = document && pickSection(question, toSections(document.html));
  if (!section) return {kind: 'unknown'};
  return {
    kind: 'store-info',
    topic,
    heading: section.heading,
    paragraphs: excerpt(section.paragraphs),
    path: document.path,
  };
}

/**
 * Answers a product question from the store catalog:
 * 1. extract search terms and retrieve matching Shopify products;
 * 2. rank them locally and drop weak/fuzzy matches;
 * 3. if Gemini is configured, ask it to choose and word the answer from those
 *    records only (falling back to deterministic product results on failure);
 * 4. validate its JSON and map handles back to trusted product data.
 */
async function answerProductQuestion({
  question,
  context,
  bestSelling,
  fetchImpl,
  timeoutMs,
}: ModelOptions & {
  question: string;
  context: StoreContext;
  bestSelling: boolean;
}): Promise<ChatReply> {
  let candidates: ChatCandidate[];
  if (bestSelling) {
    const products = await retrieve(() => getBestSellingChatProducts(context));
    candidates = products.slice(0, MAX_CONTEXT_PRODUCTS);
  } else {
    const terms = extractSearchTerms(question);
    if (!terms.length) return {kind: 'unknown'};
    const products = await retrieve(() =>
      searchChatProducts(context, terms.join(' ')),
    );
    candidates = rankCandidates(question, products);
  }

  if (!candidates.length) return {kind: 'unknown'};

  const config = readGeminiConfig(context.env);
  if (!config) return buildFallbackReply(candidates);

  const raw = await requestGeminiAnswer({
    config,
    options: {
      question,
      localeTag: toAppLocale(context.storefront.i18n).tag,
      candidates,
      bestSelling,
    },
    ...(fetchImpl ? {fetchImpl} : {}),
    ...(timeoutMs ? {timeoutMs} : {}),
  });

  if (raw === null) return buildFallbackReply(candidates);

  const parsed = parseLlmAnswer(raw);
  if (!parsed) return buildFallbackReply(candidates);

  return resolveLlmAnswer(parsed, candidates);
}
