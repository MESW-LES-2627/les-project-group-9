import {fireEvent, render, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {ProductStory} from '~/components/product/ProductStory';
import {createTranslator} from '~/lib/i18n';
import type {StorySection} from '~/lib/product-story/story';

const t = createTranslator('en');

function section(overrides: Partial<StorySection> = {}): StorySection {
  return {
    id: 'gid://shopify/Metaobject/1',
    layout: 'image_text',
    heading: 'Shaped by hand',
    paragraphs: ['First paragraph.', 'Second paragraph.'],
    image: {url: 'https://cdn.shopify.com/s/files/one.jpg', width: 1200, height: 1500, altText: 'Two hoops on a stone tile'},
    caption: 'Close up',
    variantIds: [],
    ...overrides,
  };
}

function renderStory(sections: StorySection[], showFinishNote = false) {
  return render(<ProductStory sections={sections} showFinishNote={showFinishNote} />);
}

describe('ProductStory', () => {
  it('renders nothing without sections', () => {
    const {container} = renderStory([]);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders a labelled region with headings, plain-text paragraphs, alt text and captions in order', () => {
    renderStory([
      section({id: 'a', layout: 'text', image: null, caption: null, heading: 'Introduction'}),
      section({id: 'b', layout: 'wide_image', heading: null, paragraphs: [], caption: 'Still life'}),
      section({id: 'c'}),
    ]);

    const region = screen.getByRole('region', {name: t('product.story.label')});
    expect(within(region).getAllByRole('heading', {level: 2}).map((h) => h.textContent)).toEqual([
      'Introduction',
      'Shaped by hand',
    ]);
    const images = within(region).getAllByRole('img');
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAttribute('alt', 'Two hoops on a stone tile');
    expect(images[0]).toHaveAttribute('loading', 'lazy');
    expect(within(region).getByText('Still life').tagName).toBe('FIGCAPTION');
    expect(within(region).getAllByText('Second paragraph.')).toHaveLength(2);
  });

  it('contains no focusable controls, so keyboard order is unchanged', () => {
    const {container} = renderStory([section(), section({id: 'b', layout: 'text', image: null})]);
    expect(container.querySelectorAll('a, button, input, select, textarea, [tabindex]')).toHaveLength(0);
  });

  it('shows the finish note only under generic images of multi-finish products', () => {
    renderStory(
      [
        section({id: 'generic'}),
        section({id: 'variant', variantIds: ['gid://shopify/ProductVariant/1'], heading: 'Variant section'}),
        section({id: 'text', layout: 'text', image: null, heading: 'Text only'}),
      ],
      true,
    );
    expect(screen.getAllByText(t('product.story.finishNote'))).toHaveLength(1);
    const variantSection = screen.getByRole('heading', {name: 'Variant section'}).closest('[data-story-section]');
    expect(variantSection).not.toHaveTextContent(t('product.story.finishNote'));
  });

  it('never shows the finish note when the product has a single finish', () => {
    renderStory([section()], false);
    expect(screen.queryByText(t('product.story.finishNote'))).not.toBeInTheDocument();
  });

  it('removes a failed image and its caption but keeps the section text', () => {
    renderStory([section()]);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText('Close up')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', {name: 'Shaped by hand'})).toBeInTheDocument();
  });

  it('removes a section whose only content was the failed image', () => {
    renderStory([
      section({id: 'image-only', layout: 'wide_image', heading: null, paragraphs: []}),
      section({id: 'text', layout: 'text', image: null, heading: 'Still here'}),
    ]);
    fireEvent.error(screen.getByRole('img'));
    expect(document.querySelector('[data-story-section="wide_image"]')).toBeNull();
    expect(screen.getByRole('heading', {name: 'Still here'})).toBeInTheDocument();
  });

  it('detects an image that failed before hydration', () => {
    const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete');
    const naturalWidth = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'naturalWidth');
    Object.defineProperty(HTMLImageElement.prototype, 'complete', {configurable: true, get: () => true});
    Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', {configurable: true, get: () => 0});
    try {
      renderStory([section()]);
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', {name: 'Shaped by hand'})).toBeInTheDocument();
    } finally {
      if (complete) Object.defineProperty(HTMLImageElement.prototype, 'complete', complete);
      if (naturalWidth) Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', naturalWidth);
    }
  });

  it('marks images for the CSS-only fade (no inline animation styles)', () => {
    renderStory([section()]);
    const image = screen.getByRole('img');
    expect(image).toHaveClass('story-reveal');
    expect(image.getAttribute('style') ?? '').not.toMatch(/animation|transform/);
  });
});
