import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {action, loader} from '~/routes/api.support-messages';
import {ADMIN_ENV} from './support/ratings-fakes';
import {
  callAction,
  jsonRequest,
  ORIGIN,
  type JsonRequestInit,
  type RouteContext,
} from './support/ratings-route';

const BODY = {email: 'ana@example.com', message: 'My clasp is broken.'};
const SAVED = {
  data: {
    metaobjectCreate: {
      metaobject: {id: 'gid://shopify/Metaobject/1'},
      userErrors: [],
    },
  },
};
const REJECTED = {
  data: {
    metaobjectCreate: {
      metaobject: null,
      userErrors: [
        {
          field: ['metaobject'],
          code: 'INVALID',
          // Shopify messages can echo the submitted values.
          message: `Bad value ${BODY.email} ${BODY.message}`,
        },
      ],
    },
  },
};

const errorLog = vi.fn();
const adminFetch = vi.fn<typeof fetch>();

beforeEach(() => {
  errorLog.mockReset();
  adminFetch.mockReset();
  adminFetch.mockImplementation(async () => Response.json(SAVED));
  vi.stubGlobal('fetch', adminFetch);
  vi.spyOn(console, 'error').mockImplementation(errorLog);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type SendOptions = JsonRequestInit & {
  env?: Record<string, string>;
  language?: string;
};

function send(
  body: unknown,
  {env = ADMIN_ENV, language = 'EN', ...init}: SendOptions = {},
) {
  const context = {
    env,
    storefront: {i18n: {language, country: 'US'}},
  } as unknown as RouteContext;
  return callAction(
    action as Parameters<typeof callAction>[0],
    jsonRequest(`${ORIGIN}/api/support-messages`, body, init),
    context,
  );
}

describe('POST /api/support-messages', () => {
  it('saves the message with the language to reply in', async () => {
    const response = await send(BODY, {language: 'PT_PT'});

    expect(response.status).toBe(201);
    expect(response.body).toEqual({sent: true});
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(adminFetch).toHaveBeenCalledTimes(1);
    const request = JSON.parse(String(adminFetch.mock.calls[0]![1]?.body)) as {
      variables: unknown;
    };
    expect(request.variables).toEqual({
      metaobject: {
        type: 'support_message',
        fields: [
          {key: 'email', value: 'ana@example.com'},
          {key: 'message', value: 'My clasp is broken.'},
          {key: 'language', value: 'pt-PT'},
        ],
      },
    });
  });

  it.each([
    ['a broken body', '{', 'invalid_json'],
    ['an empty body', '', 'invalid_json'],
    ['a bad email', {...BODY, email: 'ana'}, 'invalid_email'],
    ['an empty message', {...BODY, message: ' '}, 'empty_message'],
    ['a long message', {...BODY, message: 'x'.repeat(1001)}, 'message_too_long'],
    ['an oversized body', {...BODY, padding: 'x'.repeat(20_000)}, 'invalid_payload'],
  ])('rejects %s without calling Shopify', async (_label, body, error) => {
    const response = await send(body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({error});
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it.each([
    ['no Origin', {}],
    ['another site as Origin', {Origin: 'https://evil.example'}],
  ])('rejects a request with %s', async (_label, headers) => {
    const response = await send(BODY, {headers: headers as Record<string, string>});
    expect(response.status).toBe(403);
    expect(response.body).toEqual({error: 'cross_origin'});
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it('only accepts POST', async () => {
    const put = await send(BODY, {method: 'PUT'});
    expect(put.status).toBe(405);
    expect(put.headers.get('Allow')).toBe('POST');
    expect(loader().init?.status).toBe(405);
  });

  it('is unavailable when the Admin API is not configured', async () => {
    const response = await send(BODY, {env: {}});
    expect(response.status).toBe(503);
    expect(response.body).toEqual({error: 'unavailable'});
  });

  it.each([
    ['rejects the fields', async () => Response.json(REJECTED)],
    ['answers with an error', async () => new Response('{}', {status: 500})],
    ['cannot be reached', async () => Promise.reject(new TypeError('network'))],
  ])(
    'neither confirms nor logs personal data when Shopify %s',
    async (_label, reply) => {
      adminFetch.mockImplementation(reply);
      const response = await send(BODY);

      expect(response.status).toBe(503);
      expect(response.body).toEqual({error: 'unavailable'});
      expect(errorLog).toHaveBeenCalled();
      const logs = JSON.stringify(errorLog.mock.calls);
      expect(logs).not.toContain(BODY.email);
      expect(logs).not.toContain(BODY.message);
    },
  );
});
