import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {ActionFunctionArgs, LoaderFunctionArgs} from 'react-router';
import {action, loader} from '~/routes/feedback';
import {FEEDBACK_FIELD, FEEDBACK_SENDS_PER_WINDOW} from '~/lib/feedback/feedback';
import {AppSession} from '~/lib/session';
import {ADMIN_ENV} from './support/ratings-fakes';
import {ORIGIN} from './support/ratings-route';

/**
 * The real `/feedback` action and loader (US-063) with a real signed cookie
 * session and a fake Admin API (`fetch` stub). Nothing reaches Shopify.
 */

const SECRET = 'feedback-test-secret';
const MESSAGE = 'The size guide was hard to find.';
const EMAIL = 'ana@example.com';
const SAVED = {
  data: {
    metaobjectCreate: {
      metaobject: {id: 'gid://shopify/Metaobject/7'},
      userErrors: [],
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

type PostOptions = {
  fields?: Record<string, string>;
  body?: string;
  method?: string;
  headers?: Record<string, string>;
  cookie?: string;
  env?: Record<string, string>;
  language?: string;
};

type Outcome = {
  status: number;
  headers: Headers;
  body: Record<string, unknown> | null;
  cookie: string;
};

async function sessionFor(cookie: string) {
  return AppSession.init(
    new Request(`${ORIGIN}/feedback`, {headers: cookie ? {Cookie: cookie} : {}}),
    [SECRET],
  );
}

/** The cookie the worker would send back (server.ts → finalizeResponse). */
async function nextCookie(session: AppSession, previous: string) {
  if (!session.isPending) return previous;
  return (await session.commit()).split(';')[0]!;
}

async function post({
  fields = {[FEEDBACK_FIELD.message]: MESSAGE, [FEEDBACK_FIELD.email]: ''},
  body,
  method = 'POST',
  headers = {Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded'},
  cookie = '',
  env = ADMIN_ENV,
  language = 'EN',
}: PostOptions = {}): Promise<Outcome> {
  const session = await sessionFor(cookie);
  const request = new Request(`${ORIGIN}/feedback`, {
    method,
    headers,
    body: method === 'GET' ? undefined : (body ?? new URLSearchParams(fields).toString()),
  });
  const context = {
    env,
    session,
    storefront: {i18n: {language, country: 'US'}},
  } as unknown as ActionFunctionArgs['context'];
  const result = (await action({request, context, params: {}} as ActionFunctionArgs)) as
    | Response
    | {data: Record<string, unknown>; init: ResponseInit | null};

  const next = await nextCookie(session, cookie);
  if (result instanceof Response) {
    return {status: result.status, headers: result.headers, body: null, cookie: next};
  }
  return {
    status: result.init?.status ?? 200,
    headers: new Headers(result.init?.headers),
    body: result.data,
    cookie: next,
  };
}

async function load(cookie: string) {
  const session = await sessionFor(cookie);
  const context = {session} as unknown as LoaderFunctionArgs['context'];
  const result = (await loader({
    request: new Request(`${ORIGIN}/feedback`),
    context,
    params: {},
  } as LoaderFunctionArgs)) as {data: {sent: boolean}; init: ResponseInit | null};
  return {
    sent: result.data.sent,
    headers: new Headers(result.init?.headers),
    cookie: await nextCookie(session, cookie),
  };
}

/** A neutral handle: the prefix and a random lower-case UUID, nothing else. */
const HANDLE = /^feedback-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function savedVariables(call = 0) {
  return (
    JSON.parse(String(adminFetch.mock.calls[call]![1]?.body)) as {
      variables: {
        metaobject: {type: string; handle: string; fields: Array<{key: string; value: string}>};
      };
    }
  ).variables.metaobject;
}

const TAKEN = {
  data: {
    metaobjectCreate: {
      metaobject: null,
      userErrors: [{field: ['metaobject', 'handle'], code: 'TAKEN', message: 'Handle has already been taken'}],
    },
  },
};

describe('POST /feedback', () => {
  it('saves the feedback for the team and confirms it once (AC1)', async () => {
    vi.useFakeTimers({now: new Date('2026-12-18T10:30:00.000Z'), toFake: ['Date']});
    try {
      const sent = await post({language: 'PT_PT'});

      expect(sent.status).toBe(303);
      expect(sent.headers.get('Location')).toBe('/feedback');
      expect(sent.headers.get('Cache-Control')).toBe('no-store');
      expect(adminFetch).toHaveBeenCalledTimes(1);
      expect(savedVariables()).toEqual({
        type: 'store_feedback',
        handle: expect.stringMatching(HANDLE),
        fields: [
          {key: 'message', value: MESSAGE},
          {key: 'language', value: 'pt'},
          {key: 'submitted_at', value: '2026-12-18T10:30:00.000Z'},
          {key: 'status', value: 'new'},
        ],
      });

      const first = await load(sent.cookie);
      expect(first.sent).toBe(true);
      expect(first.headers.get('Cache-Control')).toBe('no-store');
      // A reload shows the form again and cannot resend anything.
      expect((await load(first.cookie)).sent).toBe(false);
      expect(adminFetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stores the optional email, trimmed, after the message', async () => {
    await post({
      fields: {[FEEDBACK_FIELD.message]: ` ${MESSAGE} `, [FEEDBACK_FIELD.email]: ` ${EMAIL} `},
    });
    expect(savedVariables().fields.slice(0, 2)).toEqual([
      {key: 'message', value: MESSAGE},
      {key: 'email', value: EMAIL},
    ]);
  });

  it.each([
    ['empty', ''],
    ['whitespace-only', ' \r\n\t '],
  ])('does not send an %s message and keeps the text (AC2)', async (_label, message) => {
    const result = await post({
      fields: {[FEEDBACK_FIELD.message]: message, [FEEDBACK_FIELD.email]: EMAIL},
    });
    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error: 'empty_message',
      values: {message, email: EMAIL},
    });
    expect(adminFetch).not.toHaveBeenCalled();
    expect((await load(result.cookie)).sent).toBe(false);
  });

  it.each([
    ['a form without the message field', {[FEEDBACK_FIELD.email]: ''}, 'invalid_payload'],
    ['a long message', {[FEEDBACK_FIELD.message]: 'x'.repeat(1001)}, 'message_too_long'],
    ['a bad email', {[FEEDBACK_FIELD.message]: MESSAGE, [FEEDBACK_FIELD.email]: 'ana'}, 'invalid_email'],
  ])('rejects %s without calling Shopify', async (_label, fields, error) => {
    const result = await post({fields});
    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({error});
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it('rejects a body over 16 KB and anything that is not a URL-encoded form', async () => {
    const big = await post({
      fields: {[FEEDBACK_FIELD.message]: MESSAGE, padding: 'x'.repeat(17_000)},
    });
    expect(big.status).toBe(400);
    expect(big.body).toMatchObject({error: 'invalid_payload'});

    const json = await post({
      body: JSON.stringify({message: MESSAGE}),
      headers: {Origin: ORIGIN, 'Content-Type': 'application/json'},
    });
    expect(json.status).toBe(400);
    expect(json.body).toMatchObject({error: 'invalid_payload'});
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it.each([
    ['no Origin', {'Content-Type': 'application/x-www-form-urlencoded'}],
    [
      'another site',
      {
        Origin: 'https://evil.example',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    ],
    [
      'a cross-site fetch',
      {
        'Sec-Fetch-Site': 'cross-site',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    ],
  ])('rejects a request from %s', async (_label, headers) => {
    const result = await post({headers});
    expect(result.status).toBe(403);
    expect(result.body).toMatchObject({error: 'cross_origin'});
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it('only accepts POST', async () => {
    const result = await post({method: 'PUT'});
    expect(result.status).toBe(405);
    expect(result.headers.get('Allow')).toBe('POST');
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it('answers a filled honeypot like a success and saves nothing', async () => {
    const result = await post({
      fields: {[FEEDBACK_FIELD.message]: MESSAGE, [FEEDBACK_FIELD.honeypot]: 'http://spam.example'},
    });
    expect(result.status).toBe(303);
    expect(adminFetch).not.toHaveBeenCalled();
    expect((await load(result.cookie)).sent).toBe(true);
  });

  it(`allows ${FEEDBACK_SENDS_PER_WINDOW} sends per hour per session, then answers 429`, async () => {
    let cookie = '';
    for (let send = 0; send < FEEDBACK_SENDS_PER_WINDOW; send++) {
      const result = await post({cookie});
      expect(result.status).toBe(303);
      cookie = result.cookie;
    }
    const limited = await post({cookie});
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({
      error: 'too_many_requests',
      values: {message: MESSAGE, email: ''},
    });
    expect(adminFetch).toHaveBeenCalledTimes(FEEDBACK_SENDS_PER_WINDOW);

    // Another session (or a client that drops the cookie) is not limited.
    expect((await post()).status).toBe(303);
  });

  it('lets the shopper send again once the hour has passed', async () => {
    vi.useFakeTimers({now: new Date('2026-12-18T10:00:00Z'), toFake: ['Date']});
    try {
      let cookie = '';
      for (let send = 0; send < FEEDBACK_SENDS_PER_WINDOW; send++) {
        cookie = (await post({cookie})).cookie;
      }
      expect((await post({cookie})).status).toBe(429);
      vi.setSystemTime(new Date('2026-12-18T11:00:01Z'));
      expect((await post({cookie})).status).toBe(303);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends a new neutral handle each time, with nothing of the message or email', async () => {
    await post({
      fields: {[FEEDBACK_FIELD.message]: MESSAGE, [FEEDBACK_FIELD.email]: EMAIL},
    });
    await post();
    const [first, second] = [savedVariables(0).handle, savedVariables(1).handle];
    expect(first).toMatch(HANDLE);
    expect(second).toMatch(HANDLE);
    expect(first).not.toBe(second);
    for (const handle of [first, second]) {
      expect(handle).not.toMatch(/size|guide|ana|example/i);
    }
  });

  it('retries once with a new handle when Shopify says the handle is taken', async () => {
    adminFetch
      .mockImplementationOnce(async () => Response.json(TAKEN))
      .mockImplementationOnce(async () => Response.json(SAVED));
    const result = await post();

    expect(result.status).toBe(303);
    expect(adminFetch).toHaveBeenCalledTimes(2);
    expect(savedVariables(1).handle).toMatch(HANDLE);
    expect(savedVariables(1).handle).not.toBe(savedVariables(0).handle);
    expect(savedVariables(1).fields).toEqual(savedVariables(0).fields);
  });

  it('fails with 503 and only a code in the logs when the handle is taken twice', async () => {
    adminFetch.mockImplementation(async () => Response.json(TAKEN));
    const result = await post({
      fields: {[FEEDBACK_FIELD.message]: MESSAGE, [FEEDBACK_FIELD.email]: EMAIL},
    });

    expect(result.status).toBe(503);
    expect(result.body).toMatchObject({error: 'unavailable'});
    expect(adminFetch).toHaveBeenCalledTimes(2);
    expect(errorLog).toHaveBeenCalledWith('[feedback] Not saved:', 'handle_taken');
    const logs = JSON.stringify(errorLog.mock.calls);
    expect(logs).not.toContain(MESSAGE);
    expect(logs).not.toContain(EMAIL);
    expect(logs).not.toContain('already been taken');
    expect(logs).not.toContain(savedVariables(0).handle);
  });

  it('does not retry other refusals', async () => {
    adminFetch.mockImplementation(async () =>
      Response.json({
        data: {metaobjectCreate: {metaobject: null, userErrors: [{field: ['metaobject'], code: 'INVALID', message: 'x'}]}},
      }),
    );
    expect((await post()).status).toBe(503);
    expect(adminFetch).toHaveBeenCalledTimes(1);
    expect(errorLog).toHaveBeenCalledWith('[feedback] Not saved:', 'save_rejected');
  });

  it('is unavailable when the Admin API is not configured', async () => {
    const result = await post({env: {}});
    expect(result.status).toBe(503);
    expect(result.body).toEqual({
      error: 'unavailable',
      values: {message: MESSAGE, email: ''},
    });
  });

  it.each([
    [
      'rejects the fields',
      async () =>
        Response.json({
          data: {
            metaobjectCreate: {
              metaobject: null,
              // Shopify messages can echo the submitted values.
              userErrors: [{field: ['metaobject'], code: 'INVALID', message: `Bad ${EMAIL} ${MESSAGE}`}],
            },
          },
        }),
    ],
    ['answers with an error', async () => new Response('{}', {status: 500})],
    ['cannot be reached', async () => Promise.reject(new TypeError('network'))],
  ])('keeps the text and logs only a code when Shopify %s', async (_label, reply) => {
    adminFetch.mockImplementation(reply);
    const result = await post({
      fields: {[FEEDBACK_FIELD.message]: MESSAGE, [FEEDBACK_FIELD.email]: EMAIL},
    });

    expect(result.status).toBe(503);
    expect(result.body).toEqual({error: 'unavailable', values: {message: MESSAGE, email: EMAIL}});
    expect(errorLog).toHaveBeenCalled();
    const logs = JSON.stringify(errorLog.mock.calls);
    expect(logs).not.toContain(EMAIL);
    expect(logs).not.toContain(MESSAGE);
    expect(logs).not.toContain('Bad');
    // A failed save does not use up a send.
    expect((await load(result.cookie)).sent).toBe(false);
  });
});

describe('GET /feedback', () => {
  it('shows the form and is never cached', async () => {
    const page = await load('');
    expect(page.sent).toBe(false);
    expect(page.headers.get('Cache-Control')).toBe('no-store');
  });
});
