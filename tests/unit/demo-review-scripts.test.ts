import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {DemoManifest, DemoReview} from '../../app/lib/ratings/demo-reviews';
import {changeReviewDateField, SUBMITTED_AT_DEFINITION} from '../../scripts/add-review-date-field';
import {DEFAULT_REVIEWS_DIR, runFromCommandLine, type DemoScriptDeps} from '../../scripts/demo-review-script';
import {removeDemoReviews} from '../../scripts/remove-demo-reviews';
import {seedDemoReviews} from '../../scripts/seed-demo-reviews';
import {DEMO_ENV, DEMO_STORE, fakeDemoShop, type FakeDemoShop} from './support/demo-review-fakes';

const RING = 'gid://shopify/Product/1';
const WATCH = 'gid://shopify/Product/2';
const PRODUCTS = {ring: RING, watch: WATCH};
const WRITE = ['--write', `--store=${DEMO_STORE}`];

let dir: string;
let lines: string[];
const sleep = vi.fn(async () => {});
const output = () => lines.join('\n');

const review = (number: number, overrides: Partial<DemoReview> = {}): DemoReview => ({
  number,
  rating: 5,
  language: 'en',
  date: '2026-10-01T10:00:00Z',
  text: `Review number ${number}.`,
  ...overrides,
});

function writeProducts(products: Record<string, DemoReview[]>) {
  for (const [product, reviews] of Object.entries(products)) {
    writeFileSync(join(dir, 'products', `${product}.json`), JSON.stringify({product, reviews}));
  }
}

const readManifest = () => JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as DemoManifest;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'demo-reviews-'));
  mkdirSync(join(dir, 'products'));
  writeProducts({ring: [review(1), review(2, {rating: 2, language: 'pt'})], watch: [review(3, {language: 'fr'})]});
  lines = [];
  sleep.mockClear();
  // Any request that bypasses the fake would fail here.
  vi.stubGlobal('fetch', () => {
    throw new Error('network access in a unit test');
  });
});

afterEach(() => {
  rmSync(dir, {recursive: true, force: true});
  vi.unstubAllGlobals();
});

const shopWith = (options: FakeDemoShop = {}) => fakeDemoShop({products: PRODUCTS, dateField: 'date_time', ...options});

function run(
  script: (deps: DemoScriptDeps) => Promise<number>,
  shop: {fetchImpl: typeof fetch},
  argv: string[] = [],
  env: Record<string, string | undefined> = DEMO_ENV,
) {
  lines = [];
  return script({argv, env, fetchImpl: shop.fetchImpl, contentDir: dir, log: (line) => lines.push(line), sleep});
}

describe('every demo review script', () => {
  const scripts = {seedDemoReviews, removeDemoReviews, changeReviewDateField};

  it.each(Object.entries(scripts))('%s writes only with --write and the typed store domain', async (_, script) => {
    const shop = shopWith({dateField: null});
    for (const argv of [['--write'], ['--write', '--store=other.myshopify.com'], ['--write', '--dry-run', WRITE[1]], ['--force']]) {
      expect(await run(script, shop, argv), argv.join(' ')).toBe(1);
    }
    expect(shop.urls).toEqual([]);

    await run(script, shop, []);
    expect(shop.mutations).toEqual([]);
    expect(output()).toContain('dry run (no changes)');
  });

  it.each(Object.entries(scripts))('%s rejects other domains and missing credentials, and prints no secret', async (_, script) => {
    const shop = shopWith();
    expect(await run(script, shop, [], {...DEMO_ENV, PUBLIC_STORE_DOMAIN: 'mock.shop'})).toBe(1);
    expect(await run(script, shop, [], {...DEMO_ENV, PRIVATE_ADMIN_API_CLIENT_SECRET: ''})).toBe(1);
    expect(output()).toContain('PRIVATE_ADMIN_API_CLIENT_SECRET');
    expect(shop.urls).toEqual([]);

    await run(script, shop);
    expect(output()).not.toMatch(/ratings-secret-value|shpat_|public-token/);
  });
});

describe('seedDemoReviews', () => {
  it('dry run: prints the plan and writes nothing, not even the manifest', async () => {
    const shop = shopWith();
    shop.put('product_rating', 'rating-real', {product_id: RING, rating: '4'});

    expect(await run(seedDemoReviews, shop)).toBe(0);

    expect(shop.mutations).toEqual([]);
    expect(existsSync(join(dir, 'manifest.json'))).toBe(false);
    expect(output()).toMatch(/ring\s+2 {2}1\/0\/0\/1\/0\s+avg 3\.50 {2}store: 1 \(4\.0\) -> 3 \(3\.7\)/);
    expect(output()).toContain('Total: 3 reviews, stars 2/0/0/1/0, average 4.00');
    expect(output()).toContain('Languages: en 1 (33%), pt 1 (33%), fr 1 (33%)');
    expect(output()).toContain('6 to create, 0 already there, 0 different');
    expect(output()).toContain('#2 2* pt 2026-10-01  Review number 2.');
  });

  it('creates ratings and published comments with synthetic IDs, and reads them back', async () => {
    const shop = shopWith();

    expect(await run(seedDemoReviews, shop, WRITE)).toBe(0);

    expect(shop.mutations.map(({operation}) => operation)).toEqual(Array.from({length: 6}, () => 'DemoRecordCreate'));
    const [rating, comment] = [...shop.records.values()];
    expect(Object.fromEntries(rating.fields.map((field) => [field.key, field.value]))).toEqual({
      customer_id: 'demo-customer-0001',
      order_id: 'demo-order-0001',
      product_id: RING,
      rating: '5',
    });
    expect(rating.capabilities).toBeUndefined();
    expect(comment.capabilities).toEqual({publishable: {status: 'ACTIVE'}});
    expect(comment.fields).toContainEqual({key: 'submitted_at', value: '2026-10-01T10:00:00Z'});
    expect(comment.handle.replace('comment-', '')).toBe(rating.handle.replace('rating-', ''));
    expect(readManifest()).toMatchObject({store: DEMO_STORE, records: {length: 6}});
    expect(readManifest().records[0]).toEqual({number: 1, product: 'ring', kind: 'rating', handle: rating.handle, id: rating.id});
    expect(output()).toContain('Read back: 6 of 6 records as in the files, 0 missing, 0 different.');
  });

  it('creates nothing on a second run', async () => {
    const shop = shopWith();
    await run(seedDemoReviews, shop, WRITE);
    const manifest = readManifest();
    shop.mutations.length = 0;

    expect(await run(seedDemoReviews, shop, WRITE)).toBe(0);

    expect(shop.mutations).toEqual([]);
    expect(readManifest()).toEqual(manifest);
    expect(output()).toContain('0 to create, 6 already there');
  });

  it('stops on the first error and resumes where it stopped', async () => {
    const shop = shopWith({failure: {operation: 'DemoRecordCreate', from: 4, kind: 'userErrors'}});

    expect(await run(seedDemoReviews, shop, WRITE)).toBe(1);
    expect(output()).toContain('Shopify did not create the comment of review #2');
    expect(shop.mutations).toHaveLength(4);
    expect(readManifest().records).toHaveLength(3);

    shop.heal();
    expect(await run(seedDemoReviews, shop, WRITE)).toBe(0);
    expect(shop.records.size).toBe(6);
    expect(readManifest().records).toHaveLength(6);
  });

  it('does not repeat a create whose answer was lost, and records it on the next run', async () => {
    const shop = shopWith();
    // The record is stored, but the answer never arrives.
    const lossy = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await shop.fetchImpl(input, init);
      if (String(init?.body).includes('DemoRecordCreate')) throw new TypeError('connection reset');
      return response;
    }) as typeof fetch;

    expect(await run(seedDemoReviews, {fetchImpl: lossy}, WRITE)).toBe(1);
    expect(shop.mutations).toHaveLength(1);
    expect(existsSync(join(dir, 'manifest.json'))).toBe(false);

    expect(await run(seedDemoReviews, shop, WRITE)).toBe(0);
    expect(shop.records.size).toBe(6);
    expect(new Set(readManifest().records.map((record) => record.id)).size).toBe(6);
  });

  it('slows down and retries when Shopify throttles a create', async () => {
    const shop = shopWith({failure: {operation: 'DemoRecordCreate', times: 2, kind: 'throttled'}});
    expect(await run(seedDemoReviews, shop, WRITE)).toBe(0);
    expect(sleep.mock.calls).toEqual([[2000], [4000]]);
    expect(shop.records.size).toBe(6);
  });

  it('retries a failed read, and gives up after five tries', async () => {
    const brief = shopWith({failure: {operation: 'ReviewDefinition', times: 2, kind: 'http'}});
    expect(await run(seedDemoReviews, brief)).toBe(0);
    const down = shopWith({failure: {operation: 'ReviewDefinition', kind: 'network'}});
    sleep.mockClear();
    expect(await run(seedDemoReviews, down)).toBe(1);
    expect(sleep).toHaveBeenCalledTimes(4);
  });

  it('pauses between batches', async () => {
    writeProducts({ring: Array.from({length: 11}, (_, index) => review(index + 10))});
    await run(seedDemoReviews, shopWith(), WRITE);
    // 24 records in groups of 10.
    expect(sleep.mock.calls).toEqual([[1000], [1000]]);
  });

  it('deletes only its own copy and stops when Shopify renames a taken handle', async () => {
    const shop = shopWith({failure: {operation: 'DemoRecordCreate', kind: 'rename'}});
    const real = shop.put('product_rating', 'rating-real', {product_id: RING, rating: '4'});

    expect(await run(seedDemoReviews, shop, WRITE)).toBe(1);

    expect(output()).toContain('its handle was taken. The copy was deleted');
    expect([...shop.records.values()]).toEqual([real]);
    expect(shop.mutations).toHaveLength(2);
  });

  it('reports a record edited in the store and never changes it', async () => {
    const shop = shopWith();
    await run(seedDemoReviews, shop, WRITE);
    const comment = [...shop.records.values()].find((record) => record.type === 'product_review_comment');
    if (comment?.capabilities) comment.capabilities.publishable.status = 'DRAFT';
    shop.mutations.length = 0;

    expect(await run(seedDemoReviews, shop, WRITE)).toBe(1);
    expect(output()).toContain('different: comment of review #1 (status); kept as it is in the store');
    expect(shop.mutations).toEqual([]);
  });

  it('accepts the date in the format Shopify may return', async () => {
    const shop = shopWith();
    await run(seedDemoReviews, shop, WRITE);
    for (const record of shop.records.values()) {
      for (const field of record.fields) if (field.key === 'submitted_at') field.value = '2026-10-01T10:00:00';
    }
    expect(await run(seedDemoReviews, shop)).toBe(0);
    expect(output()).toContain('6 already there, 0 different');
  });

  it.each([
    [{dateField: null}, 'has no submitted_at field'],
    [{dateField: 'single_line_text_field'}, 'submitted_at is single_line_text_field, not date_time'],
    [{scopes: ['read_metaobject_definitions', 'read_metaobjects']}, 'write_metaobjects'],
    [{products: {ring: RING}}, 'no published product watch'],
  ] satisfies Array<[FakeDemoShop, string]>)('writes nothing when the store is not ready (%j)', async (options, message) => {
    const shop = shopWith(options);
    expect(await run(seedDemoReviews, shop, WRITE)).toBe(1);
    expect(output()).toContain(message);
    expect(shop.mutations).toEqual([]);
  });

  it('stops on invalid content before any request', async () => {
    const shop = shopWith();
    writeProducts({ring: [review(1, {rating: 6})], watch: [review(3), review(3)]});
    writeFileSync(join(dir, 'products', 'other.json'), '{oops');
    expect(await run(seedDemoReviews, shop)).toBe(1);
    expect(output()).toContain('ring.json: reviews[0]: rating must be');
    expect(output()).toContain('other.json: not valid JSON');
    expect(output()).toContain('number 3 is used in watch and watch');
    expect(shop.urls).toEqual([]);
  });

  it.each([
    ['cannot be read', () => mkdirSync(join(dir, 'manifest.json')), 'Cannot read manifest.json.'],
    ['is not JSON', () => writeFileSync(join(dir, 'manifest.json'), '{"store":'), 'manifest.json is not valid JSON.'],
  ])('stops before any write when the manifest %s', async (_, breakManifest, message) => {
    breakManifest();
    for (const script of [seedDemoReviews, removeDemoReviews]) {
      const shop = shopWith();
      expect(await run(script, shop, WRITE)).toBe(1);
      expect(output()).toContain(message);
      expect(shop.mutations).toEqual([]);
    }
  });

  it('refuses a manifest of another store', async () => {
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({store: 'other.myshopify.com', records: []}));
    const shop = shopWith();
    expect(await run(seedDemoReviews, shop, WRITE)).toBe(1);
    expect(output()).toContain('the manifest belongs to other.myshopify.com');
    expect(shop.mutations).toEqual([]);
  });
});

describe('removeDemoReviews', () => {
  async function seeded() {
    const shop = shopWith();
    const real = shop.put('product_rating', 'rating-real', {
      customer_id: 'gid://shopify/Customer/9',
      order_id: 'gid://shopify/Order/9',
      product_id: RING,
      rating: '4',
    });
    await run(seedDemoReviews, shop, WRITE);
    shop.mutations.length = 0;
    return {shop, real};
  }

  it('has nothing to do without a manifest', async () => {
    const shop = shopWith();
    expect(await run(removeDemoReviews, shop, WRITE)).toBe(0);
    expect(shop.mutations).toEqual([]);
  });

  it('dry run: counts and deletes nothing', async () => {
    const {shop} = await seeded();
    expect(await run(removeDemoReviews, shop)).toBe(0);
    expect(output()).toContain('To delete: 6; already gone: 0; kept: 0');
    expect(shop.mutations).toEqual([]);
    expect(readManifest().records).toHaveLength(6);
  });

  it('deletes exactly the seeded records, comments first', async () => {
    const {shop, real} = await seeded();
    const order = readManifest().records;
    expect(await run(removeDemoReviews, shop, WRITE)).toBe(0);

    expect([...shop.records.values()]).toEqual([real]);
    expect(readManifest().records).toEqual([]);
    const kinds = shop.mutations.map(({variables}) => order.find((record) => record.id === variables.id)?.kind);
    expect(kinds).toEqual(['comment', 'comment', 'comment', 'rating', 'rating', 'rating']);
  });

  it('keeps a manifest record that does not carry both demo IDs, or has another ID', async () => {
    const {shop, real} = await seeded();
    const manifest = readManifest();
    const [first, second] = [...shop.records.values()].filter((record) => record !== real);
    // A real customer's record under a manifest handle, and a re-created record.
    const customer = first.fields.find((field) => field.key === 'customer_id');
    if (customer) customer.value = 'gid://shopify/Customer/1';
    second.id = 'gid://shopify/Metaobject/999';

    expect(await run(removeDemoReviews, shop, WRITE)).toBe(1);

    expect(shop.mutations).toHaveLength(4);
    expect([...shop.records.values()]).toEqual([real, first, second]);
    expect(readManifest().records).toHaveLength(2);
    expect(manifest.records).toHaveLength(6);
    expect(output()).toContain('check it by hand');
  });

  it('stops on an error, resumes and forgets records that are already gone', async () => {
    const {shop, real} = await seeded();
    const failing = {operation: 'DemoRecordDelete', from: 3, times: 1, kind: 'userErrors'} as const;
    const inner = shop.fetchImpl;
    let deletes = 0;
    const flaky = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(init?.body).includes(failing.operation) && ++deletes === failing.from) {
        return Response.json({data: {metaobjectDelete: {deletedId: null, userErrors: [{message: 'no'}]}}});
      }
      return inner(input, init);
    }) as typeof fetch;
    expect(await run(removeDemoReviews, {fetchImpl: flaky}, WRITE)).toBe(1);
    expect(readManifest().records).toHaveLength(4);

    const gone = readManifest().records[0];
    for (const [name, record] of shop.records) if (record.id === gone.id) shop.records.delete(name);
    expect(await run(removeDemoReviews, shop, WRITE)).toBe(0);
    expect([...shop.records.values()]).toEqual([real]);
  });
});

describe('changeReviewDateField', () => {
  const scopes = ['read_metaobject_definitions', 'read_metaobjects', 'write_metaobject_definitions'];

  it('dry run: shows the exact change and the missing scope', async () => {
    const shop = shopWith({dateField: null});
    expect(await run(changeReviewDateField, shop)).toBe(0);
    expect(output()).toContain('lacks the write_metaobject_definitions scope');
    expect(output()).toContain(JSON.stringify({fieldDefinitions: [{create: SUBMITTED_AT_DEFINITION}]}));
    expect(shop.mutations).toEqual([]);
  });

  it('needs the definition scope to write', async () => {
    const shop = shopWith({dateField: null});
    expect(await run(changeReviewDateField, shop, WRITE)).toBe(1);
    expect(shop.mutations).toEqual([]);
  });

  it('adds only the optional field, and does nothing the second time', async () => {
    const shop = shopWith({dateField: null, scopes});
    expect(await run(changeReviewDateField, shop, WRITE)).toBe(0);
    expect(shop.mutations).toEqual([
      {
        operation: 'ReviewDefinitionUpdate',
        variables: {
          id: 'gid://shopify/MetaobjectDefinition/5',
          definition: {fieldDefinitions: [{create: SUBMITTED_AT_DEFINITION}]},
        },
      },
    ]);
    expect(shop.fieldKeys()).toContain('submitted_at');

    expect(await run(changeReviewDateField, shop, WRITE)).toBe(0);
    expect(shop.mutations).toHaveLength(1);
  });

  it('undoes the change, unless a comment holds a date', async () => {
    const shop = shopWith({scopes});
    shop.put('product_review_comment', 'comment-x', {submitted_at: '2026-10-01T10:00:00Z'});
    expect(await run(changeReviewDateField, shop, ['--undo', ...WRITE])).toBe(1);
    expect(output()).toContain('1 comment(s) hold a review date');
    expect(shop.mutations).toEqual([]);

    shop.records.clear();
    expect(await run(changeReviewDateField, shop, ['--undo', ...WRITE])).toBe(0);
    expect(shop.fieldKeys()).not.toContain('submitted_at');
  });

  it('stops for a field of another type, a rejected change and an unexpected side effect', async () => {
    expect(await run(changeReviewDateField, shopWith({dateField: 'date', scopes}), WRITE)).toBe(1);
    expect(output()).toContain('exists as date');

    const rejected = shopWith({dateField: null, scopes, failure: {operation: 'ReviewDefinitionUpdate', kind: 'userErrors'}});
    expect(await run(changeReviewDateField, rejected, WRITE)).toBe(1);
    expect(output()).toContain('Shopify rejected the change');

    expect(await run(changeReviewDateField, shopWith({dateField: null, scopes, updateSideEffect: true}), WRITE)).toBe(1);
    expect(output()).toContain('something else in the definition');
  });

  it('only the schema script knows --undo', async () => {
    expect(await run(seedDemoReviews, shopWith(), ['--undo'])).toBe(1);
    expect(output()).toContain('unknown argument: --undo');
  });
});

describe('runFromCommandLine', () => {
  afterEach(() => {
    process.exitCode = undefined;
  });

  it('runs a script with the real arguments and content folder, and sets the exit code', async () => {
    let received: DemoScriptDeps | undefined;
    await runFromCommandLine(async (deps) => {
      received = deps;
      return 3;
    });

    expect(process.exitCode).toBe(3);
    expect(received).toMatchObject({
      argv: process.argv.slice(2),
      env: process.env,
      contentDir: DEFAULT_REVIEWS_DIR,
    });
  });
});
