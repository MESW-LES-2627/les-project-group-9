/**
 * US-079: creates the product story data model in Shopify.
 *
 *   npm run story:sync              dry run (default): reads only, writes nothing
 *   npm run story:sync -- --write   creates the missing definitions
 *
 * A write run only creates the `jeweliette_product_story_section` metaobject
 * definition and the `jeweliette.story_sections` product metafield definition.
 * It never updates or deletes anything, creates no sections, uploads no files and
 * assigns nothing: the merchant writes sections and assigns them in the admin.
 * Rerunning it is safe.
 *
 * Environment: PUBLIC_STORE_DOMAIN (`*.myshopify.com`), STORY_CONTENT_CLIENT_ID,
 * STORY_CONTENT_CLIENT_SECRET. No other credentials are used. See docs/product-story.md.
 */
import {pathToFileURL} from 'node:url';
import {
  ADMIN_STORY_DEFINITION_CREATE_MUTATION,
  ADMIN_STORY_DEFINITION_QUERY,
  ADMIN_STORY_METAFIELD_DEFINITION_CREATE_MUTATION,
  ADMIN_STORY_METAFIELD_DEFINITION_QUERY,
} from '../app/graphql/admin/ProductStory.ts';
import {
  STORY_METAFIELD_KEY,
  STORY_METAFIELD_NAMESPACE,
  STORY_SECTION_TYPE,
} from '../app/lib/product-story/model.ts';
import {
  STORY_FIELD_DEFINITIONS,
  STORY_SYNC_SCOPES,
  planStorySync,
  storyDefinitionInput,
  storyDefinitionProblems,
  storyMetafieldDefinitionInput,
  type ExistingStoryDefinition,
  type ExistingStoryMetafieldDefinition,
} from '../app/lib/product-story/definitions.ts';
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

export type StoryScriptDeps = {
  argv: string[];
  env: Record<string, string | undefined>;
  fetchImpl: typeof fetch;
  log: (line: string) => void;
};

type DefinitionNode = {
  id?: string;
  access?: {storefront?: string | null} | null;
  capabilities?: {
    translatable?: {enabled?: boolean} | null;
    publishable?: {enabled?: boolean} | null;
  } | null;
  fieldDefinitions?: Array<{key?: string; type?: {name?: string}}>;
} | null;

async function readDefinition(adminGraphql: AdminGraphql): Promise<ExistingStoryDefinition> {
  const data = await adminGraphql<{metaobjectDefinitionByType?: DefinitionNode}>(ADMIN_STORY_DEFINITION_QUERY, {
    type: STORY_SECTION_TYPE,
  });
  const node = data.metaobjectDefinitionByType;
  if (!node?.id) return null;
  return {
    id: node.id,
    storefront: node.access?.storefront ?? null,
    translatable: node.capabilities?.translatable?.enabled === true,
    publishable: node.capabilities?.publishable?.enabled === true,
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

async function readMetafieldDefinition(adminGraphql: AdminGraphql): Promise<ExistingStoryMetafieldDefinition> {
  const data = await adminGraphql<{metafieldDefinitions?: {nodes?: MetafieldDefinitionNode[]}}>(
    ADMIN_STORY_METAFIELD_DEFINITION_QUERY,
    {namespace: STORY_METAFIELD_NAMESPACE, key: STORY_METAFIELD_KEY},
  );
  const node = data.metafieldDefinitions?.nodes?.find(
    (candidate) => candidate.namespace === STORY_METAFIELD_NAMESPACE && candidate.key === STORY_METAFIELD_KEY,
  );
  if (!node?.id) return null;
  return {
    id: node.id,
    type: node.type?.name ?? '',
    storefront: node.access?.storefront ?? null,
    validations: (node.validations ?? []).map((v) => ({name: v.name ?? '', value: v.value ?? null})),
  };
}

type CreateResult = {id: string | null; userErrors: UserError[]};

async function createDefinition(adminGraphql: AdminGraphql): Promise<CreateResult> {
  const data = await adminGraphql<{
    metaobjectDefinitionCreate?: {metaobjectDefinition?: {id?: string} | null; userErrors?: UserError[]};
  }>(ADMIN_STORY_DEFINITION_CREATE_MUTATION, {definition: storyDefinitionInput()});
  const result = data.metaobjectDefinitionCreate;
  return {id: result?.metaobjectDefinition?.id ?? null, userErrors: result?.userErrors ?? []};
}

async function createMetafieldDefinition(adminGraphql: AdminGraphql, definitionId: string): Promise<CreateResult> {
  const data = await adminGraphql<{
    metafieldDefinitionCreate?: {createdDefinition?: {id?: string} | null; userErrors?: UserError[]};
  }>(ADMIN_STORY_METAFIELD_DEFINITION_CREATE_MUTATION, {definition: storyMetafieldDefinitionInput(definitionId)});
  const result = data.metafieldDefinitionCreate;
  return {id: result?.createdDefinition?.id ?? null, userErrors: result?.userErrors ?? []};
}

/** Runs the story model sync and returns the process exit code. */
export function syncProductStoryModel({argv, env, fetchImpl, log}: StoryScriptDeps): Promise<number> {
  return runScript(log, async () => {
    const write = parseMode(argv);
    const environment = readAdminEnvironment(env, {
      clientId: 'STORY_CONTENT_CLIENT_ID',
      clientSecret: 'STORY_CONTENT_CLIENT_SECRET',
    });

    log(`Mode: ${write ? 'WRITE (creates missing definitions only)' : 'dry run (no changes)'}`);
    const {adminGraphql, scopes} = await connect(environment, fetchImpl, log);
    checkScopes(scopes, STORY_SYNC_SCOPES, write, log);

    const definition = await readDefinition(adminGraphql);
    const metafieldDefinition = await readMetafieldDefinition(adminGraphql);
    const problems = storyDefinitionProblems(definition, metafieldDefinition);
    if (problems.length > 0) {
      throw new StopError(
        ['Existing definitions do not match the story model; nothing was changed:', ...problems.map((p) => `  - ${p}`)].join(
          '\n',
        ),
      );
    }
    const plan = planStorySync(definition, metafieldDefinition);

    log('');
    log('Definitions:');
    log(
      `  ${plan.createDefinition ? 'create' : 'exists'}  metaobject definition ${STORY_SECTION_TYPE} (storefront read, translatable, draft/active; fields: ${STORY_FIELD_DEFINITIONS.map((f) => `${f.key}:${f.type}`).join(', ')})`,
    );
    log(
      `  ${plan.createMetafieldDefinition ? 'create' : 'exists'}  product metafield ${STORY_METAFIELD_NAMESPACE}.${STORY_METAFIELD_KEY} (list.metaobject_reference to ${STORY_SECTION_TYPE}, storefront read, pinned)`,
    );
    log('');
    log('No sections, files or product assignments are created by this script.');

    if (!write) {
      log('');
      log('Dry run: nothing was written. Re-run with --write to apply the plan above.');
      return 0;
    }
    if (!plan.createDefinition && !plan.createMetafieldDefinition) {
      log('Nothing to change.');
      return 0;
    }

    log('');
    let definitionId = definition?.id ?? null;
    if (plan.createDefinition) {
      const created = await createDefinition(adminGraphql);
      if (!created.id || created.userErrors.length > 0) {
        log(`  FAILED  metaobject definition ${STORY_SECTION_TYPE}`);
        logUserErrors(created.userErrors, log);
        throw new StopError('The story section definition could not be created; nothing else was written.');
      }
      definitionId = created.id;
      log(`  created metaobject definition ${STORY_SECTION_TYPE} (${created.id})`);
    }
    if (plan.createMetafieldDefinition && definitionId) {
      const created = await createMetafieldDefinition(adminGraphql, definitionId);
      if (!created.id || created.userErrors.length > 0) {
        log(`  FAILED  product metafield definition ${STORY_METAFIELD_NAMESPACE}.${STORY_METAFIELD_KEY}`);
        logUserErrors(created.userErrors, log);
        return 1;
      }
      log(`  created product metafield definition ${STORY_METAFIELD_NAMESPACE}.${STORY_METAFIELD_KEY} (${created.id})`);
    }
    log('');
    log('Done. Write and assign sections in the Shopify admin (docs/product-story.md).');
    return 0;
  });
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  process.exitCode = await syncProductStoryModel({
    argv: process.argv.slice(2),
    env: process.env,
    fetchImpl: fetch,
    log: (line) => process.stdout.write(`${line}\n`),
  });
}
