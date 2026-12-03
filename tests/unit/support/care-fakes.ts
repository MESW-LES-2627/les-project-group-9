import {ADMIN_API_VERSION} from '../../../app/lib/admin-api-version';
import {CARE_FIELD_DEFINITIONS, type CareProfileDraft} from '../../../app/lib/care/profile-content';

export const CARE_DOMAIN = 'jeweliette-test.myshopify.com';
export const CARE_SECRET = 'care-client-secret-value';
export const CARE_TOKEN = 'shpat_care_secret_token';
export const CARE_ENV = {
  PUBLIC_STORE_DOMAIN: CARE_DOMAIN,
  CARE_CONTENT_CLIENT_ID: 'care-client-id',
  CARE_CONTENT_CLIENT_SECRET: CARE_SECRET,
};
export const ALL_CARE_SCOPES = [
  'read_metaobject_definitions',
  'write_metaobject_definitions',
  'read_metaobjects',
  'write_metaobjects',
  'read_products',
  'write_products',
];

/** A valid, non-fallback local profile. */
export function careDraft(overrides: Partial<CareProfileDraft> = {}): CareProfileDraft {
  return {
    handle: 'plated-steel',
    title: 'Plated stainless steel',
    materials: ['Stainless steel', 'Gold-plated finish'],
    usage_precautions: 'Remove before swimming.',
    cleaning: 'Wipe with a soft, dry cloth.',
    drying: 'Pat dry.',
    storage: 'Store in a dry pouch.',
    long_term_maintenance: 'Check the clasp.',
    watch_water_guidance: null,
    general_fallback: false,
    review_notes: {
      source_data: ['ring: jewelry-material = stainless-steel, gold-plated. Not manufacturer-verified.'],
      reviewer_checks: ['Check with the manufacturer.'],
    },
    ...overrides,
  };
}

type Product = {id: string; handle: string; title: string; care?: {value: string; handle?: string; type?: string}};

export type FakeCareShop = {
  scopes?: string[];
  definition?: boolean | {storefront?: string; fields?: Array<{key: string; type: string}>};
  metafieldDefinition?: boolean;
  profiles?: string[];
  products?: Product[];
  /** Products per CareProducts page; all on one page when unset. */
  productPageSize?: number;
  createErrors?: Partial<Record<'definition' | 'metafieldDefinition' | 'profile' | 'assign', boolean>>;
};

const DEFINITION_ID = 'gid://shopify/MetaobjectDefinition/77';

/** A fake Shopify (token endpoint and Admin GraphQL) for the care script that records every call. */
export function fakeCareShop(shop: FakeCareShop = {}) {
  const calls: Array<{url: string; operation: string; variables: Record<string, unknown>; headers: Record<string, string>}> = [];
  const mutations: Array<{operation: string; variables: Record<string, unknown>}> = [];
  const profiles = new Map((shop.profiles ?? []).map((handle, index) => [handle, `gid://shopify/Metaobject/${index + 1}`]));
  const error = [{field: ['x'], message: 'rejected', code: 'INVALID'}];

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? init.body : '';
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (url === `https://${CARE_DOMAIN}/admin/oauth/access_token`) {
      calls.push({url, operation: 'token', variables: {}, headers});
      return Response.json({access_token: CARE_TOKEN, expires_in: 86399});
    }
    if (url !== `https://${CARE_DOMAIN}/admin/api/${ADMIN_API_VERSION}/graphql.json`) {
      return new Response('unexpected request', {status: 500});
    }
    const {query, variables} = JSON.parse(body) as {query: string; variables: Record<string, unknown>};
    const operation = /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? '';
    calls.push({url, operation, variables, headers});
    if (query.trim().startsWith('mutation')) mutations.push({operation, variables});

    const data = (() => {
      switch (operation) {
        case 'AppScopes':
          return {currentAppInstallation: {accessScopes: (shop.scopes ?? ALL_CARE_SCOPES).map((handle) => ({handle}))}};
        case 'CareDefinition': {
          if (!shop.definition) return {metaobjectDefinitionByType: null};
          const custom = typeof shop.definition === 'object' ? shop.definition : {};
          return {
            metaobjectDefinitionByType: {
              id: DEFINITION_ID,
              type: 'jeweliette_care_profile',
              access: {storefront: custom.storefront ?? 'PUBLIC_READ'},
              fieldDefinitions: (custom.fields ?? CARE_FIELD_DEFINITIONS).map(({key, type}) => ({key, type: {name: type}})),
            },
          };
        }
        case 'CareMetafieldDefinition':
          return {
            metafieldDefinitions: {
              nodes: shop.metafieldDefinition
                ? [
                    {
                      id: 'gid://shopify/MetafieldDefinition/9',
                      namespace: 'jeweliette',
                      key: 'care_profile',
                      type: {name: 'metaobject_reference'},
                      access: {storefront: 'PUBLIC_READ'},
                      validations: [{name: 'metaobject_definition_id', value: DEFINITION_ID}],
                    },
                  ]
                : [],
            },
          };
        case 'CareProfileByHandle': {
          const {handle} = variables.handle as {handle: string};
          const id = profiles.get(handle);
          return {metaobjectByHandle: id ? {id, handle, type: 'jeweliette_care_profile'} : null};
        }
        case 'CareProducts': {
          const all = shop.products ?? [];
          // The cursor is the index of the page's first product.
          const start = typeof variables.after === 'string' ? Number(variables.after) : 0;
          const end = shop.productPageSize ? start + shop.productPageSize : all.length;
          return {
            products: {
              nodes: all.slice(start, end).map((product) => ({
                id: product.id,
                handle: product.handle,
                title: product.title,
                careProfile: product.care
                  ? {value: product.care.value, reference: product.care.handle ? {handle: product.care.handle, type: product.care.type ?? 'jeweliette_care_profile'} : null}
                  : null,
              })),
              pageInfo: end < all.length ? {hasNextPage: true, endCursor: String(end)} : {hasNextPage: false, endCursor: null},
            },
          };
        }
        case 'CareDefinitionCreate':
          return {
            metaobjectDefinitionCreate: shop.createErrors?.definition
              ? {metaobjectDefinition: null, userErrors: error}
              : {metaobjectDefinition: {id: DEFINITION_ID, type: 'jeweliette_care_profile'}, userErrors: []},
          };
        case 'CareMetafieldDefinitionCreate':
          return {
            metafieldDefinitionCreate: shop.createErrors?.metafieldDefinition
              ? {createdDefinition: null, userErrors: error}
              : {createdDefinition: {id: 'gid://shopify/MetafieldDefinition/9', namespace: 'jeweliette', key: 'care_profile'}, userErrors: []},
          };
        case 'CareProfileCreate': {
          if (shop.createErrors?.profile) return {metaobjectCreate: {metaobject: null, userErrors: error}};
          const {handle} = variables.metaobject as {handle: string};
          const id = `gid://shopify/Metaobject/${100 + profiles.size}`;
          profiles.set(handle, id);
          return {metaobjectCreate: {metaobject: {id, handle}, userErrors: []}};
        }
        case 'CareAssign':
          return {
            metafieldsSet: shop.createErrors?.assign
              ? {metafields: [], userErrors: error}
              : {metafields: variables.metafields, userErrors: []},
          };
        default:
          return null;
      }
    })();
    return data ? Response.json({data}) : Response.json({errors: [{message: `unknown operation ${operation}`}]});
  }) as typeof fetch;

  /** Profile ids by handle, including the ones created during the run. */
  return {fetchImpl, calls, mutations, definitionId: DEFINITION_ID, profileIds: profiles};
}
