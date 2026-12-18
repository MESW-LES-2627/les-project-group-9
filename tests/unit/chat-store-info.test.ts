import {describe, expect, it} from 'vitest';
import {
  excerpt,
  MAX_EXCERPT_LENGTH,
  pickSection,
  toSections,
} from '../../app/lib/chat/store-info';

const POLICY = `
  <div>
    <p>Last updated: November 3, 2026</p>
    <h2>Returns</h2>
    <p>You may return an item within <strong>14 days</strong>.</p>
    <ul><li>Unworn</li><li>In its box &amp; with tags</li></ul>
    <h2>Refunds</h2>
    <p>We pay you back<br>to the same card.</p>
    <h2>Empty</h2><p>&nbsp;</p>
    <script>alert('x')</script>
  </div>`;

describe('toSections', () => {
  it('splits HTML into headings with plain-text paragraphs', () => {
    expect(toSections(POLICY)).toEqual([
      {heading: null, paragraphs: ['Last updated: November 3, 2026']},
      {
        heading: 'Returns',
        paragraphs: [
          'You may return an item within 14 days.',
          'Unworn',
          'In its box & with tags',
        ],
      },
      {heading: 'Refunds', paragraphs: ['We pay you back to the same card.']},
    ]);
  });

  it('reads a size table row by row', () => {
    const html =
      '<h2>Ring sizes</h2><table><thead><tr><th>US</th><th>Diameter</th></tr></thead><tbody><tr><td>7</td><td>17.3 mm</td></tr></tbody></table>';
    expect(toSections(html)).toEqual([
      {heading: 'Ring sizes', paragraphs: ['US · Diameter', '7 · 17.3 mm']},
    ]);
  });

  it('returns nothing for empty content', () => {
    expect(toSections(null)).toEqual([]);
    expect(toSections('')).toEqual([]);
    expect(toSections('<h2>Title only</h2>')).toEqual([]);
  });
});

describe('pickSection', () => {
  const sections = toSections(POLICY);

  it('prefers the section whose heading matches the question', () => {
    expect(pickSection('Can I return a ring?', sections)?.heading).toBe('Returns');
    expect(pickSection('When do I get my refund?', sections)?.heading).toBe(
      'Refunds',
    );
  });

  it('matches the text when no heading does', () => {
    expect(pickSection('Is the money sent to my card?', sections)?.heading).toBe(
      'Refunds',
    );
  });

  it('falls back to the first titled section, then to the only one', () => {
    expect(pickSection('devolver', sections)?.heading).toBe('Returns');
    const untitled = [{heading: null, paragraphs: ['Free shipping.']}];
    expect(pickSection('envio', untitled)).toBe(untitled[0]);
    expect(pickSection('envio', [])).toBeNull();
  });
});

describe('excerpt', () => {
  it('keeps whole paragraphs up to the limit', () => {
    expect(excerpt(['aaaa', 'bbbb', 'cc'], 8)).toEqual(['aaaa', 'bbbb']);
  });

  it('cuts a first paragraph that is too long', () => {
    const [text] = excerpt(['x'.repeat(MAX_EXCERPT_LENGTH + 1)]);
    expect(text).toHaveLength(MAX_EXCERPT_LENGTH);
    expect(text).toMatch(/x…$/);
  });

  it('accepts no paragraphs', () => {
    expect(excerpt([])).toEqual([]);
  });
});
