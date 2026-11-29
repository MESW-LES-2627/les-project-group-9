import {describe, expect, it} from 'vitest';
import {
  loginUrl,
  redirectIfHandleIsLocalized,
  resolveLoginReturnTo,
  toSafeRedirectPath,
} from '../../app/lib/redirect';

function request(path: string) {
  return new Request(`http://localhost${path}`);
}

function thrownResponse(callback: () => void) {
  try {
    callback();
  } catch (error) {
    return error as Response;
  }

  throw new Error('Expected a redirect to be thrown');
}

describe('redirectIfHandleIsLocalized', () => {
  it('does nothing when the handle matches', () => {
    expect(() =>
      redirectIfHandleIsLocalized(request('/products/ring'), {
        handle: 'ring',
        data: {handle: 'ring'},
      }),
    ).not.toThrow();
  });

  it('redirects to the localized handle', () => {
    const response = thrownResponse(() =>
      redirectIfHandleIsLocalized(request('/products/anillo'), {
        handle: 'anillo',
        data: {handle: 'ring'},
      }),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      'http://localhost/products/ring',
    );
  });

  it('replaces every localized handle and keeps the query string', () => {
    const response = thrownResponse(() =>
      redirectIfHandleIsLocalized(
        request('/blogs/noticias/articulo?ref=home'),
        {handle: 'noticias', data: {handle: 'news'}},
        {handle: 'articulo', data: {handle: 'article'}},
      ),
    );

    expect(response.headers.get('Location')).toBe(
      'http://localhost/blogs/news/article?ref=home',
    );
  });
});

describe('toSafeRedirectPath', () => {
  const requestUrl = 'https://jeweliette.example/locale';

  it('keeps same-origin paths with query and hash', () => {
    expect(
      toSafeRedirectPath('/products/ring?Color=Gold#details', requestUrl),
    ).toBe('/products/ring?Color=Gold#details');
    expect(toSafeRedirectPath('/', requestUrl)).toBe('/');
  });

  it.each([
    ['missing', null],
    ['not a string', 42],
    ['empty', ''],
    ['absolute URL', 'https://evil.example/'],
    ['same-origin absolute URL', 'https://jeweliette.example/cart'],
    ['protocol-relative', '//evil.example/path'],
    ['backslash host', '/\\evil.example'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['relative path', 'products/ring'],
    ['tab trick', '/\t/evil.example'],
    ['newline', '/cart\nSet-Cookie: x=1'],
  ])('falls back to / for %s', (_label, input) => {
    expect(toSafeRedirectPath(input, requestUrl)).toBe('/');
  });

  it('uses a custom fallback', () => {
    expect(toSafeRedirectPath('//evil.example', requestUrl, '/cart')).toBe(
      '/cart',
    );
  });
});

describe('resolveLoginReturnTo', () => {
  function login(
    query = '',
    referer?: string,
    origin = 'https://jeweliette.example',
  ) {
    return new Request(`${origin}/account/login${query}`, {
      headers: referer ? {Referer: referer} : {},
    });
  }

  it('keeps a same-origin return_to with its query', () => {
    expect(
      resolveLoginReturnTo(login('?return_to=%2Ffavorites%3Fa%3D1')),
    ).toBe('/favorites?a=1');
  });

  it('accepts the redirect alias', () => {
    expect(resolveLoginReturnTo(login('?redirect=%2Fcart'))).toBe('/cart');
  });

  it('rejects an external return_to without falling back to the Referer', () => {
    expect(
      resolveLoginReturnTo(
        login(
          '?return_to=https%3A%2F%2Fevil.example%2F',
          'https://jeweliette.example/cart',
        ),
      ),
    ).toBe('/account');
  });

  it('rejects a protocol-relative return_to', () => {
    expect(
      resolveLoginReturnTo(login('?return_to=%2F%2Fevil.example%2Fx')),
    ).toBe('/account');
  });

  it('uses the path of a same-host Referer, ignoring the scheme', () => {
    expect(
      resolveLoginReturnTo(
        login(
          '',
          'https://jeweliette.example/products/ring?Color=Gold',
          'http://jeweliette.example',
        ),
      ),
    ).toBe('/products/ring?Color=Gold');
  });

  it.each([
    ['cross-site', 'https://evil.example/products/ring'],
    ['same name on another host', 'https://jeweliette.example.evil.example/'],
    ['malformed', 'not a url'],
  ])('ignores a %s Referer', (_label, referer) => {
    expect(resolveLoginReturnTo(login('', referer))).toBe('/account');
  });

  it('falls back to /account with neither return_to nor Referer', () => {
    expect(resolveLoginReturnTo(login())).toBe('/account');
  });

  it.each([
    '/account/login',
    '/account/login?return_to=%2Fcart',
    '/account/authorize?code=x&state=y',
    '/account/logout',
  ])('never returns the auth route %s', (path) => {
    expect(
      resolveLoginReturnTo(login(`?return_to=${encodeURIComponent(path)}`)),
    ).toBe('/account');
  });

  it('keeps other account pages', () => {
    expect(
      resolveLoginReturnTo(login('?return_to=%2Faccount%2Forders')),
    ).toBe('/account/orders');
  });

  it('is stable on its own output, so the login redirect runs once', () => {
    const first = resolveLoginReturnTo(
      login('?return_to=%2Fa%2F..%2Fb%20c%3Fx%3D%C3%A9'),
    );
    expect(
      resolveLoginReturnTo(login(`?return_to=${encodeURIComponent(first)}`)),
    ).toBe(first);
  });
});

describe('loginUrl', () => {
  it('encodes the return path', () => {
    expect(loginUrl('/products/ring?Color=Gold')).toBe(
      '/account/login?return_to=%2Fproducts%2Fring%3FColor%3DGold',
    );
  });
});
