/**
 * Local Journal images (`content/blog/journal/images/`, US-044): which files are
 * expected, which are valid, and the deterministic Shopify file names used by
 * `npm run blog:images`. Pure; the script reads the folder and hashes files.
 */
import {slotStem, type ArticleDraft} from './drafts.ts';

export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export type ImageExtension = (typeof IMAGE_EXTENSIONS)[number];

/**
 * Local limit per image, chosen conservatively by this project to keep uploads
 * and storefront pages light. It is not a Shopify rule.
 */
export const IMAGE_SIZE_LIMIT_BYTES = 10 * 1024 * 1024;

/** Files the folder may hold besides images. */
export const IMAGE_FOLDER_EXTRAS = ['README.md', 'manifest.json'];

type DetectedType = 'jpeg' | 'png' | 'webp';

const MIME_TYPES: Record<DetectedType, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** The real image type from the first bytes of a file (JPEG, PNG or WebP), or null. */
export function detectImageType(head: Uint8Array): DetectedType | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
  if (
    head.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => head[index] === byte)
  ) {
    return 'png';
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  if (head.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  return null;
}

const typeOfExtension = (extension: ImageExtension): DetectedType =>
  extension === 'jpg' || extension === 'jpeg' ? 'jpeg' : extension;

export function mimeTypeOf(extension: ImageExtension): string {
  return MIME_TYPES[typeOfExtension(extension)];
}

export type LocalImageFile = {name: string; size: number; head: Uint8Array};

export type ValidImage = {
  name: string;
  handle: string;
  slotId: string;
  stem: string;
  extension: ImageExtension;
  size: number;
};

export type ImageScan = {
  valid: ValidImage[];
  missing: Array<{handle: string; slotId: string; stem: string}>;
  unexpected: string[];
  invalid: Array<{name: string; reason: string}>;
};

/** Sorts the folder's files into valid, invalid and unexpected, and lists the slots with no file. */
export function scanImageFiles(files: LocalImageFile[], drafts: ArticleDraft[]): ImageScan {
  const slots = new Map<string, {handle: string; slotId: string}>();
  for (const draft of drafts) {
    for (const slot of draft.image_slots) {
      slots.set(slotStem(draft.handle, slot.id), {handle: draft.handle, slotId: slot.id});
    }
  }
  const scan: ImageScan = {valid: [], missing: [], unexpected: [], invalid: []};
  const byStem = new Map<string, LocalImageFile[]>();

  for (const file of files) {
    if (IMAGE_FOLDER_EXTRAS.includes(file.name) || file.name.startsWith('.')) continue;
    const dot = file.name.lastIndexOf('.');
    const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
    if (!slots.has(stem)) {
      scan.unexpected.push(file.name);
      continue;
    }
    byStem.set(stem, [...(byStem.get(stem) ?? []), file]);
  }

  for (const [stem, slot] of slots) {
    const candidates = byStem.get(stem) ?? [];
    if (candidates.length === 0) {
      scan.missing.push({...slot, stem});
      continue;
    }
    if (candidates.length > 1) {
      for (const file of candidates) {
        scan.invalid.push({name: file.name, reason: 'more than one file for this slot'});
      }
      continue;
    }
    const [file] = candidates;
    const extension = file.name.slice(stem.length + 1) as ImageExtension;
    const extensions: readonly string[] = IMAGE_EXTENSIONS;
    if (!extensions.includes(extension)) {
      scan.invalid.push({name: file.name, reason: `extension must be one of ${IMAGE_EXTENSIONS.join(', ')} (lower case)`});
    } else if (file.size === 0) {
      scan.invalid.push({name: file.name, reason: 'empty file'});
    } else if (file.size > IMAGE_SIZE_LIMIT_BYTES) {
      scan.invalid.push({name: file.name, reason: `larger than the local limit of ${IMAGE_SIZE_LIMIT_BYTES / 1024 / 1024} MB`});
    } else if (detectImageType(file.head) !== typeOfExtension(extension)) {
      scan.invalid.push({name: file.name, reason: 'content does not match the extension'});
    } else {
      scan.valid.push({name: file.name, ...slot, stem, extension, size: file.size});
    }
  }
  scan.unexpected.sort();
  return scan;
}

/** Deterministic Shopify file name: `<handle>--<slot>-<first 8 hash characters>.<ext>`. */
export function shopifyFilename(stem: string, sha256: string, extension: ImageExtension): string {
  return `${stem}-${sha256.slice(0, 8)}.${extension === 'jpeg' ? 'jpg' : extension}`;
}

export type UnexpectedGroups = {
  /** Slot-like file names (`<handle>--<slot>.<ext>`) whose handle matches no current article, by handle. */
  unknownHandles: Array<{handle: string; files: string[]}>;
  /** Every other unexpected file (unknown slot of a current article, or not a slot name at all). */
  other: string[];
};

/** Groups unexpected files so that leftovers of renamed or removed articles stand out. */
export function groupUnexpectedFiles(unexpected: string[], drafts: ArticleDraft[]): UnexpectedGroups {
  const handles = new Set(drafts.map((draft) => draft.handle));
  const byHandle = new Map<string, string[]>();
  const other: string[] = [];
  for (const name of unexpected) {
    const separator = name.indexOf('--');
    const handle = separator > 0 ? name.slice(0, separator) : '';
    if (handle && !handles.has(handle)) byHandle.set(handle, [...(byHandle.get(handle) ?? []), name]);
    else other.push(name);
  }
  return {
    unknownHandles: [...byHandle].sort(([a], [b]) => a.localeCompare(b)).map(([handle, files]) => ({handle, files})),
    other,
  };
}
