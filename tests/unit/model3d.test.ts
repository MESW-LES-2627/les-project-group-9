import {describe, expect, it} from 'vitest';
import {has3dModel, pick3dModel, type Model3dMediaNode} from '~/lib/model3d';

const image = (id: string): Model3dMediaNode => ({__typename: 'MediaImage', id});

const baseModel: Model3dMediaNode = {
  __typename: 'Model3d',
  id: 'model-1',
  alt: 'Round Signet Ring 3D model',
  sources: [
    {
      url: 'https://cdn.example/signet-ring.glb',
      mimeType: 'model/gltf-binary',
      format: 'glb',
    },
  ],
  previewImage: {url: 'https://cdn.example/poster.jpg', altText: 'Signet ring'},
};

const model = (overrides: Partial<Model3dMediaNode> = {}): Model3dMediaNode => ({
  ...baseModel,
  ...overrides,
});

describe('has3dModel', () => {
  it('is true when the media contains a 3D model', () => {
    expect(has3dModel([image('a'), model(), image('b')])).toBe(true);
  });

  it('is false when the product only has images', () => {
    expect(has3dModel([image('a'), image('b')])).toBe(false);
  });

  it('is false when media is empty or missing', () => {
    expect(has3dModel([])).toBe(false);
    expect(has3dModel(null)).toBe(false);
    expect(has3dModel(undefined)).toBe(false);
  });
});

describe('pick3dModel', () => {
  it('returns null for an empty media list', () => {
    expect(pick3dModel([])).toBeNull();
  });

  it('returns null when the product only has images', () => {
    expect(pick3dModel([image('a'), image('b')])).toBeNull();
  });

  it('picks the model out of mixed media', () => {
    expect(pick3dModel([image('a'), model(), image('b')])).toEqual({
      url: 'https://cdn.example/signet-ring.glb',
      altText: 'Round Signet Ring 3D model',
      previewImageUrl: 'https://cdn.example/poster.jpg',
    });
  });

  it('prefers the GLB source over the USDZ source regardless of order', () => {
    const picked = pick3dModel([
      model({
        sources: [
          {
            url: 'https://cdn.example/signet-ring.usdz',
            mimeType: 'model/vnd.usdz+zip',
            format: 'usdz',
          },
          {
            url: 'https://cdn.example/signet-ring.glb',
            mimeType: 'model/gltf-binary',
            format: 'glb',
          },
        ],
      }),
    ]);

    expect(picked?.url).toBe('https://cdn.example/signet-ring.glb');
  });

  it('recognises a GLB source by its format when the MIME type is missing', () => {
    const picked = pick3dModel([
      model({
        sources: [
          {url: 'https://cdn.example/signet-ring.usdz', format: 'usdz'},
          {url: 'https://cdn.example/signet-ring.glb', format: 'glb'},
        ],
      }),
    ]);

    expect(picked?.url).toBe('https://cdn.example/signet-ring.glb');
  });

  it('prefers GLB over glTF', () => {
    const picked = pick3dModel([
      model({
        sources: [
          {url: 'https://cdn.example/a.gltf', format: 'gltf'},
          {url: 'https://cdn.example/a.glb', format: 'glb'},
        ],
      }),
    ]);

    expect(picked?.url).toBe('https://cdn.example/a.glb');
  });

  it('falls back to any source when the MIME types are unknown', () => {
    const picked = pick3dModel([
      model({sources: [{url: 'https://cdn.example/model.bin'}]}),
    ]);

    expect(picked?.url).toBe('https://cdn.example/model.bin');
  });

  it('skips a GLB source without a url', () => {
    expect(pick3dModel([model({sources: [{url: '', format: 'glb'}]})])).toBeNull();
  });

  it('skips a model without sources and picks the next one', () => {
    const picked = pick3dModel([
      model({id: 'no-sources', sources: []}),
      model({id: 'second', alt: 'Second model'}),
    ]);

    expect(picked).toMatchObject({
      url: 'https://cdn.example/signet-ring.glb',
      altText: 'Second model',
    });
  });

  it('returns the first usable model when there are several', () => {
    const picked = pick3dModel([
      model({alt: 'First'}),
      model({alt: 'Second'}),
    ]);

    expect(picked?.altText).toBe('First');
  });

  it('falls back to an empty alt text when model and preview have none', () => {
    const picked = pick3dModel([
      model({alt: null, previewImage: {url: 'https://cdn.example/p.jpg'}}),
    ]);

    expect(picked?.altText).toBe('');
  });

  it('uses the preview image alt text when the model has none', () => {
    const picked = pick3dModel([model({alt: null})]);

    expect(picked?.altText).toBe('Signet ring');
  });

  it('keeps a model without a preview image', () => {
    expect(pick3dModel([model({previewImage: null})])).toEqual({
      url: 'https://cdn.example/signet-ring.glb',
      altText: 'Round Signet Ring 3D model',
      previewImageUrl: null,
    });
  });

  it('skips a model whose sources have no usable url', () => {
    expect(pick3dModel([model({sources: []})])).toBeNull();
    expect(pick3dModel([model({sources: null})])).toBeNull();
  });
});
