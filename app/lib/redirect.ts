import {redirect} from 'react-router';

/**
 * Turns user-supplied redirect input into a same-origin path (path, query and
 * hash), or `fallback` when the input is missing, absolute, protocol-relative
 * or otherwise points to another origin. Prevents open redirects.
 */
export function toSafeRedirectPath(
  input: unknown,
  requestUrl: string,
  fallback = '/',
): string {
  if (typeof input !== 'string') return fallback;

  const value = input.trim();
  // Only root-relative paths; reject `//host`, `/\host` and control characters.
  const hasControlCharacter = Array.from(value).some(
    (char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f,
  );
  if (!value.startsWith('/') || /^\/[/\\]/.test(value) || hasControlCharacter) {
    return fallback;
  }

  const origin = new URL(requestUrl).origin;
  let target: URL;
  try {
    target = new URL(value, origin);
  } catch {
    return fallback;
  }

  if (target.origin !== origin) return fallback;
  return `${target.pathname}${target.search}${target.hash}`;
}

const AUTH_PATHS = ['/account/login', '/account/authorize', '/account/logout'];

/**
 * Where to send the customer after Shopify login (US-078): a same-origin
 * `return_to`/`redirect` path, else the path of a same-host Referer, else
 * `fallback`. Auth routes are never returned, so login cannot loop.
 */
export function resolveLoginReturnTo(
  request: Request,
  fallback = '/account',
): string {
  const url = new URL(request.url);
  const requested =
    url.searchParams.get('return_to') ?? url.searchParams.get('redirect');
  const candidate =
    requested ?? refererPath(request.headers.get('Referer'), url.host);
  const safe = toSafeRedirectPath(candidate, request.url, fallback);
  const {pathname} = new URL(safe, url.origin);
  const isAuthPath = AUTH_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
  return isAuthPath ? fallback : safe;
}

/** `/account/login` URL that brings the customer back to `returnTo`. */
export function loginUrl(returnTo: string): string {
  return `/account/login?${new URLSearchParams({return_to: returnTo}).toString()}`;
}

function refererPath(referer: string | null, host: string): string | null {
  if (!referer) return null;
  try {
    const url = new URL(referer);
    // Host, not origin: behind a TLS-terminating tunnel the worker sees http://.
    return url.host === host ? `${url.pathname}${url.search}` : null;
  } catch {
    return null;
  }
}

export function redirectIfHandleIsLocalized(
  request: Request,
  ...localizedResources: Array<{
    handle: string;
    data: {handle: string} & unknown;
  }>
) {
  const url = new URL(request.url);
  let shouldRedirect = false;

  localizedResources.forEach(({handle, data}) => {
    if (handle !== data.handle) {
      url.pathname = url.pathname.replace(handle, data.handle);
      shouldRedirect = true;
    }
  });

  if (shouldRedirect) {
    throw redirect(url.toString());
  }
}
