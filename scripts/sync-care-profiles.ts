/**
 * US-077: creates the care data model in Shopify and the reviewed care profiles
 * kept in content/care/, and assigns profiles to the products listed in
 * content/care/assignments.json.
 *
 *   npm run care:sync              dry run (default): reads only, writes nothing
 *   npm run care:sync -- --write   creates what is missing (see below)
 *
 * A write run only creates: the `jeweliette_care_profile` metaobject definition,
 * the `jeweliette.care_profile` product metafield definition, missing profiles
 * (always with approved = false) and the care metafield of listed products that
 * have none. It never updates or deletes anything: existing definitions,
 * profiles (including their approval) and product assignments are kept, and no
 * other product field is touched. Rerunning it is safe.
 *
 * Environment: PUBLIC_STORE_DOMAIN (`*.myshopify.com`), CARE_CONTENT_CLIENT_ID,
 * CARE_CONTENT_CLIENT_SECRET. No other credentials are used. See docs/care.md.
 */
import {readdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {
  ADMIN_CARE_ASSIGN_MUTATION,
  ADMIN_CARE_DEFINITION_CREATE_MUTATION,
  ADMIN_CARE_DEFINITION_QUERY,
  ADMIN_CARE_METAFIELD_DEFINITION_CREATE_MUTATION,
  ADMIN_CARE_METAFIELD_DEFINITION_QUERY,
  ADMIN_CARE_PRODUCTS_QUERY,
  ADMIN_CARE_PROFILE_BY_HANDLE_QUERY,
  ADMIN_CARE_PROFILE_CREATE_MUTATION,
} from '../app/graphql/admin/CareProfiles.ts';
import {
  CARE_METAFIELD_KEY,
  CARE_METAFIELD_NAMESPACE,
  CARE_PROFILE_TYPE,
} from '../app/lib/care/model.ts';
import {
  CARE_FIELD_DEFINITIONS,
  CARE_SYNC_SCOPES,
  careDefinitionInput,
  careMetafieldDefinitionInput,
  careProfileCreateInput,
  definitionProblems,
  planCareSync,
  validateAssignments,
  validateProfile,
  validateProfileSet,
  type CareAssignments,
  type CareProfileDraft,
  type ExistingDefinition,
  type ExistingMetafieldDefinition,
  type StoreProduct,
} from '../app/lib/care/profile-content.ts';
import {
  checkScopes,
  connect,
  logUserErrors,
  parseMode,
  readAdminEnvironment,
  runScript,
  StopError,
  type AdminGraphql,
  type UserError,
} from './admin-script.ts';

export const DEFAULT_CARE_DIR = fileURLToPath(new URL('../content/care/', import.meta.url));
const PROFILES_DIR = 'profiles';
const ASSIGNMENTS_FILE = 'assignments.json';
const MAX_PRODUCT_PAGES = 20;
const METAFIELDS_PER_CALL = 25;

export type CareScriptDeps = {
  argv: string[];
  env: Record<string, string | undefined>;
  fetchImpl: typeof fetch;
  contentDir: string;
  log: (line: string) => void;
};

async function readJson(path: string, label: string): Promise<unknown> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    throw new StopError(`Cannot read ${label}.`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new StopError(`${label} is not valid JSON.`);
  }
}

/** Reads and validates every profile and the assignments, before any request. */
export async function loadCareContent(dir: string): Promise<{profiles: CareProfileDraft[]; assignments: CareAssignments}> {
  const profilesDir = join(dir, PROFILES_DIR);
  let files: string[];
  try {
    files = (await readdir(profilesDir)).filter((name) => name.endsWith('.json')).sort();
  } catch {
    throw new StopError(`Cannot read the profiles folder: ${profilesDir}`);
  }
  if (files.length === 0) throw new StopError(`No profiles found in ${profilesDir}`);

  const profiles: CareProfileDraft[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const result = validateProfile(await readJson(join(profilesDir, file), file));
    if (!result.ok) problems.push(...result.errors.map((error) => `${file}: ${error}`));
    else if (`${result.value.handle}.json` !== file) problems.push(`${file}: the file name must be <handle>.json`);
    else profiles.push(result.value);
  }
  problems.push(...validateProfileSet(profiles));

  const assignments = validateAssignments(await readJson(join(dir, ASSIGNMENTS_FILE), ASSIGNMENTS_FILE), profiles);
  if (!assignments.ok) problems.push(...assignments.errors.map((error) => `${ASSIGNMENTS_FILE}: ${error}`));
  if (problems.length > 0 || !assignments.ok) {
    throw new StopError(['Invalid care content:', ...problems.map((p) => `  - ${p}`)].join('\n'));
  }
  return {profiles, assignments: assignments.value};
}

type DefinitionNode = {
  id?: string;
  access?: {storefront?: string | null} | null;
  fieldDefinitions?: Array<{key?: string; type?: {name?: string}}>;
} | null;

async function readDefinition(adminGraphql: AdminGraphql): Promise<ExistingDefinition> {
  const data = await adminGraphql<{metaobjectDefinitionByType?: DefinitionNode}>(ADMIN_CARE_DEFINITION_QUERY, {
    type: CARE_PROFILE_TYPE,
  });
  const node = data.metaobjectDefinitionByType;
  if (!node?.id) return null;
  return {
    id: node.id,
    storefront: node.access?.storefront ?? null,
    fields: (node.fieldDefinitions ?? []).map((field) => ({key: field.key ?? '', type: field.type?.name ?? ''})),
  };
}

type MetafieldDefinitionNode = {
  id?: string;
  namespace?: string;
  key?: string;
  type?: {name?: string};
  access?: {storefront?: string | null} | null;
  validations?: Array<{name?: string; value?: string | null}>;
};

async function readMetafieldDefinition(adminGraphql: AdminGraphql): Promise<ExistingMetafieldDefinition> {
  const data = await adminGraphql<{metafieldDefinitions?: {nodes?: MetafieldDefinitionNode[]}}>(
    ADMIN_CARE_METAFIELD_DEFINITION_QUERY,
    {namespace: CARE_METAFIELD_NAMESPACE, key: CARE_METAFIELD_KEY},
  );
  // The filters are exact today; compare anyway so another definition is never mistaken for ours.
  const node = data.metafieldDefinitions?.nodes?.find(
    (candidate) => candidate.namespace === CARE_METAFIELD_NAMESPACE && candidate.key === CARE_METAFIELD_KEY,
  );
  if (!node?.id) return null;
  return {
    id: node.id,
    type: node.type?.name ?? '',
    storefront: node.access?.storefront ?? null,
    validations: (node.validations ?? []).map((v) => ({name: v.name ?? '', value: v.value ?? null})),
  };
}

/** IDs of the local profiles that already exist in Shopify, by handle. */
async function readExistingProfiles(adminGraphql: AdminGraphql, profiles: CareProfileDraft[]): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const profile of profiles) {
    const data = await adminGraphql<{metaobjectByHandle?: {id?: string; type?: string} | null}>(
      ADMIN_CARE_PROFILE_BY_HANDLE_QUERY,
      {handle: {type: CARE_PROFILE_TYPE, handle: profile.handle}},
    );
    const node = data.metaobjectByHandle;
    if (node?.id && node.type === CARE_PROFILE_TYPE) ids.set(profile.handle, node.id);
  }
  return ids;
}

type ProductNode = {
  id?: string;
  handle?: string;
  title?: string;
  careProfile?: {value?: string | null; reference?: {handle?: string; type?: string} | null} | null;
};

async function listProducts(adminGraphql: AdminGraphql): Promise<StoreProduct[]> {
  const products: StoreProduct[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PRODUCT_PAGES; page++) {
    type Page = {products?: {nodes?: ProductNode[]; pageInfo?: {hasNextPage?: boolean; endCursor?: string | null}}};
    const data: Page = await adminGraphql<Page>(ADMIN_CARE_PRODUCTS_QUERY, {
      namespace: CARE_METAFIELD_NAMESPACE,
      key: CARE_METAFIELD_KEY,
      after,
    });
    const connection = data.products;
    if (!connection?.nodes) throw new StopError('Could not list the products.');
    for (const node of connection.nodes) {
      if (!node.id || !node.handle) throw new StopError('Shopify returned a product without id or handle.');
      const value = node.careProfile?.value;
      const reference = node.careProfile?.reference;
      products.push({
        id: node.id,
        handle: node.handle,
        title: node.title ?? '',
        current: value
          ? {profileHandle: reference?.type === CARE_PROFILE_TYPE ? (reference.handle ?? null) : null, raw: value}
          : null,
      });
    }
    if (!connection.pageInfo?.hasNextPage) return products;
    after = connection.pageInfo.endCursor ?? null;
  }
  throw new StopError('The store has too many products to check; nothing was changed.');
}

type Created = {id?: string} | null | undefined;

/** Runs one create mutation; returns the new id, or null after logging the errors. */
async function create(
  adminGraphql: AdminGraphql,
  mutation: string,
  variables: Record<string, unknown>,
  pick: (data: Record<string, {userErrors?: UserError[]} & Record<string, unknown>>) => {created: Created; userErrors: UserError[]},
  label: string,
  log: (line: string) => void,
): Promise<string | null> {
  const data = await adminGraphql<Record<string, {userErrors?: UserError[]} & Record<string, unknown>>>(mutation, variables);
  const {created, userErrors} = pick(data);
  if (userErrors.length > 0 || !created?.id) {
    log(`  FAILED  ${label}`);
    logUserErrors(userErrors, log);
    return null;
  }
  log(`  created ${label} (${created.id})`);
  return created.id;
}

/** Runs the care sync and returns the process exit code. */
export function syncCareProfiles({argv, env, fetchImpl, contentDir, log}: CareScriptDeps): Promise<number> {
  return runScript(log, async () => {
    const write = parseMode(argv);
    const environment = readAdminEnvironment(env, {
      clientId: 'CARE_CONTENT_CLIENT_ID',
      clientSecret: 'CARE_CONTENT_CLIENT_SECRET',
    });
    const {profiles, assignments} = await loadCareContent(contentDir);

    log(`Mode: ${write ? 'WRITE (creates missing definitions, unapproved profiles and empty assignments)' : 'dry run (no changes)'}`);
    const {adminGraphql, scopes} = await connect(environment, fetchImpl, log);
    checkScopes(scopes, CARE_SYNC_SCOPES, write, log);

    const definition = await readDefinition(adminGraphql);
    const metafieldDefinition = await readMetafieldDefinition(adminGraphql);
    const problems = definitionProblems(definition, metafieldDefinition);
    if (problems.length > 0) {
      throw new StopError(
        ['Existing definitions do not match the care model; nothing was changed:', ...problems.map((p) => `  - ${p}`)].join('\n'),
      );
    }
    const profileIds = definition ? await readExistingProfiles(adminGraphql, profiles) : new Map<string, string>();
    const products = await listProducts(adminGraphql);
    const plan = planCareSync({
      definition,
      metafieldDefinition,
      profiles,
      existingProfileHandles: new Set(profileIds.keys()),
      assignments,
      products,
    });
    if (plan.missingProducts.length > 0) {
      throw new StopError(`assignments.json lists products the store does not have: ${plan.missingProducts.join(', ')}`);
    }

    log('');
    log('Definitions:');
    log(
      `  ${plan.createDefinition ? 'create   ' : 'exists   '} metaobject definition ${CARE_PROFILE_TYPE} (storefront read, translatable; fields: ${CARE_FIELD_DEFINITIONS.map((f) => f.key).join(', ')})`,
    );
    log(
      `  ${plan.createMetafieldDefinition ? 'create   ' : 'exists   '} product metafield ${CARE_METAFIELD_NAMESPACE}.${CARE_METAFIELD_KEY} (metaobject_reference to ${CARE_PROFILE_TYPE}, storefront read)`,
    );
    log('');
    log(`Profiles (${profiles.length}):`);
    for (const profile of plan.createProfiles) {
      const notes = [profile.general_fallback ? 'general fallback' : null, profile.watch_water_guidance ? 'watch water guidance' : null];
      const extra = notes.filter(Boolean).join(', ');
      log(`  create     ${profile.handle}: ${profile.title} (approved: false${extra ? `; ${extra}` : ''})`);
    }
    for (const profile of plan.existingProfiles) log(`  exists     ${profile.handle} (kept as is, approval unchanged)`);
    log('');
    log('Products:');
    for (const {product, profile} of plan.assign) log(`  assign     ${product.handle} -> ${profile}`);
    for (const {product, profile} of plan.alreadyAssigned) log(`  assigned   ${product.handle} -> ${profile} (unchanged)`);
    for (const {product, wanted, current} of plan.conflicts) {
      log(`  conflict   ${product.handle}: has ${current}, assignments.json wants ${wanted}; kept, never overwritten`);
    }
    for (const {product, reason} of plan.unassigned) log(`  unassigned ${product.handle}: ${reason}`);
    for (const product of plan.notListed) log(`  not listed ${product.handle} (untouched)`);
    log('');
    log(`To create: ${Number(plan.createDefinition) + Number(plan.createMetafieldDefinition)} definition(s), ${plan.createProfiles.length} profile(s)`);
    log(`To assign: ${plan.assign.length} product(s)`);
    log(`Left without a profile: ${plan.unassigned.length + plan.notListed.length} product(s)`);

    if (!write) {
      log('');
      log('Dry run: nothing was written. Re-run with --write to apply the plan above.');
      return 0;
    }
    const nothingToDo =
      !plan.createDefinition && !plan.createMetafieldDefinition && plan.createProfiles.length === 0 && plan.assign.length === 0;
    if (nothingToDo) {
      log('Nothing to change.');
      return 0;
    }

    log('');
    let failures = 0;
    let definitionId = definition?.id ?? null;
    if (plan.createDefinition) {
      definitionId = await create(
        adminGraphql,
        ADMIN_CARE_DEFINITION_CREATE_MUTATION,
        {definition: careDefinitionInput()},
        (data) => ({
          created: data.metaobjectDefinitionCreate?.metaobjectDefinition as Created,
          userErrors: data.metaobjectDefinitionCreate?.userErrors ?? [],
        }),
        `metaobject definition ${CARE_PROFILE_TYPE}`,
        log,
      );
      if (!definitionId) throw new StopError('The care profile definition could not be created; nothing else was written.');
    }
    if (plan.createMetafieldDefinition && definitionId) {
      const id = await create(
        adminGraphql,
        ADMIN_CARE_METAFIELD_DEFINITION_CREATE_MUTATION,
        {definition: careMetafieldDefinitionInput(definitionId)},
        (data) => ({
          created: data.metafieldDefinitionCreate?.createdDefinition as Created,
          userErrors: data.metafieldDefinitionCreate?.userErrors ?? [],
        }),
        `product metafield definition ${CARE_METAFIELD_NAMESPACE}.${CARE_METAFIELD_KEY}`,
        log,
      );
      if (!id) throw new StopError('The product metafield definition could not be created; no profile or product was written.');
    }
    for (const profile of plan.createProfiles) {
      const id = await create(
        adminGraphql,
        ADMIN_CARE_PROFILE_CREATE_MUTATION,
        {metaobject: careProfileCreateInput(profile)},
        (data) => ({created: data.metaobjectCreate?.metaobject as Created, userErrors: data.metaobjectCreate?.userErrors ?? []}),
        `profile ${profile.handle} (approved: false)`,
        log,
      );
      if (id) profileIds.set(profile.handle, id);
      else failures++;
    }

    const metafields: Array<{ownerId: string; namespace: string; key: string; type: string; value: string; handle: string}> = [];
    for (const {product, profile} of plan.assign) {
      const profileId = profileIds.get(profile);
      if (!profileId) {
        log(`  skipped ${product.handle}: profile ${profile} does not exist`);
        failures++;
        continue;
      }
      metafields.push({
        ownerId: product.id,
        namespace: CARE_METAFIELD_NAMESPACE,
        key: CARE_METAFIELD_KEY,
        type: 'metaobject_reference',
        value: profileId,
        handle: product.handle,
      });
    }
    for (let start = 0; start < metafields.length; start += METAFIELDS_PER_CALL) {
      const batch = metafields.slice(start, start + METAFIELDS_PER_CALL);
      const data = await adminGraphql<{metafieldsSet?: {metafields?: unknown[]; userErrors?: UserError[]}}>(
        ADMIN_CARE_ASSIGN_MUTATION,
        {metafields: batch.map(({handle: _handle, ...input}) => input)},
      );
      const userErrors = data.metafieldsSet?.userErrors ?? [];
      if (userErrors.length > 0) {
        // metafieldsSet is all-or-nothing: no metafield of the batch was saved.
        log(`  FAILED  assign ${batch.map((m) => m.handle).join(', ')}`);
        logUserErrors(userErrors, log);
        failures += batch.length;
      } else {
        for (const item of batch) log(`  assigned ${item.handle}`);
      }
    }

    log('');
    log(`Done, failed: ${failures}. New profiles are unapproved: approve them in the Shopify admin after review (docs/care.md).`);
    return failures > 0 ? 1 : 0;
  });
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  process.exitCode = await syncCareProfiles({
    argv: process.argv.slice(2),
    env: process.env,
    fetchImpl: fetch,
    contentDir: DEFAULT_CARE_DIR,
    log: (line) => process.stdout.write(`${line}\n`),
  });
}
