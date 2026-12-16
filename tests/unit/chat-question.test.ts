import {describe, expect, it} from 'vitest';
import {
  extractSearchTerms,
  MAX_QUESTION_LENGTH,
  MAX_SEARCH_TERMS,
  normalizeQuestion,
  normalizeText,
} from '../../app/lib/chat/question';

describe('normalizeQuestion', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeQuestion('  find \n the gold   ring  ')).toBe(
      'find the gold ring',
    );
  });

  it('rejects missing, non-string, empty and over-long values', () => {
    expect(normalizeQuestion(undefined)).toBeNull();
    expect(normalizeQuestion(42)).toBeNull();
    expect(normalizeQuestion('')).toBeNull();
    expect(normalizeQuestion('   ')).toBeNull();
    expect(normalizeQuestion('a'.repeat(MAX_QUESTION_LENGTH))).toHaveLength(
      MAX_QUESTION_LENGTH,
    );
    expect(normalizeQuestion('a'.repeat(MAX_QUESTION_LENGTH + 1))).toBeNull();
  });
});

describe('normalizeText', () => {
  it('lowercases, removes accents and punctuation', () => {
    expect(normalizeText('  Anéis  de OURO! ')).toBe('aneis de ouro');
    expect(normalizeText("Bague en or, s'il vous plaît")).toBe(
      'bague en or s il vous plait',
    );
  });
});

describe('extractSearchTerms', () => {
  it('drops stopwords from English, Portuguese and French questions', () => {
    expect(extractSearchTerms('Where can I find gold hoop earrings?')).toEqual(
      ['gold', 'hoop', 'earrings'],
    );
    expect(extractSearchTerms('Quero ver anéis de ouro')).toEqual([
      'aneis',
      'ouro',
    ]);
    expect(extractSearchTerms('Je cherche une bague en or')).toEqual([
      'bague',
      'or',
    ]);
  });

  it('keeps meaningful short words in other languages and removes duplicates', () => {
    expect(extractSearchTerms('gold gold or')).toEqual(['gold', 'or']);
  });

  it('returns no terms when only stopwords remain', () => {
    expect(extractSearchTerms('what is this please')).toEqual([]);
  });

  it('bounds the number of terms', () => {
    const words = Array.from({length: 30}, (_, index) => `term${index}`);
    expect(extractSearchTerms(words.join(' '))).toHaveLength(MAX_SEARCH_TERMS);
  });
});
