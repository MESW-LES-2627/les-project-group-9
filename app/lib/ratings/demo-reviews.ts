/**
 * Rules of the demo reviews kept in content/reviews/ (US-061,
 * docs/demo-reviews.md): content validation, the stored records, the manifest
 * and the checks before anything is written or deleted. Pure; used only by the
 * local scripts. Relative imports carry `.ts` for Node's type stripping.
 */
import {commentError, normalizeComment} from './comment-text.ts';
import {
  COMMENT_METAOBJECT_TYPE,
  commentHandle,
  DEMO_CUSTOMER_PREFIX,
  DEMO_ORDER_PREFIX,
  RATING_METAOBJECT_TYPE,
  ratingHandle,
  SUBMITTED_AT_FIELD,
  type RatingKey,
} from './review-model.ts';

/** Approved range of review dates. */
export const DEMO_FIRST_DATE = '2026-08-15T00:00:00Z';
export const DEMO_LAST_DATE = '2026-12-10T23:59:59Z';

export const DEMO_LANGUAGES = ['en', 'pt', 'fr'] as const;
export type DemoLanguage = (typeof DEMO_LANGUAGES)[number];

export type DemoReview = {
  /** Unique and permanent: the stored IDs and handles come from it. */
  number: number;
  rating: number;
  language: DemoLanguage;
  date: string;
  text: string;
};
export type DemoProduct = {product: string; reviews: DemoReview[]};

type Result<T> = {ok: true; value: T} | {ok: false; errors: string[]};

const DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/**
 * Product claims a demo review must not make (EN, PT, FR): materials, metal
 * purity, skin safety, water, wear and certificates. A safety net for edits,
 * not a replacement for reading the texts.
 */
const CLAIMS =
  /allerg|alerg|nickel|níquel|waterproof|water.?resist|impermeável|étanche|sterling|\b925\b|\b1[48] ?k|solid gold|ouro maciço|or massif|carat|quilate|diamond|diamante|diamant|zircon|tarnish|oxid|oxyd|certifi|lifetime|handmade|feito à mão|fait main/i;

/** Validates one product file. */
export function validateDemoProduct(value: unknown): Result<DemoProduct> {
  const input = value as {product?: unknown; reviews?: unknown} | null;
  if (typeof input?.product !== 'string' || !/^[a-z0-9-]+$/.test(input.product)) {
    return {ok: false, errors: ['product must be a product handle']};
  }
  if (!Array.isArray(input.reviews) || input.reviews.length === 0) {
    return {ok: false, errors: ['reviews must be a non-empty list']};
  }
  const errors = input.reviews.flatMap((review: unknown, index) =>
    reviewErrors(review).map((error) => `reviews[${index}]: ${error}`),
  );
  if (errors.length > 0) return {ok: false, errors};
  return {ok: true, value: {product: input.product, reviews: input.reviews as DemoReview[]}};
}

function reviewErrors(value: unknown): string[] {
  const review = (value ?? {}) as Partial<Record<keyof DemoReview, unknown>>;
  const errors: string[] = [];
  const {number, rating, language, date, text} = review;
  if (!Number.isInteger(number) || Number(number) < 1 || Number(number) > 9999) {
    errors.push('number must be a whole number from 1 to 9999');
  }
  if (!Number.isInteger(rating) || Number(rating) < 1 || Number(rating) > 5) {
    errors.push('rating must be a whole number from 1 to 5');
  }
  if (!DEMO_LANGUAGES.some((code) => code === language)) errors.push('language must be en, pt or fr');
  if (typeof date !== 'string' || !DATE.test(date) || Number.isNaN(Date.parse(date))) {
    errors.push('date must look like 2026-11-03T18:42:00Z');
  } else if (Date.parse(date) < Date.parse(DEMO_FIRST_DATE) || Date.parse(date) > Date.parse(DEMO_LAST_DATE)) {
    errors.push(`date must be from ${DEMO_FIRST_DATE.slice(0, 10)} to ${DEMO_LAST_DATE.slice(0, 10)}`);
  }
  if (typeof text !== 'string' || commentError(normalizeComment(text))) {
    errors.push('text must have 1 to 1000 characters');
  } else {
    if (normalizeComment(text) !== text) errors.push('text has surrounding spaces or control characters');
    const claim = CLAIMS.exec(text)?.[0];
    if (claim) errors.push(`text makes a product claim ("${claim}")`);
  }
  return errors;
}

/** Problems between files: reused numbers, products and sentences. */
export function demoSetErrors(products: readonly DemoProduct[]): string[] {
  const errors: string[] = [];
  const numbers = new Map<number, string>();
  const sentences = new Map<string, number>();
  const handles = new Set<string>();
  for (const {product, reviews} of products) {
    if (handles.has(product)) errors.push(`product ${product} is in two files`);
    handles.add(product);
    for (const {number, text} of reviews) {
      if (numbers.has(number)) errors.push(`number ${number} is used in ${numbers.get(number)} and ${product}`);
      numbers.set(number, product);
      for (const part of text.split(/[.!?\n]+/)) {
        const sentence = part.trim().toLowerCase();
        if (!sentence) continue;
        const other = sentences.get(sentence);
        // One text may repeat itself ("Lindo, lindo"); two texts may not match.
        if (other !== undefined && other !== number) errors.push(`reviews ${other} and ${number} share a sentence`);
        sentences.set(sentence, number);
      }
    }
  }
  return errors;
}

export type DemoRecordKind = 'rating' | 'comment';

/** One metaobject of a demo review, as it is created. */
export type DemoRecord = {
  number: number;
  product: string;
  kind: DemoRecordKind;
  type: string;
  handle: string;
  fields: Array<{key: string; value: string}>;
};

/** The synthetic key of a demo review; it can never match a Shopify GID. */
export function demoKey(number: number, productId: string): RatingKey {
  const suffix = String(number).padStart(4, '0');
  return {
    customerId: `${DEMO_CUSTOMER_PREFIX}${suffix}`,
    orderId: `${DEMO_ORDER_PREFIX}${suffix}`,
    productId,
  };
}

/** The rating and the comment of a demo review, with the app's own handles. */
export async function demoRecords(
  product: string,
  productId: string,
  review: DemoReview,
): Promise<DemoRecord[]> {
  const key = demoKey(review.number, productId);
  const shared = {number: review.number, product};
  const ids = [
    {key: 'customer_id', value: key.customerId},
    {key: 'order_id', value: key.orderId},
    {key: 'product_id', value: key.productId},
    {key: 'rating', value: String(review.rating)},
  ];
  return [
    {...shared, kind: 'rating', type: RATING_METAOBJECT_TYPE, handle: await ratingHandle(key), fields: ids},
    {
      ...shared,
      kind: 'comment',
      type: COMMENT_METAOBJECT_TYPE,
      handle: await commentHandle(key),
      fields: [
        ...ids,
        {key: 'comment', value: review.text},
        {key: SUBMITTED_AT_FIELD, value: review.date},
      ],
    },
  ];
}

/** `MetaobjectCreateInput`. Comments are created published: there is nothing to review. */
export function demoCreateInput({type, handle, fields, kind}: DemoRecord) {
  return {
    type,
    handle,
    fields,
    ...(kind === 'comment' ? {capabilities: {publishable: {status: 'ACTIVE'}}} : {}),
  };
}

/** A record as the lookup by handle returns it. */
export type FoundRecord = {
  id: string;
  handle: string;
  capabilities?: {publishable?: {status?: string | null} | null} | null;
  fields: Array<{key: string; value: string | null}>;
};

/** Whether **both** stored IDs carry the demo prefix; needed before any delete. */
export function isDemoOnly(record: FoundRecord): boolean {
  const value = (key: string) => record.fields.find((field) => field.key === key)?.value ?? '';
  return (
    value('customer_id').startsWith(DEMO_CUSTOMER_PREFIX) &&
    value('order_id').startsWith(DEMO_ORDER_PREFIX)
  );
}

/** Names of the fields where a stored record differs from the content file. */
export function recordDifferences(expected: DemoRecord, found: FoundRecord): string[] {
  const stored = new Map(found.fields.map((field) => [field.key, field.value]));
  const differences = expected.fields
    .filter(({key, value}) => {
      const other = stored.get(key) ?? '';
      // Shopify may write the same moment in another format.
      if (key === SUBMITTED_AT_FIELD) return utcTime(other) !== utcTime(value);
      return other !== value;
    })
    .map(({key}) => key);
  if (expected.kind === 'comment' && found.capabilities?.publishable?.status !== 'ACTIVE') {
    differences.push('status');
  }
  return differences;
}

function utcTime(value: string): number {
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`);
}

export type ManifestRecord = Pick<DemoRecord, 'number' | 'product' | 'kind' | 'handle'> & {id: string};

/** What the seed created, and so all that the removal may delete. */
export type DemoManifest = {store: string; records: ManifestRecord[]};

/** Validates the manifest for the store in use. */
export function parseManifest(value: unknown, store: string): Result<DemoManifest> {
  const input = value as Partial<DemoManifest> | null;
  if (typeof input?.store !== 'string' || !Array.isArray(input.records)) {
    return {ok: false, errors: ['the manifest has no store or records']};
  }
  if (input.store !== store) {
    return {ok: false, errors: [`the manifest belongs to ${input.store}, not to ${store}`]};
  }
  const valid = input.records.every(
    (record) =>
      /^gid:\/\/shopify\/Metaobject\/\d+$/.test(record?.id) &&
      (record.kind === 'rating' || record.kind === 'comment') &&
      new RegExp(`^${record.kind}-[0-9a-f]{64}$`).test(record.handle),
  );
  if (!valid) return {ok: false, errors: ['the manifest has an invalid record']};
  return {ok: true, value: {store: input.store, records: input.records}};
}

export type DemoSummary = {
  count: number;
  average: number;
  /** Reviews with 5, 4, 3, 2 and 1 stars. */
  stars: number[];
  languages: Record<DemoLanguage, number>;
  first: string;
  last: string;
  /** Reviews that share their exact date with another one. */
  ties: number;
};

/** Numbers for the dry run. `reviews` must not be empty. */
export function summarizeDemo(reviews: readonly DemoReview[]): DemoSummary {
  const dates = reviews.map((review) => review.date).sort();
  const count = (test: (review: DemoReview) => boolean) => reviews.filter(test).length;
  return {
    count: reviews.length,
    average: reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length,
    stars: [5, 4, 3, 2, 1].map((stars) => count((review) => review.rating === stars)),
    languages: {
      en: count((review) => review.language === 'en'),
      pt: count((review) => review.language === 'pt'),
      fr: count((review) => review.language === 'fr'),
    },
    first: dates[0],
    last: dates[dates.length - 1],
    ties: dates.filter((date, index) => date === dates[index - 1] || date === dates[index + 1]).length,
  };
}

/** Options of the demo review scripts. */
export type DemoOptions = {write: boolean; undo: boolean};

/**
 * Parses the command line. A write needs `--write` **and** `--store=` with the
 * store's domain typed out, so it cannot happen by accident or on another store.
 */
export function parseDemoArgs(
  argv: readonly string[],
  store: string,
  {allowUndo = false}: {allowUndo?: boolean} = {},
): {ok: true; options: DemoOptions} | {ok: false; error: string} {
  let write = false;
  let undo = false;
  let typed: string | null = null;
  for (const arg of argv) {
    if (arg === '--write') write = true;
    else if (arg === '--undo' && allowUndo) undo = true;
    else if (arg.startsWith('--store=')) typed = arg.slice('--store='.length);
    else if (arg !== '--dry-run') return {ok: false, error: `unknown argument: ${arg}`};
  }
  if (write && argv.includes('--dry-run')) return {ok: false, error: '--write and --dry-run cannot be combined'};
  if (typed !== null && typed !== store) return {ok: false, error: `--store does not match PUBLIC_STORE_DOMAIN (${store})`};
  if (write && typed === null) return {ok: false, error: `--write also needs --store=${store}`};
  return {ok: true, options: {write, undo}};
}
