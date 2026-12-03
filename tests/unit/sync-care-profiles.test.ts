import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import type {CareProfileDraft} from '../../app/lib/care/profile-content';
import {syncCareProfiles} from '../../scripts/sync-care-profiles';
import {CARE_DOMAIN, CARE_ENV, CARE_SECRET, CARE_TOKEN, careDraft, fakeCareShop} from './support/care-fakes';

let dir: string;
let lines: string[];
const output = () => lines.join('\n');

const FALLBACK = careDraft({handle: 'general-care', general_fallback: true, materials: []});
const WATCH = careDraft({handle: 'watch-steel-faux-leather', watch_water_guidance: 'No rating confirmed; keep it dry.'});
const ASSIGNMENTS = {
  assignments: [
    {product: 'ring', profile: 'plated-steel', reason: 'stainless-steel, gold-plated'},
    {product: 'watch', profile: 'watch-steel-faux-leather', reason: 'watch-material'},
  ],
  unassigned: [{product: 'necklace', reason: 'materials unclear'}],
};
const PRODUCTS = [
  {id: 'gid://shopify/Product/1', handle: 'ring', title: 'Ring'},
  {id: 'gid://shopify/Product/2', handle: 'watch', title: 'Watch'},
  {id: 'gid://shopify/Product/3', handle: 'necklace', title: 'Necklace'},
  {id: 'gid://shopify/Product/4', handle: 'bangle', title: 'Bangle'},
];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'care-sync-'));
  mkdirSync(join(dir, 'profiles'));
  lines = [];
  writeContent([careDraft(), FALLBACK, WATCH], ASSIGNMENTS);
});
afterEach(() => {
  rmSync(dir, {recursive: true, force: true});
});

function writeContent(profiles: CareProfileDraft[], assignments: unknown) {
  rmSync(join(dir, 'profiles'), {recursive: true, force: true});
  mkdirSync(join(dir, 'profiles'));
  for (const profile of profiles) writeFileSync(join(dir, 'profiles', `${profile.handle}.json`), JSON.stringify(profile));
  writeFileSync(join(dir, 'assignments.json'), JSON.stringify(assignments));
}

function run(argv: string[], fetchImpl: typeof fetch, env: Record<string, string | undefined> = CARE_ENV) {
  return syncCareProfiles({argv, env, fetchImpl, contentDir: dir, log: (line) => lines.push(line)});
}

describe('syncCareProfiles', () => {
  it('rejects anything but a *.myshopify.com domain before any request', async () => {
    const shop = fakeCareShop({products: PRODUCTS});
    for (const domain of ['mock.shop', 'https://x.myshopify.com', 'shop.example.com', undefined]) {
      expect(await run([], shop.fetchImpl, {...CARE_ENV, PUBLIC_STORE_DOMAIN: domain})).toBe(1);
    }
    expect(shop.calls).toEqual([]);
    expect(output()).toContain('*.myshopify.com');
  });

  it('uses only the CARE_CONTENT credentials, never the ratings or blog ones', async () => {
    const shop = fakeCareShop({products: PRODUCTS});
    const code = await run([], shop.fetchImpl, {
      PUBLIC_STORE_DOMAIN: CARE_DOMAIN,
      PRIVATE_ADMIN_API_CLIENT_ID: 'ratings-id',
      PRIVATE_ADMIN_API_CLIENT_SECRET: 'ratings-secret',
      BLOG_PUBLISHER_CLIENT_ID: 'blog-id',
      BLOG_PUBLISHER_CLIENT_SECRET: 'blog-secret',
    });
    expect(code).toBe(1);
    expect(shop.calls).toEqual([]);
    expect(output()).toContain('Missing environment variables: CARE_CONTENT_CLIENT_ID, CARE_CONTENT_CLIENT_SECRET.');
  });

  it('stops on invalid content before any request', async () => {
    const shop = fakeCareShop();
    writeContent([careDraft({cleaning: ''})], ASSIGNMENTS);
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('plated-steel.json: cleaning is required');
    expect(output()).toContain('assignments.json: assignments[1]: unknown profile watch-steel-faux-leather');

    writeContent([careDraft(), FALLBACK, WATCH], ASSIGNMENTS);
    writeFileSync(join(dir, 'profiles', 'wrong-name.json'), JSON.stringify(careDraft({handle: 'other'})));
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('wrong-name.json: the file name must be <handle>.json');

    writeFileSync(join(dir, 'assignments.json'), '{oops');
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('assignments.json is not valid JSON.');

    rmSync(join(dir, 'profiles'), {recursive: true});
    expect(await run([], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('Cannot read the profiles folder');
    expect(shop.calls).toEqual([]);
  });

  it('dry run: reports the store, scopes and plan, and writes nothing', async () => {
    const shop = fakeCareShop({products: PRODUCTS});
    expect(await run([], shop.fetchImpl)).toBe(0);
    expect(shop.mutations).toEqual([]);
    const text = output();
    expect(text).toContain(`Store: ${CARE_DOMAIN}`);
    expect(text).toContain('Granted scopes: read_metaobject_definitions, read_metaobjects, read_products');
    expect(text).toContain('create    metaobject definition jeweliette_care_profile');
    expect(text).toContain('create    product metafield jeweliette.care_profile');
    expect(text).toContain('create     general-care: Plated stainless steel (approved: false; general fallback)');
    expect(text).toContain('(approved: false; watch water guidance)');
    expect(text).toContain('assign     ring -> plated-steel');
    expect(text).toContain('unassigned necklace: materials unclear');
    expect(text).toContain('not listed bangle (untouched)');
    expect(text).toContain('To create: 2 definition(s), 3 profile(s)');
    expect(text).toContain('Left without a profile: 2 product(s)');
    expect(text).toContain('Dry run: nothing was written.');
    // The token never appears in the output and only travels in the Admin API header.
    expect(text).not.toContain(CARE_TOKEN);
    expect(text).not.toContain(CARE_SECRET);
  });

  it('dry run warns about missing scopes; a write run stops on them', async () => {
    const shop = fakeCareShop({scopes: ['read_products'], products: PRODUCTS});
    expect(await run([], shop.fetchImpl)).toBe(0);
    expect(output()).toContain('so --write would stop');
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(shop.mutations).toEqual([]);
  });

  it('write: creates the model, unapproved profiles and the listed assignments only', async () => {
    const shop = fakeCareShop({products: PRODUCTS});
    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    expect(shop.mutations.map((m) => m.operation)).toEqual([
      'CareDefinitionCreate',
      'CareMetafieldDefinitionCreate',
      'CareProfileCreate',
      'CareProfileCreate',
      'CareProfileCreate',
      'CareAssign',
    ]);
    const metafieldDefinition = shop.mutations[1].variables.definition as {validations: unknown};
    expect(metafieldDefinition.validations).toEqual([{name: 'metaobject_definition_id', value: shop.definitionId}]);
    for (const {variables} of shop.mutations.filter((m) => m.operation === 'CareProfileCreate')) {
      const fields = (variables.metaobject as {fields: Array<{key: string; value: string}>}).fields;
      expect(fields).toContainEqual({key: 'approved', value: 'false'});
    }
    const assigned = (shop.mutations[5].variables.metafields as Array<Record<string, string>>).map(
      ({ownerId, namespace, key, type}) => ({ownerId, namespace, key, type}),
    );
    expect(assigned).toEqual([
      {ownerId: 'gid://shopify/Product/1', namespace: 'jeweliette', key: 'care_profile', type: 'metaobject_reference'},
      {ownerId: 'gid://shopify/Product/2', namespace: 'jeweliette', key: 'care_profile', type: 'metaobject_reference'},
    ]);
    // Each product points at the profile created for it, not just any profile.
    const values = (shop.mutations[5].variables.metafields as Array<{value: string}>).map((m) => m.value);
    expect(values).toEqual([shop.profileIds.get('plated-steel'), shop.profileIds.get('watch-steel-faux-leather')]);
    expect(values).not.toContain(shop.profileIds.get('general-care'));
    expect(output()).toContain('New profiles are unapproved');
  });

  it('sends the access token only in the Admin API header', async () => {
    const shop = fakeCareShop({products: PRODUCTS});
    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    const graphql = shop.calls.filter((call) => call.operation !== 'token');
    expect(graphql.length).toBeGreaterThan(0);
    for (const call of graphql) {
      expect(call.headers['X-Shopify-Access-Token']).toBe(CARE_TOKEN);
      expect(call.url).not.toContain(CARE_TOKEN);
      expect(JSON.stringify(call.variables)).not.toContain(CARE_TOKEN);
    }
    expect(shop.calls.find((call) => call.operation === 'token')?.headers).not.toHaveProperty(
      'X-Shopify-Access-Token',
    );
  });

  it('assigns a product to a profile that already exists in the store', async () => {
    const shop = fakeCareShop({
      definition: true,
      metafieldDefinition: true,
      profiles: ['plated-steel', 'general-care', 'watch-steel-faux-leather'],
      products: PRODUCTS,
    });
    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    expect(shop.mutations.map((m) => m.operation)).toEqual(['CareAssign']);
    const values = (shop.mutations[0].variables.metafields as Array<{value: string}>).map((m) => m.value);
    expect(values).toEqual(['gid://shopify/Metaobject/1', 'gid://shopify/Metaobject/3']);
  });

  it('reads every page of products before planning', async () => {
    const shop = fakeCareShop({products: PRODUCTS, productPageSize: 2});
    expect(await run([], shop.fetchImpl)).toBe(0);

    const pages = shop.calls.filter((call) => call.operation === 'CareProducts');
    expect(pages.map((call) => call.variables.after)).toEqual([null, '2']);
    // necklace and bangle are only on the second page.
    expect(output()).toContain('unassigned necklace: materials unclear');
    expect(output()).toContain('not listed bangle (untouched)');
  });

  it('assigns at most 25 products per metafieldsSet call', async () => {
    const many = Array.from({length: 26}, (_, index) => ({
      id: `gid://shopify/Product/${index + 1}`,
      handle: `ring-${index + 1}`,
      title: `Ring ${index + 1}`,
    }));
    writeContent([careDraft(), FALLBACK], {
      assignments: many.map(({handle}) => ({product: handle, profile: 'plated-steel', reason: 'materials'})),
      unassigned: [],
    });
    const shop = fakeCareShop({products: many});
    expect(await run(['--write'], shop.fetchImpl)).toBe(0);

    const batches = shop.mutations
      .filter((m) => m.operation === 'CareAssign')
      .map((m) => (m.variables.metafields as unknown[]).length);
    expect(batches).toEqual([25, 1]);
  });

  it('is idempotent: an existing model, profiles and assignments are kept untouched', async () => {
    const shop = fakeCareShop({
      definition: true,
      metafieldDefinition: true,
      profiles: ['plated-steel', 'general-care', 'watch-steel-faux-leather'],
      products: [
        {...PRODUCTS[0], care: {value: 'gid://shopify/Metaobject/1', handle: 'plated-steel'}},
        // Assigned by the merchant to something else: never overwritten.
        {...PRODUCTS[1], care: {value: 'gid://shopify/Metaobject/999', handle: 'merchant-choice'}},
        PRODUCTS[2],
      ],
    });
    expect(await run(['--write'], shop.fetchImpl)).toBe(0);
    expect(shop.mutations).toEqual([]);
    expect(output()).toContain('exists     plated-steel (kept as is, approval unchanged)');
    expect(output()).toContain('assigned   ring -> plated-steel (unchanged)');
    expect(output()).toContain('conflict   watch: has merchant-choice');
    expect(output()).toContain('Nothing to change.');
  });

  it('stops without writing when existing definitions differ from the model', async () => {
    const shop = fakeCareShop({definition: {storefront: 'NONE'}, products: PRODUCTS});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(shop.mutations).toEqual([]);
    expect(output()).toContain('Existing definitions do not match the care model; nothing was changed');
  });

  it('stops when assignments.json names a product the store does not have', async () => {
    const shop = fakeCareShop({products: PRODUCTS.slice(1)});
    expect(await run(['--write'], shop.fetchImpl)).toBe(1);
    expect(shop.mutations).toEqual([]);
    expect(output()).toContain('lists products the store does not have: ring');
  });

  it('stops after a failed definition and reports failed profiles and assignments', async () => {
    const definitionFails = fakeCareShop({products: PRODUCTS, createErrors: {definition: true}});
    expect(await run(['--write'], definitionFails.fetchImpl)).toBe(1);
    expect(definitionFails.mutations.map((m) => m.operation)).toEqual(['CareDefinitionCreate']);
    expect(output()).toContain('FAILED  metaobject definition jeweliette_care_profile');

    lines = [];
    const metafieldFails = fakeCareShop({products: PRODUCTS, createErrors: {metafieldDefinition: true}});
    expect(await run(['--write'], metafieldFails.fetchImpl)).toBe(1);
    expect(metafieldFails.mutations.map((m) => m.operation)).toEqual(['CareDefinitionCreate', 'CareMetafieldDefinitionCreate']);

    lines = [];
    const profileFails = fakeCareShop({products: PRODUCTS, createErrors: {profile: true}});
    expect(await run(['--write'], profileFails.fetchImpl)).toBe(1);
    expect(profileFails.mutations.filter((m) => m.operation === 'CareAssign')).toEqual([]);
    expect(output()).toContain('skipped ring: profile plated-steel does not exist');

    lines = [];
    const assignFails = fakeCareShop({products: PRODUCTS, createErrors: {assign: true}});
    expect(await run(['--write'], assignFails.fetchImpl)).toBe(1);
    expect(output()).toContain('FAILED  assign ring, watch');
    expect(output()).toContain('x: rejected (INVALID)');
  });

  it('rejects unknown arguments', async () => {
    const shop = fakeCareShop();
    expect(await run(['--force'], shop.fetchImpl)).toBe(1);
    expect(output()).toContain('unknown argument: --force');
    expect(shop.calls).toEqual([]);
  });
});
