import {parseSafeHtml, type SafeNode} from '~/lib/safe-html';
import {matchesTerm, searchableWords} from './matching';
import {extractSearchTerms} from './question';

/** Longest excerpt of a policy shown in the chat, in characters. */
export const MAX_EXCERPT_LENGTH = 700;

/** A heading of a policy or size guide with the text under it. */
export type StoreInfoSection = {heading: string | null; paragraphs: string[]};

const HEADINGS = new Set(['h2', 'h3', 'h4', 'h5', 'h6']);
/** Elements that each become one paragraph; a table row joins its cells. */
const PARAGRAPHS = new Set(['p', 'li', 'tr', 'blockquote', 'pre']);

function plainText(node: SafeNode): string {
  if (node.type === 'text') return node.text;
  if (node.tag === 'br') return ' ';
  const separator = node.tag === 'tr' ? ' · ' : '';
  return node.children.map(plainText).join(separator);
}

function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Splits policy or page HTML into plain-text sections, in reading order. */
export function toSections(html: string | null | undefined): StoreInfoSection[] {
  const sections: StoreInfoSection[] = [{heading: null, paragraphs: []}];
  const addParagraph = (text: string) => {
    const paragraph = tidy(text);
    if (paragraph) sections[sections.length - 1]!.paragraphs.push(paragraph);
  };

  const visit = (nodes: readonly SafeNode[]) => {
    for (const node of nodes) {
      if (node.type === 'text') addParagraph(node.text);
      else if (HEADINGS.has(node.tag)) {
        const heading = tidy(plainText(node));
        if (heading) sections.push({heading, paragraphs: []});
      } else if (PARAGRAPHS.has(node.tag)) addParagraph(plainText(node));
      else visit(node.children);
    }
  };
  visit(parseSafeHtml(html));

  return sections.filter((section) => section.paragraphs.length > 0);
}

/**
 * The section that best matches the question (heading over text, first one on
 * ties). Without a match it is the first titled section, because text above
 * the first heading is often only a "last updated" line.
 */
export function pickSection(
  question: string,
  sections: readonly StoreInfoSection[],
): StoreInfoSection | null {
  const terms = extractSearchTerms(question);
  let best = sections.find((section) => section.heading) ?? sections[0] ?? null;
  let bestScore = 0;
  for (const section of sections) {
    const heading = searchableWords(section.heading ?? '');
    const text = searchableWords(section.paragraphs.join(' '));
    const score = terms.reduce(
      (total, term) =>
        total +
        (matchesTerm(heading, term) ? 3 : 0) +
        (matchesTerm(text, term) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      best = section;
      bestScore = score;
    }
  }
  return best;
}

/** Whole paragraphs up to `limit`; a longer first one is cut with "…". */
export function excerpt(
  paragraphs: readonly string[],
  limit = MAX_EXCERPT_LENGTH,
): string[] {
  const kept: string[] = [];
  let length = 0;
  for (const paragraph of paragraphs) {
    if (length + paragraph.length > limit) break;
    kept.push(paragraph);
    length += paragraph.length;
  }
  if (kept.length || !paragraphs[0]) return kept;
  return [`${paragraphs[0].slice(0, limit - 1).trimEnd()}…`];
}
