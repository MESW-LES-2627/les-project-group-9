import {describe, expect, it, vi} from 'vitest';
import {loader} from '../../app/routes/account_.login';

type LoaderArgs = Parameters<typeof loader>[0];

async function load(path: string, headers: Record<string, string> = {}) {
  const login = vi.fn(() =>
    Promise.resolve(
      new Response(null, {
        status: 302,
        headers: {Location: 'https://shopify.example/authentication/login'},
      }),
    ),
  );
  const response = await loader({
    request: new Request(`https://jeweliette.example${path}`, {headers}),
    context: {
      customerAccount: {login},
      storefront: {i18n: {country: 'PT'}},
    },
  } as unknown as LoaderArgs);

  return {response, login};
}

describe('GET /account/login', () => {
  it('starts Shopify login when return_to is already safe', async () => {
    const {response, login} = await load(
      '/account/login?return_to=%2Ffavorites&locale=pt&login_hint=a%40b.c',
    );

    expect(response.headers.get('Location')).toBe(
      'https://shopify.example/authentication/login',
    );
    expect(login).toHaveBeenCalledWith({
      countryCode: 'PT',
      acrValues: undefined,
      loginHint: 'a@b.c',
      loginHintMode: undefined,
      locale: 'pt',
    });
  });

  it('adds return_to from a same-host Referer before starting login', async () => {
    const {response, login} = await load('/account/login?locale=pt', {
      Referer: 'https://jeweliette.example/products/ring',
    });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      '/account/login?locale=pt&return_to=%2Fproducts%2Fring',
    );
    expect(login).not.toHaveBeenCalled();
  });

  it('never hands Hydrogen a cross-site Referer', async () => {
    const {response, login} = await load('/account/login', {
      Referer: 'https://evil.example/',
    });

    expect(response.headers.get('Location')).toBe(
      '/account/login?return_to=%2Faccount',
    );
    expect(login).not.toHaveBeenCalled();
  });

  it('replaces an unsafe return_to and drops the redirect alias', async () => {
    const {response, login} = await load(
      '/account/login?return_to=https%3A%2F%2Fevil.example&redirect=%2Fcart',
    );

    expect(response.headers.get('Location')).toBe(
      '/account/login?return_to=%2Faccount',
    );
    expect(login).not.toHaveBeenCalled();
  });

  it('starts login on the redirected URL, so there is no loop', async () => {
    const first = await load('/account/login', {
      Referer: 'https://jeweliette.example/fitting-room',
    });
    const second = await load(first.response.headers.get('Location') ?? '', {
      Referer: 'https://jeweliette.example/fitting-room',
    });

    expect(second.login).toHaveBeenCalledOnce();
  });
});
