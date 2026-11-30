import {describe, expect, it} from 'vitest';
import {
  engravingTextLayout,
  parseEngravingArea,
  toPreviewImage,
} from '~/lib/customization-preview';

describe('parseEngravingArea', () => {
  it('reads the plate centre, size and rotation', () => {
    expect(
      parseEngravingArea(
        '{"x":0.61,"y":0.65,"width":0.36,"height":0.08,"rotate":-8}',
      ),
    ).toEqual({x: 0.61, y: 0.65, width: 0.36, height: 0.08, rotate: -8});
  });

  it('defaults the rotation to zero', () => {
    expect(
      parseEngravingArea('{"x":0.5,"y":0.5,"width":0.3,"height":0.1}'),
    ).toEqual({x: 0.5, y: 0.5, width: 0.3, height: 0.1, rotate: 0});
  });

  it.each([
    ['empty', ''],
    ['not JSON', 'plate'],
    ['an array', '[0.5,0.5,0.3,0.1]'],
    ['a missing field', '{"x":0.5,"y":0.5,"width":0.3}'],
    ['a value above 1', '{"x":1.2,"y":0.5,"width":0.3,"height":0.1}'],
    ['a negative value', '{"x":-0.1,"y":0.5,"width":0.3,"height":0.1}'],
    ['a zero size', '{"x":0.5,"y":0.5,"width":0,"height":0.1}'],
    ['a text number', '{"x":"0.5","y":0.5,"width":0.3,"height":0.1}'],
    ['a rotation above 90', '{"x":0.5,"y":0.5,"width":0.3,"height":0.1,"rotate":120}'],
  ])('returns null for %s', (_label, value) => {
    expect(parseEngravingArea(value)).toBeNull();
  });

  it('returns null without a value', () => {
    expect(parseEngravingArea(null)).toBeNull();
    expect(parseEngravingArea(undefined)).toBeNull();
  });
});

describe('engravingTextLayout', () => {
  const area = {x: 0.6, y: 0.65, width: 0.4, height: 0.1, rotate: -8};
  const image = {width: 1000, height: 800};

  it('centres the text on the plate in image pixels', () => {
    const layout = engravingTextLayout(area, image, 'Ana');

    expect(layout).toMatchObject({x: 600, y: 520, rotate: -8});
  });

  it('limits short text by the plate height', () => {
    // Plate is 80px tall, so letters use at most 70% of it.
    expect(engravingTextLayout(area, image, 'A')?.fontSize).toBeCloseTo(56);
  });

  it('shrinks long text to fit the plate width', () => {
    const long = engravingTextLayout(area, image, 'Ana Maria Silva 2024');
    const short = engravingTextLayout(area, image, 'Ana');

    // 400px plate / (20 characters × 0.6)
    expect(long?.fontSize).toBeCloseTo(400 / 12);
    expect(long?.fontSize ?? Infinity).toBeLessThan(short?.fontSize ?? 0);
  });

  it('counts accented characters once', () => {
    // 19 code points; 'ã' and 'é' are one character each, not two.
    expect(
      engravingTextLayout(area, image, 'Joãozinho é o maior')?.fontSize,
    ).toBeCloseTo(400 / (19 * 0.6));
  });

  it('returns null without text or image size', () => {
    expect(engravingTextLayout(area, image, '')).toBeNull();
    expect(engravingTextLayout(area, {width: null, height: 800}, 'Ana')).toBeNull();
    expect(engravingTextLayout(area, {}, 'Ana')).toBeNull();
  });
});

describe('toPreviewImage', () => {
  it('keeps the URL, alt text and size', () => {
    expect(
      toPreviewImage({url: 'https://cdn/x.jpg', altText: 'Ruby', width: 10, height: 20}),
    ).toEqual({url: 'https://cdn/x.jpg', altText: 'Ruby', width: 10, height: 20});
  });

  it('fills missing fields with null', () => {
    expect(toPreviewImage({url: 'https://cdn/x.jpg'})).toEqual({
      url: 'https://cdn/x.jpg',
      altText: null,
      width: null,
      height: null,
    });
  });

  it('returns null without a URL', () => {
    expect(toPreviewImage(null)).toBeNull();
    expect(toPreviewImage({altText: 'Ruby'})).toBeNull();
  });
});
