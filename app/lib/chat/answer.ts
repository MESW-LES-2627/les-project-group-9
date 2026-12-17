import {extractSearchTerms, normalizeText, wordForms} from './question';
import type {
  ChatCandidate,
  ChatProduct,
  ChatReply,
  LlmAnswer,
} from './types';

export const MAX_RESULT_PRODUCTS = 3;
export const MAX_CONTEXT_PRODUCTS = 6;
export const MAX_ANSWER_LENGTH = 600;

export function toChatProduct(candidate: ChatCandidate): ChatProduct {
  return {
    id: candidate.id,
    title: candidate.title,
    handle: candidate.handle,
    image: candidate.image,
    price: candidate.price,
    availableForSale: candidate.availableForSale,
  };
}

/** Shorter terms must match a whole word: French "or" is not "orchid". */
const MIN_PREFIX_LENGTH = 4;

/** The distinct words of a text with their singular forms. */
function searchableWords(text: string): string[] {
  return [...new Set(normalizeText(text).split(' ').flatMap(wordForms))];
}

/**
 * True when a term is one of the words, singular or plural, or starts one
 * ("gold" / "golden"). Never matches inside a word ("ring" / "earrings").
 */
function matchesTerm(words: readonly string[], term: string): boolean {
  return wordForms(term).some((form) =>
    words.some(
      (word) =>
        word === form ||
        (form.length >= MIN_PREFIX_LENGTH && word.startsWith(form)),
    ),
  );
}

function candidateWords(candidate: ChatCandidate): {
  title: string[];
  attributes: string[];
  description: string[];
} {
  return {
    title: searchableWords(candidate.title),
    attributes: searchableWords(
      [
        candidate.productType,
        candidate.vendor,
        ...candidate.tags,
        ...candidate.options.flatMap((option) => [
          option.name,
          ...option.values,
        ]),
      ].join(' '),
    ),
    description: searchableWords(candidate.description),
  };
}

/**
 * Keeps only products that match at least one significant term, best matches
 * first (title over type/tags/options over description), preserving Shopify's
 * relevance order for ties.
 */
export function rankCandidates(
  question: string,
  candidates: readonly ChatCandidate[],
  limit = MAX_CONTEXT_PRODUCTS,
): ChatCandidate[] {
  const terms = extractSearchTerms(question);
  if (!terms.length) return [];

  return candidates
    .map((candidate, index) => {
      const fields = candidateWords(candidate);
      let score = 0;
      for (const term of terms) {
        if (matchesTerm(fields.title, term)) score += 3;
        else if (matchesTerm(fields.attributes, term)) score += 2;
        else if (matchesTerm(fields.description, term)) score += 1;
      }
      return {candidate, score, index};
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.candidate);
}

/**
 * Parses the model's JSON text. Returns null for anything that does not match
 * the requested shape, so callers can fall back safely.
 */
export function parseLlmAnswer(raw: string): LlmAnswer | null {
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '');
  }

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const record = value as Record<string, unknown>;
  if (typeof record.answer !== 'string') return null;
  if (!Array.isArray(record.productHandles)) return null;
  if (!record.productHandles.every((handle) => typeof handle === 'string')) {
    return null;
  }
  if (typeof record.insufficient !== 'boolean') return null;

  const answer = record.answer.trim();
  if (answer.length > MAX_ANSWER_LENGTH) return null;

  return {
    answer,
    productHandles: record.productHandles.slice(0, 20),
    insufficient: record.insufficient,
  };
}

/**
 * Turns a validated model answer into a reply, keeping only handles that were
 * actually supplied as context. Unknown products, empty answers and
 * "insufficient" answers become the unknown reply (never invented facts).
 */
export function resolveLlmAnswer(
  parsed: LlmAnswer,
  candidates: readonly ChatCandidate[],
): ChatReply {
  const answer = parsed.answer.trim();
  if (parsed.insufficient || !answer) return {kind: 'unknown'};

  const byHandle = new Map(
    candidates.map((candidate) => [candidate.handle, candidate]),
  );
  const seen = new Set<string>();
  const products: ChatProduct[] = [];
  for (const handle of parsed.productHandles) {
    const candidate = byHandle.get(handle);
    if (!candidate || seen.has(handle)) continue;
    seen.add(handle);
    products.push(toChatProduct(candidate));
    if (products.length === MAX_RESULT_PRODUCTS) break;
  }

  if (!products.length) return {kind: 'unknown'};
  return {kind: 'answer', text: answer, products};
}

/** Answer used when no model is configured or the model request fails. */
export function buildFallbackReply(
  candidates: readonly ChatCandidate[],
): ChatReply {
  if (!candidates.length) return {kind: 'unknown'};
  return {
    kind: 'answer',
    text: null,
    products: candidates
      .slice(0, MAX_RESULT_PRODUCTS)
      .map(toChatProduct),
  };
}
