/**
 * Plumbing shared by the local Admin API scripts (US-044 Journal, US-077 care
 * profiles): the dry-run/`--write` flag, the store and credential checks, the
 * client credentials token, Admin GraphQL calls and safe failure messages.
 * Each script passes its own credential variable names; no other credentials
 * are ever tried. Tokens stay in memory and are never printed.
 *
 * Imports carry `.ts` extensions because Node runs these files with type stripping.
 */
import {ADMIN_APP_SCOPES_QUERY} from '../app/graphql/admin/BlogArticles.ts';
import {ADMIN_API_VERSION} from '../app/lib/admin-api-version.ts';
import {isShopDomain, parseCliArgs} from '../app/lib/blog/drafts.ts';
import {AdminTokenError, createAccessTokenProvider} from '../app/lib/ratings/admin-token.server.ts';

const REQUEST_TIMEOUT_MS = 30_000;

/** A failure that ends the run with a message that is safe to print. */
export class StopError extends Error {}

/** Runs a script body and turns failures into an exit code and a safe message. */
export async function runScript(log: (line: string) => void, body: () => Promise<number>): Promise<number> {
  try {
    return await body();
  } catch (error) {
    if (error instanceof StopError) {
      log(`Stopped: ${error.message}`);
      return 1;
    }
    // Unexpected errors: print the type only, in case a message holds request data.
    log(`Stopped: unexpected ${error instanceof Error ? error.name : 'error'}.`);
    return 1;
  }
}

/** `--write` or the default dry run. */
export function parseMode(argv: string[]): boolean {
  const args = parseCliArgs(argv);
  if (!args.ok) throw new StopError(`${args.error}. Use --write to make changes; the default is a dry run.`);
  return args.options.write;
}

/** The environment variable names that hold one app's client ID and secret. */
export type CredentialNames = {clientId: string; clientSecret: string};

export type AdminEnvironment = {
  domain: string;
  clientId: string;
  clientSecret: string;
  names: CredentialNames;
};

/** The store domain and the named app credentials, or a stop before any request. */
export function readAdminEnvironment(env: Record<string, string | undefined>, names: CredentialNames): AdminEnvironment {
  const domain = env.PUBLIC_STORE_DOMAIN?.trim().toLowerCase();
  if (!isShopDomain(domain)) {
    throw new StopError('PUBLIC_STORE_DOMAIN must be a bare *.myshopify.com domain (mock.shop and custom domains are rejected).');
  }
  const clientId = env[names.clientId]?.trim();
  const clientSecret = env[names.clientSecret]?.trim();
  if (!clientId || !clientSecret) {
    const missing = [clientId ? null : names.clientId, clientSecret ? null : names.clientSecret];
    throw new StopError(`Missing environment variables: ${missing.filter(Boolean).join(', ')}.`);
  }
  return {domain, clientId, clientSecret, names};
}

type GraphqlResult<T> = {data?: T; errors?: Array<{message?: unknown}>};
export type AdminGraphql = <T>(query: string, variables: Record<string, unknown>) => Promise<T>;

/** A connected session: the GraphQL caller and the granted scopes. */
export type AdminSession = {adminGraphql: AdminGraphql; scopes: string[]};

/**
 * Exchanges the app's credentials for a token (client credentials grant), then
 * reads the granted scopes.
 */
export async function connect(
  {domain, clientId, clientSecret, names}: AdminEnvironment,
  fetchImpl: typeof fetch,
  log: (line: string) => void,
): Promise<AdminSession> {
  log(`Store: ${domain}`);
  log(`Admin API version: ${ADMIN_API_VERSION}`);
  // A private cache: this run's token is never shared or persisted.
  const tokens = createAccessTokenProvider({
    domain,
    credentials: {kind: 'client_credentials', clientId, clientSecret},
    fetchImpl,
    cache: new Map(),
  });
  try {
    await tokens.get();
  } catch (error) {
    const code = error instanceof AdminTokenError ? error.code : 'unknown';
    const prefix = commonPrefix(names.clientId, names.clientSecret);
    throw new StopError(
      `Token exchange failed (${code}). Check ${prefix}ID/SECRET, that the app is installed on this store, and that app and store belong to the same organization. No other credentials are tried.`,
    );
  }
  log('Token exchange: OK');

  const endpoint = `https://${domain}/admin/api/${ADMIN_API_VERSION}/graphql.json`;
  const adminGraphql: AdminGraphql = async <T,>(query: string, variables: Record<string, unknown>) => {
    const token = await tokens.get();
    let response: Response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-Shopify-Access-Token': token},
        body: JSON.stringify({query, variables}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new StopError('Admin API request failed (network error or timeout).');
    }
    if (!response.ok) throw new StopError(`Admin API request failed with HTTP ${response.status}.`);
    const body = (await response.json().catch(() => null)) as GraphqlResult<T> | null;
    if (body?.errors?.length) {
      const messages = body.errors.map((error) => (typeof error.message === 'string' ? error.message : 'unknown error'));
      throw new StopError(['Admin API returned errors:', ...messages.map((m) => `  - ${m}`)].join('\n'));
    }
    if (!body?.data) throw new StopError('Admin API returned no data.');
    return body.data;
  };

  const data = await adminGraphql<{currentAppInstallation?: {accessScopes?: Array<{handle?: unknown}>} | null}>(
    ADMIN_APP_SCOPES_QUERY,
    {},
  );
  const scopes = (data.currentAppInstallation?.accessScopes ?? [])
    .map((scope) => scope.handle)
    .filter((handle): handle is string => typeof handle === 'string')
    .sort();
  log(`Granted scopes: ${scopes.length > 0 ? scopes.join(', ') : '(none reported)'}`);
  return {adminGraphql, scopes};
}

/** `BLOG_PUBLISHER_CLIENT_ID` + `BLOG_PUBLISHER_CLIENT_SECRET` → `BLOG_PUBLISHER_CLIENT_`. */
function commonPrefix(a: string, b: string): string {
  let index = 0;
  while (index < a.length && a[index] === b[index]) index++;
  return a.slice(0, index);
}

/** Missing scopes stop a write run; a dry run only warns. Returns whether all are granted. */
export function checkScopes(scopes: string[], required: string[], write: boolean, log: (line: string) => void): boolean {
  const missing = required.filter((scope) => !scopes.includes(scope));
  if (missing.length === 0) return true;
  if (write) throw new StopError(`The app lacks the ${missing.join(', ')} scope(s); nothing was changed.`);
  log(`Warning: the app lacks the ${missing.join(', ')} scope(s), so --write would stop.`);
  return false;
}

export type UserError = {field?: string[] | null; message?: string; code?: string | null};

/** Prints Shopify userErrors without request data. */
export function logUserErrors(errors: UserError[], log: (line: string) => void): void {
  for (const error of errors) {
    const field = error.field?.length ? error.field.join('.') : '-';
    log(`          ${field}: ${error.message ?? 'unknown error'}${error.code ? ` (${error.code})` : ''}`);
  }
}
