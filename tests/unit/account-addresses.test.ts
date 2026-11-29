import {describe, expect, it, vi} from 'vitest';
import {action, loader, meta} from '../../app/routes/account.addresses';
import {createTranslator} from '~/lib/i18n';

type ActionArgs = Parameters<typeof action>[0];
type LoaderArgs = Parameters<typeof loader>[0];
type MetaArgs = Parameters<typeof meta>[0];

const t = createTranslator('en');
const ADDRESS_ID = 'gid://shopify/CustomerAddress/7';

type MutateResult = {data?: unknown; errors?: Array<{message: string}>};

function customerAccount({
  loggedIn = true,
  mutate = vi.fn<(...args: unknown[]) => Promise<MutateResult>>(),
}: {
  loggedIn?: boolean;
  mutate?: ReturnType<typeof vi.fn<(...args: unknown[]) => Promise<MutateResult>>>;
} = {}) {
  return {
    i18n: {language: 'EN', country: 'US'},
    isLoggedIn: vi.fn().mockResolvedValue(loggedIn),
    handleAuthStatus: vi.fn().mockResolvedValue(undefined),
    mutate,
  };
}

function form(fields: Record<string, string>) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return body;
}

async function run(
  method: string,
  fields: Record<string, string>,
  account = customerAccount(),
) {
  const request = new Request('http://localhost/account/addresses', {
    method: 'POST',
    body: form(fields),
  });
  // The action switches on request.method; Request only allows a body on
  // some methods, so the method is overridden after construction.
  Object.defineProperty(request, 'method', {value: method});
  const result = await action({
    request,
    context: {customerAccount: account},
    params: {},
  } as unknown as ActionArgs);
  return unwrap(result);
}

function unwrap(result: unknown): {status: number; body: Record<string, unknown>} {
  if (result && typeof result === 'object' && 'type' in result && 'data' in result) {
    const wrapped = result as unknown as {data: Record<string, unknown>; init: {status?: number} | null};
    return {status: wrapped.init?.status ?? 200, body: wrapped.data};
  }
  return {status: 200, body: result as Record<string, unknown>};
}

const FIELDS = {
  addressId: ADDRESS_ID,
  firstName: 'Ana',
  lastName: 'Silva',
  address1: 'Rua 1',
  city: 'Porto',
  zoneCode: 'PT-13',
  zip: '4000-001',
  territoryCode: 'PT',
};

describe('account addresses loader and meta', () => {
  it('checks the login status before rendering', async () => {
    const account = customerAccount();
    const result = await loader({context: {customerAccount: account}} as unknown as LoaderArgs);
    expect(result).toEqual({});
    expect(account.handleAuthStatus).toHaveBeenCalledOnce();
  });

  it('builds a translated page title', () => {
    const [entry] = meta({matches: []} as unknown as MetaArgs);
    expect(entry).toEqual({title: `${t('account.addresses')} | Jeweliette`});
  });
});

describe('account addresses action', () => {
  it('rejects a request without an address id', async () => {
    const {status, body} = await run('POST', {firstName: 'Ana'});
    expect(status).toBe(400);
    expect(body.error).toBe(t('address.error.missingId'));
  });

  it('returns 401 when the customer is logged out', async () => {
    const account = customerAccount({loggedIn: false});
    const {status, body} = await run('POST', FIELDS, account);
    expect(status).toBe(401);
    expect(body.error).toEqual({[ADDRESS_ID]: t('account.error.unauthorized')});
    expect(account.mutate).not.toHaveBeenCalled();
  });

  it('returns 405 for an unsupported method', async () => {
    const {status, body} = await run('PATCH', FIELDS);
    expect(status).toBe(405);
    expect(body.error).toEqual({[ADDRESS_ID]: t('account.error.method')});
  });

  describe('POST (create)', () => {
    it('sends only the submitted address fields and the default flag', async () => {
      const created = {id: 'gid://shopify/CustomerAddress/8'};
      const account = customerAccount();
      account.mutate.mockResolvedValue({
        data: {customerAddressCreate: {customerAddress: created, userErrors: []}},
      });

      const {status, body} = await run('POST', {...FIELDS, defaultAddress: 'on'}, account);

      expect(status).toBe(200);
      expect(body).toEqual({error: null, createdAddress: created, defaultAddress: true});
      const [, options] = account.mutate.mock.calls[0] as [unknown, {variables: Record<string, unknown>}];
      expect(options.variables).toEqual({
        address: {
          firstName: 'Ana',
          lastName: 'Silva',
          address1: 'Rua 1',
          city: 'Porto',
          zoneCode: 'PT-13',
          zip: '4000-001',
          territoryCode: 'PT',
        },
        defaultAddress: true,
        language: 'EN',
      });
    });

    it.each([
      ['a GraphQL error', {errors: [{message: 'Boom'}]}, 'Boom'],
      [
        'a user error',
        {data: {customerAddressCreate: {customerAddress: null, userErrors: [{message: 'Bad zip'}]}}},
        'Bad zip',
      ],
      ['no created address', {data: {customerAddressCreate: {customerAddress: null, userErrors: []}}}, t('address.error.create')],
    ])('returns 400 for %s', async (_label, reply, message) => {
      const account = customerAccount();
      account.mutate.mockResolvedValue(reply);
      const {status, body} = await run('POST', FIELDS, account);
      expect(status).toBe(400);
      expect(body.error).toEqual({[ADDRESS_ID]: message});
    });

    it('passes a non-Error rejection through unchanged', async () => {
      const account = customerAccount();
      account.mutate.mockRejectedValue('offline');
      const {status, body} = await run('POST', FIELDS, account);
      expect(status).toBe(400);
      expect(body.error).toEqual({[ADDRESS_ID]: 'offline'});
    });
  });

  describe('PUT (update)', () => {
    it('updates the decoded address id and echoes the address', async () => {
      const account = customerAccount();
      account.mutate.mockResolvedValue({
        data: {customerAddressUpdate: {customerAddress: {id: ADDRESS_ID}, userErrors: []}},
      });

      const {status, body} = await run(
        'PUT',
        {...FIELDS, addressId: encodeURIComponent(ADDRESS_ID)},
        account,
      );

      expect(status).toBe(200);
      expect(body).toMatchObject({error: null, defaultAddress: false});
      expect(body.updatedAddress).toMatchObject({city: 'Porto'});
      const [, options] = account.mutate.mock.calls[0] as [unknown, {variables: Record<string, unknown>}];
      expect(options.variables.addressId).toBe(ADDRESS_ID);
    });

    it.each([
      ['a GraphQL error', {errors: [{message: 'Boom'}]}, 'Boom'],
      [
        'a user error',
        {data: {customerAddressUpdate: {customerAddress: null, userErrors: [{message: 'Bad city'}]}}},
        'Bad city',
      ],
      ['no updated address', {data: {customerAddressUpdate: {customerAddress: null, userErrors: []}}}, t('address.error.update')],
    ])('returns 400 for %s', async (_label, reply, message) => {
      const account = customerAccount();
      account.mutate.mockResolvedValue(reply);
      const {status, body} = await run('PUT', FIELDS, account);
      expect(status).toBe(400);
      expect(body.error).toEqual({[ADDRESS_ID]: message});
    });

    it('passes a non-Error rejection through unchanged', async () => {
      const account = customerAccount();
      account.mutate.mockRejectedValue(42);
      const {body} = await run('PUT', FIELDS, account);
      expect(body.error).toEqual({[ADDRESS_ID]: 42});
    });
  });

  describe('DELETE', () => {
    it('deletes the address', async () => {
      const account = customerAccount();
      account.mutate.mockResolvedValue({
        data: {customerAddressDelete: {deletedAddressId: ADDRESS_ID, userErrors: []}},
      });
      const {status, body} = await run('DELETE', {addressId: ADDRESS_ID}, account);
      expect(status).toBe(200);
      expect(body).toEqual({error: null, deletedAddress: ADDRESS_ID});
    });

    it.each([
      ['a GraphQL error', {errors: [{message: 'Boom'}]}, 'Boom'],
      [
        'a user error',
        {data: {customerAddressDelete: {deletedAddressId: null, userErrors: [{message: 'Locked'}]}}},
        'Locked',
      ],
      ['no deleted id', {data: {customerAddressDelete: {deletedAddressId: null, userErrors: []}}}, t('address.error.delete')],
    ])('returns 400 for %s', async (_label, reply, message) => {
      const account = customerAccount();
      account.mutate.mockResolvedValue(reply);
      const {status, body} = await run('DELETE', {addressId: ADDRESS_ID}, account);
      expect(status).toBe(400);
      expect(body.error).toEqual({[ADDRESS_ID]: message});
    });

    it('passes a non-Error rejection through unchanged', async () => {
      const account = customerAccount();
      account.mutate.mockRejectedValue(null);
      const {body} = await run('DELETE', {addressId: ADDRESS_ID}, account);
      expect(body.error).toEqual({[ADDRESS_ID]: null});
    });
  });

  it('wraps a non-Error thrown before the switch', async () => {
    const account = customerAccount();
    account.isLoggedIn.mockRejectedValue('session lost');
    const {status, body} = await run('POST', FIELDS, account);
    expect(status).toBe(400);
    expect(body.error).toBe('session lost');
  });
});
