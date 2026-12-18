import {normalizeText, wordForms} from './question';

/** Shorter terms must match a whole word: French "or" is not "orchid". */
const MIN_PREFIX_LENGTH = 4;

/** The distinct words of a text with their singular forms. */
export function searchableWords(text: string): string[] {
  return [...new Set(normalizeText(text).split(' ').flatMap(wordForms))];
}

/**
 * True when a term is one of the words, singular or plural, or starts one
 * ("gold" / "golden"). Never matches inside a word ("ring" / "earrings").
 */
export function matchesTerm(words: readonly string[], term: string): boolean {
  return wordForms(term).some((form) =>
    words.some(
      (word) =>
        word === form ||
        (form.length >= MIN_PREFIX_LENGTH && word.startsWith(form)),
    ),
  );
}
