/**
 * US-061: creates the demo reviews of content/reviews/ in the store. Run it only
 * after the feature is merged and deployed (docs/demo-reviews.md).
 *
 *   npm run demo-reviews:seed                                  dry run (default)
 *   npm run demo-reviews:seed -- --write --store=<domain>      creates what is missing
 *
 * Only ratings and comments are created, under synthetic customer and order
 * IDs: no orders, customers, stock changes or messages. Every record is looked
 * up by handle first; existing records are never changed. Each created record
 * is saved to content/reviews/manifest.json at once, so a run can stop and
 * resume. The first unexpected answer ends the run.
 *
 * Environment: PUBLIC_STORE_DOMAIN, PUBLIC_STOREFRONT_API_TOKEN (product IDs)
 * and the ratings app, PRIVATE_ADMIN_API_CLIENT_ID and _SECRET.
 */
import {readdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {
  ADMIN_DEMO_RECORD_CREATE_MUTATION,
  ADMIN_DEMO_RECORD_DELETE_MUTATION,
  STOREFRONT_PRODUCT_ID_QUERY,
} from '../app/graphql/admin/DemoReviews.ts';
import {ADMIN_PRODUCT_RATINGS_QUERY} from '../app/graphql/admin/RatingMetaobjects.ts';
import {ADMIN_API_VERSION} from '../app/lib/admin-api-version.ts';
import {
  demoCreateInput,
  demoRecords,
  demoSetErrors,
  recordDifferences,
  summarizeDemo,
  validateDemoProduct,
  type DemoManifest,
  type DemoProduct,
  type DemoRecord,
} from '../app/lib/ratings/demo-reviews.ts';
import {
  COMMENT_METAOBJECT_TYPE,
  RATING_METAOBJECT_TYPE,
  SUBMITTED_AT_FIELD,
} from '../app/lib/ratings/review-model.ts';
import {checkScopes, logUserErrors, runScript, StopError, type AdminGraphql, type UserError} from './admin-script.ts';
import {
  findRecords,
  inBatches,
  openDemoSession,
  readManifest,
  readReviewDefinition,
  runFromCommandLine,
  saveManifest,
  type DemoScriptDeps,
} from './demo-review-script.ts';

const SCOPES = ['read_metaobject_definitions', 'read_metaobjects', 'write_metaobjects'];
const SAMPLE_SIZE = 10;

type Log = (line: string) => void;

/** Reads and validates every product file, before any request. */
export async function loadDemoContent(dir: string): Promise<DemoProduct[]> {
  const folder = join(dir, 'products');
  let files: string[];
  try {
    files = (await readdir(folder)).filter((name) => name.endsWith('.json')).sort();
  } catch {
    throw new StopError(`Cannot read the folder ${folder}`);
  }
  const products: DemoProduct[] = [];
  const problems: string[] = [];
  for (const file of files) {
    let value: unknown;
    try {
      value = JSON.parse(await readFile(join(folder, file), 'utf8'));
    } catch {
      problems.push(`${file}: not valid JSON`);
      continue;
    }
    const result = validateDemoProduct(value);
    if (!result.ok) problems.push(...result.errors.map((error) => `${file}: ${error}`));
    else if (`${result.value.product}.json` !== file) problems.push(`${file}: the file name must be <product>.json`);
    else products.push(result.value);
  }
  problems.push(...demoSetErrors(products));
  if (files.length === 0) problems.push(`no product files in ${folder}`);
  if (problems.length > 0) throw new StopError(['Invalid review content:', ...problems.map((p) => `  - ${p}`)].join('\n'));
  return products;
}

/** Product IDs by handle from the Storefront API: the ratings app has no product scope. */
async function readProductIds(
  products: DemoProduct[],
  store: string,
  {env, fetchImpl}: DemoScriptDeps,
): Promise<Map<string, string>> {
  const token = env.PUBLIC_STOREFRONT_API_TOKEN?.trim();
  if (!token) throw new StopError('Missing environment variable: PUBLIC_STOREFRONT_API_TOKEN.');
  const ids = new Map<string, string>();
  for (const {product} of products) {
    const response = await fetchImpl(`https://${store}/api/${ADMIN_API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': token},
      body: JSON.stringify({query: STOREFRONT_PRODUCT_ID_QUERY, variables: {handle: product}}),
    });
    const body = (await response.json().catch(() => null)) as {data?: {product?: {id?: string} | null}} | null;
    if (!response.ok || !body?.data) throw new StopError('Could not read the products from the Storefront API.');
    if (!body.data.product?.id) throw new StopError(`The store has no published product ${product}; nothing was changed.`);
    ids.set(product, body.data.product.id);
  }
  return ids;
}

/** Star values saved for a product now, demo records included. */
async function readRatings(adminGraphql: AdminGraphql, productId: string): Promise<number[]> {
  type Page = {
    metaobjects: {
      nodes: Array<{rating: {value: string | null} | null}>;
      pageInfo: {hasNextPage: boolean; endCursor: string | null};
    };
  };
  const values: number[] = [];
  let after: string | null = null;
  do {
    const data: Page = await adminGraphql<Page>(ADMIN_PRODUCT_RATINGS_QUERY, {
      type: RATING_METAOBJECT_TYPE,
      query: `fields.product_id:"${productId}"`,
      after,
    });
    values.push(...data.metaobjects.nodes.map((node) => Number(node.rating?.value)));
    after = data.metaobjects.pageInfo.hasNextPage ? data.metaobjects.pageInfo.endCursor : null;
  } while (after);
  return values;
}

/** What stops a write: missing definitions, date field or active-draft status. */
async function setupProblems(adminGraphql: AdminGraphql): Promise<string[]> {
  const rating = await readReviewDefinition(adminGraphql, RATING_METAOBJECT_TYPE);
  const comment = await readReviewDefinition(adminGraphql, COMMENT_METAOBJECT_TYPE);
  const problems: string[] = [];
  if (!rating) problems.push(`the ${RATING_METAOBJECT_TYPE} definition does not exist`);
  if (!comment) return [...problems, `the ${COMMENT_METAOBJECT_TYPE} definition does not exist`];
  if (!comment.capabilities.publishable?.enabled) problems.push(`${COMMENT_METAOBJECT_TYPE} has no active-draft status`);
  const type = comment.fieldDefinitions.find((field) => field.key === SUBMITTED_AT_FIELD)?.type.name;
  if (!type) {
    problems.push(`${COMMENT_METAOBJECT_TYPE} has no ${SUBMITTED_AT_FIELD} field (npm run demo-reviews:field)`);
  } else if (type !== 'date_time') {
    problems.push(`${SUBMITTED_AT_FIELD} is ${type}, not date_time`);
  }
  return problems;
}

type Plan = {
  create: DemoRecord[];
  /** Already stored exactly as in the files. */
  same: Array<{record: DemoRecord; id: string}>;
  different: Array<{record: DemoRecord; fields: string[]}>;
};

async function makePlan(adminGraphql: AdminGraphql, records: DemoRecord[]): Promise<Plan> {
  const found = await findRecords(adminGraphql, records);
  const plan: Plan = {create: [], same: [], different: []};
  for (const record of records) {
    const stored = found.get(record.handle);
    if (!stored) {
      plan.create.push(record);
      continue;
    }
    const fields = recordDifferences(record, stored);
    if (fields.length > 0) plan.different.push({record, fields});
    else plan.same.push({record, id: stored.id});
  }
  return plan;
}

function averageOf(values: number[]): string {
  return values.length === 0 ? '-' : (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1);
}

function logContent(products: DemoProduct[], current: Map<string, number[]>, creating: DemoRecord[], log: Log) {
  log('');
  log('Reviews per product (stars 5/4/3/2/1; then all ratings on the store, now -> after):');
  for (const {product, reviews} of products) {
    const summary = summarizeDemo(reviews);
    const now = current.get(product) ?? [];
    const added = creating
      .filter((record) => record.product === product && record.kind === 'rating')
      .map((record) => Number(record.fields.find((field) => field.key === 'rating')?.value));
    const after = [...now, ...added];
    log(
      `  ${product.padEnd(34)} ${String(summary.count).padStart(3)}  ${summary.stars.join('/').padEnd(11)} avg ${summary.average.toFixed(2)}  store: ${now.length} (${averageOf(now)}) -> ${after.length} (${averageOf(after)})`,
    );
  }
  const all = products.flatMap(({reviews}) => reviews);
  const total = summarizeDemo(all);
  const share = (count: number) => `${count} (${Math.round((count / total.count) * 100)}%)`;
  log('');
  log(`Total: ${total.count} reviews, stars ${total.stars.join('/')}, average ${total.average.toFixed(2)}`);
  log(`Dates: ${total.first} to ${total.last}; ${total.ties} reviews share an exact date with another`);
  log(`Languages: en ${share(total.languages.en)}, pt ${share(total.languages.pt)}, fr ${share(total.languages.fr)}`);
  log('');
  log('Sample (every text is in content/reviews/products/):');
  const step = Math.max(1, Math.floor(all.length / SAMPLE_SIZE));
  for (const review of all.filter((_, index) => index % step === 0).slice(0, SAMPLE_SIZE)) {
    log(`  #${review.number} ${review.rating}* ${review.language} ${review.date.slice(0, 10)}  ${review.text}`);
  }
}

/** Creates one record and returns its ID. Anything unexpected ends the run. */
async function createRecord(adminGraphql: AdminGraphql, record: DemoRecord, log: Log): Promise<string> {
  const label = `${record.kind} of review #${record.number}`;
  const data = await adminGraphql<{
    metaobjectCreate: {metaobject: {id: string; handle: string} | null; userErrors: UserError[]} | null;
  }>(ADMIN_DEMO_RECORD_CREATE_MUTATION, {metaobject: demoCreateInput(record)});
  const created = data.metaobjectCreate?.metaobject;
  const errors = data.metaobjectCreate?.userErrors ?? [];
  if (created && created.handle !== record.handle) {
    // Shopify stored a second record under another handle (the open question in
    // docs/architecture.md → Storage). This run created this ID just now.
    const removal = await adminGraphql<{metaobjectDelete: {deletedId: string | null} | null}>(
      ADMIN_DEMO_RECORD_DELETE_MUTATION,
      {id: created.id},
    );
    const deleted = removal.metaobjectDelete?.deletedId === created.id;
    throw new StopError(
      `Shopify renamed the ${label}: its handle was taken. The copy was ${deleted ? 'deleted' : `NOT deleted: ${created.id}`}.`,
    );
  }
  if (!created || errors.length > 0) {
    logUserErrors(errors, log);
    throw new StopError(`Shopify did not create the ${label}.`);
  }
  return created.id;
}

/** Adds a record to the manifest unless it is there; returns whether it was added. */
function remember(manifest: DemoManifest, record: DemoRecord, id: string): boolean {
  if (manifest.records.some((known) => known.id === id)) return false;
  const {number, product, kind, handle} = record;
  manifest.records.push({number, product, kind, handle, id});
  return true;
}

/** Runs the seed and returns the process exit code. */
export function seedDemoReviews(deps: DemoScriptDeps): Promise<number> {
  const {contentDir, log, sleep} = deps;
  return runScript(log, async () => {
    const products = await loadDemoContent(contentDir);
    const {adminGraphql, scopes, store, write} = await openDemoSession(deps);
    checkScopes(scopes, SCOPES, write, log);
    const manifest = await readManifest(contentDir, store);
    const problems = await setupProblems(adminGraphql);
    if (write && problems.length > 0) throw new StopError(`Nothing was changed: ${problems.join('; ')}.`);
    for (const problem of problems) log(`Warning: ${problem}, so --write would stop.`);

    const ids = await readProductIds(products, store, deps);
    const records: DemoRecord[] = [];
    const current = new Map<string, number[]>();
    for (const {product, reviews} of products) {
      const productId = ids.get(product) ?? '';
      current.set(product, await readRatings(adminGraphql, productId));
      for (const review of reviews) records.push(...(await demoRecords(product, productId, review)));
    }
    const plan = await makePlan(adminGraphql, records);
    logContent(products, current, plan.create, log);

    log('');
    log(`Records on ${store}: ${plan.create.length} to create, ${plan.same.length} already there, ${plan.different.length} different`);
    for (const {record, fields} of plan.different) {
      log(`  different: ${record.kind} of review #${record.number} (${fields.join(', ')}); kept as it is in the store`);
    }
    if (!write) {
      log('');
      log('Dry run: nothing was written. Before --write, the feature must be merged and deployed (docs/demo-reviews.md).');
      return 0;
    }

    // Records of an earlier run that stopped before it saved the manifest.
    const adopted = plan.same.filter(({record, id}) => remember(manifest, record, id));
    if (adopted.length > 0) await saveManifest(contentDir, manifest);

    let created = 0;
    await inBatches(plan.create, sleep, async (batch) => {
      // Looked up again right before writing: another run may have created them.
      const taken = await findRecords(adminGraphql, batch);
      for (const record of batch) {
        if (taken.has(record.handle)) {
          throw new StopError(`The ${record.kind} of review #${record.number} appeared during the run. Run the dry run again.`);
        }
        remember(manifest, record, await createRecord(adminGraphql, record, log));
        await saveManifest(contentDir, manifest);
        created++;
      }
      log(`  created ${created} of ${plan.create.length}`);
    });

    const after = await makePlan(adminGraphql, records);
    log('');
    log(`Read back: ${after.same.length} of ${records.length} records as in the files, ${after.create.length} missing, ${after.different.length} different.`);
    log(`Manifest: ${manifest.records.length} records in content/reviews/manifest.json. Commit it.`);
    log(`To remove them: npm run demo-reviews:remove -- --write --store=${store}`);
    return after.create.length === 0 && after.different.length === 0 ? 0 : 1;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runFromCommandLine(seedDemoReviews);
}
