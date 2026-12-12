import {describe, expect, it} from 'vitest';
import {
  cdnImageUrl,
  galleryCells,
  imageKey,
  mediaSequence,
  orderImages,
  railProgress,
  type MediaItem,
} from '../../app/lib/product-page/media';

const image = (id: string, width = 1000, height = 1000) => ({
  id,
  url: `https://cdn.shopify.com/s/files/${id}.jpg?v=1`,
  altText: null,
  width,
  height,
});

const ids = (items: MediaItem[]) => items.map((item) => item.key);

describe('orderImages', () => {
  it('puts the selected variant image first and keeps the Shopify order after it', () => {
    const images = [image('a'), image('b'), image('c')];
    expect(orderImages(images, image('c')).map((i) => i.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('never repeats an image', () => {
    const images = [image('a'), image('b'), image('a')];
    expect(orderImages(images, image('b')).map((i) => i.id)).toEqual([
      'b',
      'a',
    ]);
  });

  it('keeps the order without a variant image', () => {
    expect(
      orderImages([image('a'), image('b')], null).map((i) => i.id),
    ).toEqual(['a', 'b']);
  });

  it('leads with a variant image that is not among the product images', () => {
    expect(orderImages([image('a')], image('v')).map((i) => i.id)).toEqual([
      'v',
      'a',
    ]);
  });

  it('identifies an image without an id by its URL without the query string', () => {
    expect(imageKey({id: null, url: 'https://cdn/x.jpg?v=2'})).toBe(
      'https://cdn/x.jpg',
    );
  });
});

describe('mediaSequence', () => {
  it('places the 3D model second, after the lead image', () => {
    expect(ids(mediaSequence([image('a'), image('b')], true))).toEqual([
      'a',
      'model',
      'b',
    ]);
  });

  it('shows the model alone when there are no images', () => {
    expect(ids(mediaSequence([], true))).toEqual(['model']);
  });

  it('has no model entry without a model', () => {
    expect(ids(mediaSequence([image('a')], false))).toEqual(['a']);
  });
});

describe('galleryCells', () => {
  const spans = (count: number, withModel = false) =>
    galleryCells(
      mediaSequence(
        Array.from({length: count}, (_, i) => image(`i${i}`)),
        withModel,
      ),
    ).map((cell) => cell.span);

  it.each([
    [1, [2]],
    [2, [2, 2]],
    [3, [2, 1, 1]],
    [4, [2, 1, 1, 2]],
    [5, [2, 1, 1, 1, 1]],
    [6, [2, 1, 1, 1, 1, 2]],
  ])(
    'lays out %i images with the first full width and no empty cell',
    (count, expected) => {
      expect(spans(count)).toEqual(expected);
      const half = expected.filter((span) => span === 1).length;
      expect(half % 2).toBe(0);
    },
  );

  it('treats the 3D model as one more item', () => {
    expect(spans(2, true)).toEqual([2, 1, 1]);
  });

  it('is empty without media', () => {
    expect(galleryCells([])).toEqual([]);
  });

  it('keeps a full row close to the image proportions, within limits', () => {
    const [portrait] = galleryCells(
      mediaSequence([image('p', 770, 1000)], false),
    );
    expect(portrait.ratio).toBeCloseTo(0.85);
    const [landscape] = galleryCells(
      mediaSequence([image('l', 2000, 1000)], false),
    );
    expect(landscape.ratio).toBeCloseTo(1.25);
    const [square] = galleryCells(mediaSequence([image('s')], false));
    expect(square.ratio).toBe(1);
  });

  it('gives both cells of a pair the same ratio, the mean of the two images', () => {
    const cells = galleryCells(
      mediaSequence(
        [image('a'), image('b', 800, 1000), image('c', 1000, 1000)],
        false,
      ),
    );
    expect(cells[1].ratio).toBeCloseTo(0.9);
    expect(cells[2].ratio).toBe(cells[1].ratio);
  });

  it('treats the model and images without dimensions as square', () => {
    const cells = galleryCells([{kind: 'model', key: 'model'}]);
    expect(cells[0].ratio).toBe(1);
  });
});

describe('railProgress', () => {
  it('fills as the shopper moves through the images', () => {
    expect(railProgress(0, 4)).toBe(0.25);
    expect(railProgress(3, 4)).toBe(1);
  });

  it('is full for a single item', () => {
    expect(railProgress(0, 1)).toBe(1);
  });
});

describe('cdnImageUrl', () => {
  it('asks the CDN for a width and keeps the existing parameters', () => {
    expect(cdnImageUrl('https://cdn.shopify.com/a.jpg?v=1', 2000)).toBe(
      'https://cdn.shopify.com/a.jpg?v=1&width=2000',
    );
  });

  it('asks for a centred square crop for thumbnails', () => {
    const url = new URL(
      cdnImageUrl('https://cdn.shopify.com/a.jpg', 112, true),
    );
    expect(url.searchParams.get('width')).toBe('112');
    expect(url.searchParams.get('height')).toBe('112');
    expect(url.searchParams.get('crop')).toBe('center');
  });

  it('returns a URL it cannot parse unchanged', () => {
    expect(cdnImageUrl('not a url', 100)).toBe('not a url');
  });
});
