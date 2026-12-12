import {afterEach, describe, expect, it, vi} from 'vitest';
import {mediaMatches} from '../../app/lib/media-query';

describe('mediaMatches', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is false without a window', () => {
    expect(mediaMatches('(min-width: 1px)')).toBe(false);
  });

  it('is false where matchMedia is unavailable', () => {
    vi.stubGlobal('window', {});
    expect(mediaMatches('(min-width: 1px)')).toBe(false);
  });

  it('reports the query result', () => {
    vi.stubGlobal('window', {
      matchMedia: (query: string) => ({matches: query === '(hover: hover)'}),
    });
    expect(mediaMatches('(hover: hover)')).toBe(true);
    expect(mediaMatches('(min-width: 1px)')).toBe(false);
  });
});
