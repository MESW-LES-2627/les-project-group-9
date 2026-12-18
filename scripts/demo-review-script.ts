/**
 * Plumbing shared by the demo review scripts (US-061, docs/demo-reviews.md):
 * the typed store check, retries, record lookups, the definition and the
 * manifest. Store access and safe messages come from admin-script.ts.
 */
import {readFile, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ADMIN_REVIEW_DEFINITION_QUERY} from '../app/graphql/admin/DemoReviews.ts';
import {adminRatingsByHandleQuery} from '../app/graphql/admin/RatingMetaobjects.ts';
import {adminCommentsByHandleQuery} from '../app/graphql/admin/ReviewComments.ts';
import {
  parseDemoArgs,
  parseManifest,
  type DemoManifest,
  type DemoOptions,
  type DemoRecordKind,
  type FoundRecord,
} from '../app/lib/ratings/demo-reviews.ts';
import {COMMENT_METAOBJECT_TYPE, RATING_METAOBJECT_TYPE} from '../app/lib/ratings/review-model.ts';
import {connect, readAdminEnvironment, StopError, type AdminGraphql} from './admin-script.ts';

export const DEFAULT_REVIEWS_DIR = fileURLToPath(new URL('../content/reviews/', import.meta.url));
const MANIFEST_FILE = 'manifest.json';

/** Records looked up, created or deleted before the next pause. */
export const BATCH_SIZE = 10;
const BATCH_PAUSE_MS = 1000;
const MAX_TRIES = 5;
const REQUEST_TIMEOUT_MS = 30_000;

export type DemoScriptDeps = {
  argv: string[];
  env: Record<string, string | undefined>;
  fetchImpl: typeof fetch;
  /** Folder with `products/` and the manifest. */
  contentDir: string;
  log: (line: string) => void;
  /** Waits; replaced in tests. */
  sleep: (ms: number) => Promise<void>;
};

export type DemoSession = DemoOptions & {store: string; scopes: string[]; adminGraphql: AdminGraphql};

/** Checks the command line and the environment, then connects with the ratings app. */
export async function openDemoSession(
  {argv, env, fetchImpl, log, sleep}: DemoScriptDeps,
  allowUndo = false,
): Promise<DemoSession> {
  const environment = readAdminEnvironment(env, {
    clientId: 'PRIVATE_ADMIN_API_CLIENT_ID',
    clientSecret: 'PRIVATE_ADMIN_API_CLIENT_SECRET',
  });
  const args = parseDemoArgs(argv, environment.domain, {allowUndo});
  if (!args.ok) throw new StopError(`${args.error}. The default is a dry run.`);
  log(`Mode: ${args.options.write ? 'WRITE' : 'dry run (no changes)'}`);
  const session = await connect(environment, withRetries(fetchImpl, sleep, log), log);
  return {...args.options, ...session, store: environment.domain};
}

/**
 * Retries with growing pauses. A throttled request was not run, so it is always
 * safe to repeat. After a network or server error a mutation may have run, so
 * only queries are repeated: the script stops and the next run looks first.
 */
export function withRetries(
  fetchImpl: typeof fetch,
  sleep: (ms: number) => Promise<void>,
  log: (line: string) => void,
): typeof fetch {
  return async (input, init) => {
    const isMutation = typeof init?.body === 'string' && /"query":"(?:\\n|\s)*mutation/.test(init.body);
    for (let attempt = 1; ; attempt++) {
      let response: Response | null = null;
      let failure: unknown;
      try {
        // Each try gets its own time limit; a used-up signal would end it at once.
        response = await fetchImpl(input, {...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)});
      } catch (error) {
        failure = error;
      }
      const throttled = response !== null && (await isThrottled(response));
      const broken = response === null || response.status >= 500;
      if (attempt >= MAX_TRIES || !(throttled || (broken && !isMutation))) {
        if (response) return response;
        throw failure;
      }
      log(`  waiting: Shopify ${throttled ? 'asked to slow down' : 'did not answer'} (try ${attempt} of ${MAX_TRIES})`);
      await sleep(1000 * 2 ** attempt);
    }
  };
}

async function isThrottled(response: Response): Promise<boolean> {
  if (response.status === 429) return true;
  if (!response.ok) return false;
  const body = (await response.clone().json().catch(() => null)) as {
    errors?: Array<{extensions?: {code?: unknown}}>;
  } | null;
  return Array.isArray(body?.errors) && body.errors.some((error) => error.extensions?.code === 'THROTTLED');
}

/** Runs `step` on groups of {@link BATCH_SIZE}, pausing between groups. */
export async function inBatches<T>(
  items: readonly T[],
  sleep: (ms: number) => Promise<void>,
  step: (batch: T[]) => Promise<void>,
): Promise<void> {
  for (let start = 0; start < items.length; start += BATCH_SIZE) {
    if (start > 0) await sleep(BATCH_PAUSE_MS);
    await step(items.slice(start, start + BATCH_SIZE));
  }
}

const KINDS = {
  rating: {type: RATING_METAOBJECT_TYPE, query: adminRatingsByHandleQuery},
  comment: {type: COMMENT_METAOBJECT_TYPE, query: adminCommentsByHandleQuery},
} as const;

/** Reads records by exact handle; handles without a record are left out. */
export async function findRecords(
  adminGraphql: AdminGraphql,
  records: ReadonlyArray<{kind: DemoRecordKind; handle: string}>,
): Promise<Map<string, FoundRecord>> {
  const found = new Map<string, FoundRecord>();
  for (const kind of ['rating', 'comment'] as const) {
    const handles = records.filter((record) => record.kind === kind).map((record) => record.handle);
    for (let start = 0; start < handles.length; start += BATCH_SIZE) {
      const chunk = handles.slice(start, start + BATCH_SIZE);
      const data = await adminGraphql<Record<string, FoundRecord | null>>(
        KINDS[kind].query(chunk.length),
        Object.fromEntries(chunk.map((handle, index) => [`h${index}`, {type: KINDS[kind].type, handle}])),
      );
      chunk.forEach((handle, index) => {
        const record = data[`r${index}`];
        if (record?.handle === handle) found.set(handle, record);
      });
    }
  }
  return found;
}

export type ReviewDefinition = {
  id: string;
  access: unknown;
  capabilities: {publishable?: {enabled?: boolean}} & Record<string, unknown>;
  fieldDefinitions: Array<{key: string; type: {name: string}} & Record<string, unknown>>;
};

/** A review definition, or `null` when the store has none of that type. */
export async function readReviewDefinition(
  adminGraphql: AdminGraphql,
  type: string,
): Promise<ReviewDefinition | null> {
  const data = await adminGraphql<{metaobjectDefinitionByType: ReviewDefinition | null}>(
    ADMIN_REVIEW_DEFINITION_QUERY,
    {type},
  );
  return data.metaobjectDefinitionByType;
}

/** The manifest in `dir`; an empty one when there is no file yet. */
export async function readManifest(dir: string, store: string): Promise<DemoManifest> {
  let text: string;
  try {
    text = await readFile(join(dir, MANIFEST_FILE), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {store, records: []};
    throw new StopError(`Cannot read ${MANIFEST_FILE}.`);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new StopError(`${MANIFEST_FILE} is not valid JSON.`);
  }
  const manifest = parseManifest(value, store);
  if (!manifest.ok) throw new StopError(`${manifest.errors.join('; ')}.`);
  return manifest.value;
}

/** Saves the manifest through a second file, so a stop never leaves half of it. */
export async function saveManifest(dir: string, manifest: DemoManifest): Promise<void> {
  const path = join(dir, MANIFEST_FILE);
  await writeFile(`${path}.tmp`, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await rename(`${path}.tmp`, path);
}

/** Runs a script with the real environment, network and console. */
export async function runFromCommandLine(script: (deps: DemoScriptDeps) => Promise<number>): Promise<void> {
  process.exitCode = await script({
    argv: process.argv.slice(2),
    env: process.env,
    fetchImpl: fetch,
    contentDir: DEFAULT_REVIEWS_DIR,
    // eslint-disable-next-line no-console
    log: (line) => console.log(line),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });
}
