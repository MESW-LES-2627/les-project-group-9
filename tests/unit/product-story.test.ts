import {describe, expect, it} from 'vitest';
import {
  parseProductStory,
  parseStorySection,
  storyNeedsFinishNote,
  truncateText,
  visibleStorySections,
  type StorySectionNode,
} from '~/lib/product-story/story';
import {STORY_LIMITS, STORY_SECTION_TYPE} from '~/lib/product-story/model';

const IMAGE = {reference: {image: {url: 'https://cdn.shopify.com/s/files/story.jpg', width: 1600, height: 900}}};

function node(overrides: Partial<StorySectionNode> = {}): StorySectionNode {
  return {
    id: 'gid://shopify/Metaobject/1',
    type: STORY_SECTION_TYPE,
    layout: {value: 'image_text'},
    heading: {value: 'Shaped by hand'},
    body: {value: 'First paragraph.\n\nSecond paragraph.'},
    image: IMAGE,
    imageAlt: {value: 'Two hoops on a stone tile'},
    caption: {value: 'The pair, close up'},
    variants: null,
    ...overrides,
  };
}

const variants = (...ids: string[]) => ({references: {nodes: ids.map((id) => ({id}))}});

describe('parseStorySection', () => {
  it('reads an image and text section as plain text, with alt text and caption', () => {
    expect(parseStorySection(node())).toEqual({
      id: 'gid://shopify/Metaobject/1',
      layout: 'image_text',
      heading: 'Shaped by hand',
      paragraphs: ['First paragraph.', 'Second paragraph.'],
      image: {
        url: 'https://cdn.shopify.com/s/files/story.jpg',
        width: 1600,
        height: 900,
        altText: 'Two hoops on a stone tile',
      },
      caption: 'The pair, close up',
      variantIds: [],
    });
  });

  it('reads a text section without image and a wide image without text', () => {
    const text = parseStorySection(node({layout: {value: 'text'}, image: IMAGE}));
    expect(text).toMatchObject({layout: 'text', image: null, caption: null});

    const wide = parseStorySection(node({layout: {value: 'wide_image'}, heading: null, body: null}));
    expect(wide).toMatchObject({layout: 'wide_image', heading: null, paragraphs: []});
    expect(wide?.image?.altText).toBe('Two hoops on a stone tile');
  });

  it('drops sections that are not story sections or have an unknown layout', () => {
    expect(parseStorySection(null)).toBeNull();
    expect(parseStorySection(node({type: 'jeweliette_care_profile'}))).toBeNull();
    expect(parseStorySection(node({id: null}))).toBeNull();
    expect(parseStorySection(node({layout: {value: 'carousel'}}))).toBeNull();
    expect(parseStorySection(node({layout: null}))).toBeNull();
  });

  it('drops image layouts without an image or without alt text, never leaving an empty frame', () => {
    expect(parseStorySection(node({image: null}))).toBeNull();
    expect(parseStorySection(node({image: {reference: null}}))).toBeNull();
    expect(parseStorySection(node({image: {reference: {image: {url: ''}}}}))).toBeNull();
    expect(parseStorySection(node({imageAlt: {value: '   '}}))).toBeNull();
    expect(parseStorySection(node({layout: {value: 'wide_image'}, imageAlt: null}))).toBeNull();
  });

  it('drops a text section with neither heading nor body', () => {
    expect(parseStorySection(node({layout: {value: 'text'}, heading: {value: ' '}, body: {value: '\n'}}))).toBeNull();
  });

  it('cuts text to the approved limits and collapses whitespace in single lines', () => {
    const long = 'word '.repeat(300);
    const section = parseStorySection(
      node({heading: {value: `  A   ${long}`}, body: {value: long}, caption: {value: long}, imageAlt: {value: long}}),
    );
    expect(section?.heading?.length).toBeLessThanOrEqual(STORY_LIMITS.heading);
    expect(section?.heading?.startsWith('A word')).toBe(true);
    expect(section?.paragraphs.join('').length).toBeLessThanOrEqual(STORY_LIMITS.body);
    expect(section?.caption?.length).toBeLessThanOrEqual(STORY_LIMITS.caption);
    expect(section?.image?.altText.length).toBeLessThanOrEqual(STORY_LIMITS.imageAlt);
  });

  it('keeps the explicit variant ids, without duplicates or empty references', () => {
    const section = parseStorySection(
      node({variants: {references: {nodes: [{id: 'v1'}, {id: 'v1'}, null, {id: null}, {id: 'v2'}]}}}),
    );
    expect(section?.variantIds).toEqual(['v1', 'v2']);
  });

  it('keeps HTML-like text as text (it is never parsed)', () => {
    const section = parseStorySection(node({body: {value: '<script>alert(1)</script>'}}));
    expect(section?.paragraphs).toEqual(['<script>alert(1)</script>']);
  });
});

describe('truncateText', () => {
  it('cuts at a word boundary when one is close, otherwise at the limit', () => {
    expect(truncateText('short', 10)).toBe('short');
    // The nearest space is too far back (before 60% of the limit): cut at the limit.
    expect(truncateText('hello wonderful world', 13)).toBe('hello wonderf');
    expect(truncateText('hello wonderful world', 18)).toBe('hello wonderful');
    expect(truncateText('abcdefghijklmnop', 5)).toBe('abcde');
  });
});

describe('parseProductStory', () => {
  it('keeps the merchant order and skips invalid or repeated entries', () => {
    const story = parseProductStory({
      references: {
        nodes: [
          node({id: 'a'}),
          node({id: 'bad', layout: {value: 'x'}}),
          null,
          node({id: 'b', layout: {value: 'text'}}),
          node({id: 'a'}),
        ],
      },
    });
    expect(story.map((section) => section.id)).toEqual(['a', 'b']);
  });

  it('returns no sections without the metafield, so the standard page is used', () => {
    expect(parseProductStory(null)).toEqual([]);
    expect(parseProductStory(undefined)).toEqual([]);
    expect(parseProductStory({references: null})).toEqual([]);
    expect(parseProductStory({references: {nodes: []}})).toEqual([]);
  });

  it('shows at most eight sections', () => {
    const nodes = Array.from({length: 10}, (_, index) => node({id: `s${index}`}));
    expect(parseProductStory({references: {nodes}})).toHaveLength(8);
  });
});

describe('visibleStorySections', () => {
  const story = parseProductStory({
    references: {
      nodes: [
        node({id: 'generic'}),
        node({id: 'gold-only', variants: variants('gold')}),
        node({id: 'gold-or-rose', variants: variants('gold', 'rose')}),
      ],
    },
  });

  it('shows generic sections plus those assigned to the selected variant', () => {
    expect(visibleStorySections(story, 'gold').map((s) => s.id)).toEqual(['generic', 'gold-only', 'gold-or-rose']);
    expect(visibleStorySections(story, 'rose').map((s) => s.id)).toEqual(['generic', 'gold-or-rose']);
  });

  it('substitutes nothing for a variant without its own sections', () => {
    expect(visibleStorySections(story, 'silver').map((s) => s.id)).toEqual(['generic']);
    expect(visibleStorySections(story, null).map((s) => s.id)).toEqual(['generic']);
  });
});

describe('storyNeedsFinishNote', () => {
  it('is true only when a colour or finish option has more than one value', () => {
    expect(storyNeedsFinishNote([{name: 'Color', optionValues: [{}, {}]}])).toBe(true);
    expect(storyNeedsFinishNote([{name: 'Color', optionValues: [{}]}])).toBe(false);
    expect(storyNeedsFinishNote([{name: 'Size', optionValues: [{}, {}, {}]}])).toBe(false);
    expect(storyNeedsFinishNote([])).toBe(false);
    expect(storyNeedsFinishNote(null)).toBe(false);
  });
});
