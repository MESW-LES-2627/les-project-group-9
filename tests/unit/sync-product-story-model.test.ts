import {beforeEach, describe, expect, it} from 'vitest';
import {ADMIN_API_VERSION} from '../../app/lib/admin-api-version';
import {STORY_FIELD_DEFINITIONS} from '../../app/lib/product-story/definitions';
import {syncProductStoryModel} from '../../scripts/sync-product-story-model';

const DOMAIN = 'jeweliette-test.myshopify.com';
const SECRET = 'story-client-secret-value';
const TOKEN = 'shpat_story_secret_token';
const ENV = {
  PUBLIC_STORE_DOMAIN: DOMAIN,
  STORY_CONTENT_CLIENT_ID: 'story-client-id',
  STORY_CONTENT_CLIENT_SECRET: SECRET,
};
const ALL_SCOPES = ['read_metaobject_definitions', 'write_metaobject_definitions', 'read_products', 'write_products'];
const DEFINITION_ID = 'gid://shopify/MetaobjectDefinition/55';

type FakeShop = {
  scopes?: string[];
  definition?: boolean | {publishable?: boolean};
  metafieldDefinition?: boolean;
  createErrors?: Partial<Record<'definition' | 'metafieldDefinition', boolean>>;
};

/** A fake Shopify for the story script that records every call. */
function fakeShop(shop: FakeShop = {}) {
  const calls: Array<{operation: string; variables: Record<string, unknown>}> = [];
  const mutations: Array<{operation: string; variables: Record<string, unknown>}> = [];
  const error = [{field: ['x'], message: 'rejected', code: 'INVALID'}];

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === `https://${DOMAIN}/admin/oauth/access_token`) {
      calls.push({operation: 'token', variables: {}});
      return Response.json({access_token: TOKEN, expires_in: 86399});
    }
    if (url !== `https://${DOMAIN}/admin/api/${ADMIN_API_VERSION}/graphql.json`) {
      return new Response('unexpected request', {status: 500});
    }
    const {query, variables} = JSON.parse(String(init?.body)) as {query: string; variables: Record<string, unknown>};
    const operation = /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? '';
    calls.push({operation, variables});
    if (query.trim().startsWith('mutation')) mutations.push({operation, variables});

    const data = (() => {
      switch (operation) {
        case 'AppScopes':
          return {currentAppInstallation: {accessScopes: (shop.scopes ?? ALL_SCOPES).map((handle) => ({handle}))}};
        case 'StoryDefinition':
          return {
            metaobjectDefinitionByType: shop.definition
              ? {
                  id: DEFINITION_ID,
                  access: {storefront: 'PUBLIC_READ'},
                  capabilities: {
                    translatable: {enabled: true},
                    publishable: {
                      enabled: typeof shop.definition === 'object' ? shop.definition.publishable !== false : true,
                    },
                  },
                  fieldDefinitions: STORY_FIELD_DEFINITIONS.map(({key, type}) => ({key, type: {name: type}})),
                }
              : null,
          };
        case 'StoryMetafieldDefinition':
          return {
            metafieldDefinitions: {
              nodes: shop.metafieldDefinition
                ? [
                    {
                      id: 'gid://shopify/MetafieldDefinition/3',
                      namespace: 'jeweliette',
                      key: 'story_sections',
                      type: {name: 'list.metaobject_reference'},
                      access: {storefront: 'PUBLIC_READ'},
                      validations: [{name: 'metaobject_definition_id', value: DEFINITION_ID}],
                    },
                  ]
                : [],
            },
          };
        case 'StoryDefinitionCreate':
          return {
            metaobjectDefinitionCreate: shop.createErrors?.definition
              ? {metaobjectDefinition: null, userErrors: error}
              : {metaobjectDefinition: {id: DEFINITION_ID, type: 'jeweliette_product_story_section'}, userErrors: []},
          };
        case 'StoryMetafieldDefinitionCreate':
          return {
            metafieldDefinitionCreate: shop.createErrors?.metafieldDefinition
              ? {createdDefinition: null, userErrors: error}
              : {createdDefinition: {id: 'gid://shopify/MetafieldDefinition/3'}, userErrors: []},
          };
        default:
          return null;
      }
    })();
    return Response.json({data});
  }) as typeof fetch;

  return {fetchImpl, calls, mutations};
}

let lines: string[];
const output = () => lines.join('\n');

beforeEach(() => {
  lines = [];
});

function run(argv: string[], fetchImpl: typeof fetch, env: Record<string, string | undefined> = ENV) {
  return syncProductStoryModel({argv, env, fetchImpl, log: (line) => lines.push(line)});
}

describe('syncProductStoryModel', () => {
  it('uses only the STORY_CONTENT credentials, never the ratings, blog or care ones', async () => {
    const shop = fakeShop();
    const code = await run([], shop.fetchImpl, {
      PUBLIC_STORE_DOMAIN: DOMAIN,
      PRIVATE_ADMIN_API_CLIENT_ID: 'ratings-id',
      PRIVATE_ADMIN_API_CLIENT_SECRET: 'ratings-secret',
      BLOG_PUBLISHER_CLIENT_ID: 'blog-id',
      BLOG_PUBLISHER_CLIENT_SECRET: 'blog-secret',
      CARE_CONTENT_CLIENT_ID: 'care-id',
      CARE_CONTENT_CLIENT_SECRET: 'care-secret',
    });
    expect(code).toBe(1);
    expect(shop.calls).toEqual([]);
    expect(output()).toContain('Missing environment variables: STORY_CONTENT_CLIENT_ID, STORY_CONTENT_CLIENT_SECRET.');
  });

  it('rejects anything but a *.myshopify.com domain before any request', async () => {
    const shop = fakeShop();
    expect(await run([], shop.fetchImpl, {...ENV, PUBLIC_STORE_DOMAIN: 'mock.shop'})).toBe(1);
    expect(shop.calls).toEqual([]);
  });

  it('dry run (the default): reports the plan and writes nothing', async () => {
    const shop = fakeShop();
    expect(await run([], shop.fetchImpl)).toBe(0);
    expect(shop.mutations).toEqual([]);
    const text = output();
    expect(text).toContain('Mode: dry run (no changes)');
    expect(text).toContain(`Store: ${DOMAIN}`);
    expect(text).toContain('create  metaobject definition jeweliette_product_story_section');
    expect(text).toContain('layout:single_line_text_field');
    expect(text).toContain('variants:list.variant_reference');
    expect(text).toContain('create  product metafield jeweliette.story_sections');
    expect(text).toContain('No sections, files or product assignments are created by this script.');
    expect(text).toContain('Dry run: nothing was written.');
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(SECRET);
  });

  it('dry run warns about missing scopes; a write run stops on them before writing', async () => {
    const dry = fakeShop({scopes: ['read_products']});
    expect(await run([], dry.fetchImpl)).toBe(0);
    expect(output()).toContain('lacks the read_metaobject_definitions, write_metaobject_definitions, write_products scope(s)');

    const write = fakeShop({scopes: ['read_products']});
    expect(await run(['--write'], write.fetchImpl)).toBe(1);
    expect(write.mutations).toEqual([]);
  });

  it('write run creates the definition, then the metafield definition pointing at it', async () => {
    const shop = fakeShop();
    expect(await run(['--write'], shop.fetchImpl)).toBe(0);
    expect(shop.mutations.map((m) => m.operation)).toEqual(['StoryDefinitionCreate', 'StoryMetafieldDefinitionCreate']);
    const metafield = shop.mutations[1].variables.definition as {validations: Array<{name: string; value: string}>};
    expect(metafield.validations).toContainEqual({name: 'metaobject_definition_id', value: DEFINITION_ID});
    expect(output()).toContain('created metaobject definition jeweliette_product_story_section');
  });

  it('is safe to rerun: existing matching definitions are kept and nothing is written', async () => {
    const shop = fakeShop({definition: true, metafieldDefinition: true});
    expect(await run(['--write'], shop.fetchImpl)).toBe(0);
    expect(shop.mutations).toEqual([]);
    expect(output()).toContain('Nothing to change.');
  });

  it('stops without writing when an existing definition differs from the model', async () => {
    const shop = fakeShop({definition: {publishable: false}});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(shop.mutations).toEqual([]);
    expect(output()).toContain('has no draft/active status');
  });

  it('writes nothing else when the definition cannot be created', async () => {
    const shop = fakeShop({createErrors: {definition: true}});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(shop.mutations.map((m) => m.operation)).toEqual(['StoryDefinitionCreate']);
    expect(output()).toContain('FAILED  metaobject definition');
    expect(output()).toContain('x: rejected (INVALID)');
  });

  it('defines no update, delete, entry or file mutation', async () => {
    const documents = await import('../../app/graphql/admin/ProductStory');
    const text = Object.values(documents).join('\n');
    expect(text).not.toMatch(/Update|Delete|metaobjectCreate|metafieldsSet|fileCreate|stagedUploads/);
  });
});
