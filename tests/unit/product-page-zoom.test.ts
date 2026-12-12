import {describe, expect, it} from 'vitest';
import {
  clampZoom,
  stepImage,
  zoomKeyAction,
  ZOOM_MAX,
  ZOOM_MIN,
} from '../../app/lib/product-page/zoom';

describe('clampZoom', () => {
  it('keeps the zoom between fit and the maximum, on quarter steps', () => {
    expect(clampZoom(0.4)).toBe(ZOOM_MIN);
    expect(clampZoom(9)).toBe(ZOOM_MAX);
    expect(clampZoom(1.62)).toBe(1.5);
    expect(clampZoom(1.7)).toBe(1.75);
  });
});

describe('stepImage', () => {
  it('wraps around at both ends', () => {
    expect(stepImage(2, 1, 3)).toBe(0);
    expect(stepImage(0, -1, 3)).toBe(2);
    expect(stepImage(1, 1, 3)).toBe(2);
  });

  it('stays at 0 without images', () => {
    expect(stepImage(0, 1, 0)).toBe(0);
  });
});

describe('zoomKeyAction', () => {
  it('zooms in and out with + / = and -, and resets with 0', () => {
    expect(zoomKeyAction('+', 1)).toEqual({type: 'zoom', scale: 1.5});
    expect(zoomKeyAction('=', 1.5)).toEqual({type: 'zoom', scale: 2});
    expect(zoomKeyAction('-', 1)).toEqual({type: 'zoom', scale: 1});
    expect(zoomKeyAction('0', 3)).toEqual({type: 'zoom', scale: 1});
  });

  it('changes image with the arrows only while the image fits', () => {
    expect(zoomKeyAction('ArrowRight', 1)).toEqual({
      type: 'image',
      direction: 1,
    });
    expect(zoomKeyAction('ArrowLeft', 1)).toEqual({
      type: 'image',
      direction: -1,
    });
    expect(zoomKeyAction('ArrowRight', 2)).toBeNull();
  });

  it('leaves other keys to the browser', () => {
    expect(zoomKeyAction('Tab', 1)).toBeNull();
    expect(zoomKeyAction('ArrowDown', 2)).toBeNull();
  });
});
