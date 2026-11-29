import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {renderImageChecklist} from '../../app/lib/blog/image-checklist';
import {validateDraft, type ArticleDraft} from '../../app/lib/blog/drafts';
import {
  detectImageType,
  groupUnexpectedFiles,
  IMAGE_SIZE_LIMIT_BYTES,
  mimeTypeOf,
  scanImageFiles,
  shopifyFilename,
} from '../../app/lib/blog/image-files';
import {draft} from './support/blog-fakes';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0))));

describe('detectImageType', () => {
  it('recognises JPEG, PNG and WebP by their first bytes', () => {
    expect(detectImageType(JPEG)).toBe('jpeg');
    expect(detectImageType(PNG)).toBe('png');
    expect(detectImageType(WEBP)).toBe('webp');
    expect(detectImageType(new TextEncoder().encode('<svg onload=1>'))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
});

describe('scanImageFiles', () => {
  const file = (name: string, head = JPEG, size = 1000) => ({name, size, head});

  it('sorts files into valid, missing, invalid and unexpected', () => {
    const scan = scanImageFiles(
      [
        file('sample-article--hero.jpg'),
        file('README.md'),
        file('manifest.json'),
        file('.DS_Store'),
        file('holiday.jpg'),
        file('other-article--01.png', PNG),
        file('other-article--hero.webp', PNG),
        file('other-article--02.jpeg', JPEG, 0),
        file('other-article--03.jpg', JPEG, IMAGE_SIZE_LIMIT_BYTES + 1),
        file('other-article--04.JPG'),
      ],
      [
        draft(),
        draft({
          handle: 'other-article',
          image_slots: ['hero', '01', '02', '03', '04', '05'].map((id) => ({...draft().image_slots[1], id})),
        }),
      ],
    );
    expect(scan.valid.map((image) => [image.name, image.stem, image.extension])).toEqual([
      ['sample-article--hero.jpg', 'sample-article--hero', 'jpg'],
      ['other-article--01.png', 'other-article--01', 'png'],
    ]);
    expect(scan.missing.map((slot) => slot.stem)).toEqual(['sample-article--01', 'other-article--05']);
    expect(scan.unexpected).toEqual(['holiday.jpg']);
    expect(scan.invalid).toEqual([
      {name: 'other-article--hero.webp', reason: 'content does not match the extension'},
      {name: 'other-article--02.jpeg', reason: 'empty file'},
      {name: 'other-article--03.jpg', reason: 'larger than the local limit of 10 MB'},
      {name: 'other-article--04.JPG', reason: expect.stringContaining('lower case')},
    ]);
  });

  it('rejects two files for the same slot', () => {
    const scan = scanImageFiles([file('sample-article--01.jpg'), file('sample-article--01.png', PNG)], [draft()]);
    expect(scan.invalid.map((entry) => entry.reason)).toEqual(['more than one file for this slot', 'more than one file for this slot']);
    expect(scan.valid).toEqual([]);
  });
});

describe('shopifyFilename and mimeTypeOf', () => {
  it('build deterministic names and MIME types', () => {
    expect(shopifyFilename('a--hero', '0123456789abcdef', 'jpeg')).toBe('a--hero-01234567.jpg');
    expect(shopifyFilename('a--01', '0123456789abcdef', 'webp')).toBe('a--01-01234567.webp');
    expect(mimeTypeOf('jpg')).toBe('image/jpeg');
    expect(mimeTypeOf('png')).toBe('image/png');
  });
});

describe('groupUnexpectedFiles', () => {
  it('groups slot-like files of unknown handles apart and keeps the rest as other files', () => {
    const groups = groupUnexpectedFiles(
      ['caring-for-your-jewelry--01.jpg', 'caring-for-your-jewelry--hero.jpg', 'notes.txt', 'old--hero.png', 'sample-article--09.jpg'],
      [draft()],
    );
    expect(groups.unknownHandles).toEqual([
      {handle: 'caring-for-your-jewelry', files: ['caring-for-your-jewelry--01.jpg', 'caring-for-your-jewelry--hero.jpg']},
      {handle: 'old', files: ['old--hero.png']},
    ]);
    expect(groups.other).toEqual(['notes.txt', 'sample-article--09.jpg']);
    expect(groupUnexpectedFiles([], [draft()])).toEqual({unknownHandles: [], other: []});
  });
});

describe('the image checklist', () => {
  it('is up to date with the drafts (run npm run blog:checklist)', () => {
    const dir = join(__dirname, '../../content/blog/journal');
    const drafts = readdirSync(dir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => (validateDraft(JSON.parse(readFileSync(join(dir, name), 'utf8'))) as {draft: ArticleDraft}).draft);
    const committed = readFileSync(join(dir, 'images/README.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(committed).toBe(renderImageChecklist(drafts));
  });

  it('lists every slot with file name, position, ratio, alt text and prompt', () => {
    const text = renderImageChecklist([draft()]);
    expect(text).toContain('### `sample-article--hero.jpg`');
    expect(text).toContain('### `sample-article--01.jpg`');
    expect(text).toContain('- **Position:** Body image 1 of 1, before the first heading');
    expect(text).toContain('- **Layout and ratio:** content (text width), 16:9');
    expect(text).toContain('- **Alt text:** Alt text');
    expect(text).toContain('- **Prompt:** A still life.');
  });
});
