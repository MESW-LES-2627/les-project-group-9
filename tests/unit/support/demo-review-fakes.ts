import {ADMIN_API_VERSION} from '../../../app/lib/admin-api-version';

export const DEMO_STORE = 'jeweliette-test.myshopify.com';
export const DEMO_ENV = {
  PUBLIC_STORE_DOMAIN: DEMO_STORE,
  PUBLIC_STOREFRONT_API_TOKEN: 'public-token',
  PRIVATE_ADMIN_API_CLIENT_ID: 'ratings-client-id',
  PRIVATE_ADMIN_API_CLIENT_SECRET: 'ratings-secret-value',
};

const BASE_FIELDS = [
  ['customer_id', 'single_line_text_field'],
  ['order_id', 'single_line_text_field'],
  ['product_id', 'single_line_text_field'],
  ['rating', 'number_integer'],
];

type StoredRecord = {
  id: string;
  type: string;
  handle: string;
  updatedAt: string;
  capabilities?: {publishable: {status: string}};
  fields: Array<{key: string; value: string}>;
};

type Failure = {
  /** Operation name, e.g. `DemoRecordCreate`. */
  operation: string;
  /** Fails from this call on, counted from 1. */
  from?: number;
  /** How many calls fail; all the later ones when unset. */
  times?: number;
  kind: 'network' | 'http' | 'throttled' | 'userErrors' | 'rename';
};

export type FakeDemoShop = {
  scopes?: string[];
  /** Type of `submitted_at`; `null` when the definition lacks it. */
  dateField?: string | null;
  products?: Record<string, string>;
  failure?: Failure;
  /** The definition update also changes another field (must be noticed). */
  updateSideEffect?: boolean;
};

/**
 * A fake Shopify for the demo review scripts: token, Admin and Storefront
 * endpoints in memory. It records every call; any other URL is an error.
 */
export function fakeDemoShop(shop: FakeDemoShop = {}) {
  const records = new Map<string, StoredRecord>();
  const mutations: Array<{operation: string; variables: Record<string, unknown>}> = [];
  const urls: string[] = [];
  const calls = new Map<string, number>();
  let nextId = 1;
  let fields = [
    ...BASE_FIELDS,
    ['comment', 'multi_line_text_field'],
    ...(shop.dateField ? [['submitted_at', shop.dateField]] : []),
  ].map(([key, type]) => ({key, required: false, type: {name: type}}));

  const key = (type: string, handle: string) => `${type}/${handle}`;

  /** Stores a record directly, as if it had been there before. */
  function put(type: string, handle: string, values: Record<string, string>, status = 'ACTIVE') {
    const record: StoredRecord = {
      id: `gid://shopify/Metaobject/${nextId++}`,
      type,
      handle,
      updatedAt: '2026-12-16T10:00:00Z',
      fields: Object.entries(values).map(([name, value]) => ({key: name, value})),
      ...(type === 'product_review_comment' ? {capabilities: {publishable: {status}}} : {}),
    };
    records.set(key(type, handle), record);
    return record;
  }

  function answer(operation: string, query: string, variables: Record<string, unknown>, failing: Failure | null) {
    switch (operation) {
      case 'DemoReviewProduct': {
        const id = (shop.products ?? {})[String(variables.handle)];
        return {product: id ? {id} : null};
      }
      case 'ReviewDefinition':
        return {
          metaobjectDefinitionByType: {
            id: 'gid://shopify/MetaobjectDefinition/5',
            type: variables.type,
            access: {admin: 'PUBLIC_READ_WRITE', storefront: 'NONE'},
            capabilities: {publishable: {enabled: variables.type === 'product_review_comment'}},
            fieldDefinitions: variables.type === 'product_review_comment' ? fields : fields.slice(0, 4),
          },
        };
      case 'ReviewDefinitionUpdate': {
        if (failing?.kind === 'userErrors') return {metaobjectDefinitionUpdate: {metaobjectDefinition: null, userErrors: [{message: 'rejected'}]}};
        const [change] = (variables.definition as {fieldDefinitions: Array<{create?: {key: string; type: string}; delete?: {key: string}}>}).fieldDefinitions;
        if (change.create) fields = [...fields, {key: change.create.key, required: false, type: {name: change.create.type}}];
        if (change.delete) fields = fields.filter((field) => field.key !== change.delete?.key);
        if (shop.updateSideEffect) fields = fields.filter((field) => field.key !== 'rating');
        return {metaobjectDefinitionUpdate: {metaobjectDefinition: {id: variables.id}, userErrors: []}};
      }
      case 'ReviewDates':
        return {
          metaobjects: {
            nodes: [...records.values()]
              .filter((record) => record.type === variables.type)
              .map((record) => ({submittedAt: record.fields.find((field) => field.key === 'submitted_at') ?? null})),
            pageInfo: {hasNextPage: false, endCursor: null},
          },
        };
      case 'ProductRatings': {
        const product = /"(gid:[^"]+)"/.exec(String(variables.query))?.[1];
        const value = (record: StoredRecord, name: string) => record.fields.find((field) => field.key === name)?.value;
        return {
          metaobjects: {
            nodes: [...records.values()]
              .filter((record) => record.type === 'product_rating' && value(record, 'product_id') === product)
              .map((record) => ({productId: {value: product}, rating: {value: value(record, 'rating')}})),
            pageInfo: {hasNextPage: false, endCursor: null},
          },
        };
      }
      case 'RatingsByHandle':
      case 'ReviewCommentsByHandle':
        return Object.fromEntries(
          Object.entries(variables).map(([name, value]) => {
            const {type, handle} = value as {type: string; handle: string};
            return [`r${name.slice(1)}`, records.get(key(type, handle)) ?? null];
          }),
        );
      case 'DemoRecordCreate': {
        if (failing?.kind === 'userErrors') return {metaobjectCreate: {metaobject: null, userErrors: [{field: ['handle'], message: 'taken', code: 'TAKEN'}]}};
        const input = variables.metaobject as {
          type: string;
          handle: string;
          fields: Array<{key: string; value: string}>;
          capabilities?: {publishable: {status: string}};
        };
        const handle = failing?.kind === 'rename' ? `${input.handle}-1` : input.handle;
        const record = put(
          input.type,
          handle,
          Object.fromEntries(input.fields.map((field) => [field.key, field.value])),
          input.capabilities?.publishable.status ?? 'DRAFT',
        );
        return {metaobjectCreate: {metaobject: {id: record.id, handle}, userErrors: []}};
      }
      case 'DemoRecordDelete': {
        if (failing?.kind === 'userErrors') return {metaobjectDelete: {deletedId: null, userErrors: [{message: 'no'}]}};
        for (const [name, record] of records) if (record.id === variables.id) records.delete(name);
        return {metaobjectDelete: {deletedId: variables.id, userErrors: []}};
      }
      default:
        throw new Error(`Unexpected operation ${operation}: ${query}`);
    }
  }

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    urls.push(url);
    if (url === `https://${DEMO_STORE}/admin/oauth/access_token`) {
      return Response.json({access_token: 'shpat_demo_secret_token', expires_in: 86399});
    }
    const admin = `https://${DEMO_STORE}/admin/api/${ADMIN_API_VERSION}/graphql.json`;
    const storefront = `https://${DEMO_STORE}/api/${ADMIN_API_VERSION}/graphql.json`;
    if (url !== admin && url !== storefront) throw new Error(`Unexpected request to ${url}`);

    const {query, variables} = JSON.parse(String(init?.body)) as {query: string; variables: Record<string, unknown>};
    const operation = /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? '';
    if (operation === 'AppScopes') {
      const scopes = shop.scopes ?? ['read_metaobject_definitions', 'read_metaobjects', 'write_metaobjects'];
      return Response.json({data: {currentAppInstallation: {accessScopes: scopes.map((handle) => ({handle}))}}});
    }
    if (query.trim().startsWith('mutation')) mutations.push({operation, variables});

    const call = (calls.get(operation) ?? 0) + 1;
    calls.set(operation, call);
    const {failure} = shop;
    const from = failure?.from ?? 1;
    const failing =
      failure?.operation === operation && call >= from && call < from + (failure.times ?? Infinity) ? failure : null;
    if (failing?.kind === 'network') throw new TypeError('fetch failed');
    if (failing?.kind === 'http') return new Response('upstream', {status: 502});
    if (failing?.kind === 'throttled') {
      return Response.json({errors: [{message: 'Throttled', extensions: {code: 'THROTTLED'}}]});
    }
    return Response.json({data: answer(operation, query, variables, failing)});
  }) as typeof fetch;

  return {
    fetchImpl,
    records,
    mutations,
    urls,
    put,
    /** Removes the failure, for a second run. */
    heal() {
      shop.failure = undefined;
    },
    fieldKeys: () => fields.map((field) => field.key),
  };
}
