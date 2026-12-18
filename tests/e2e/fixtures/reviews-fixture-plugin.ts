import {fileURLToPath} from 'node:url';
import type {Plugin} from 'vite';

/** Build-time switch for the E2E reviews and feedback; set only by playwright.config.ts. */
export const REVIEWS_FIXTURE_FLAG = 'E2E_REVIEWS_FIXTURE';

const fixture = (file: string) => fileURLToPath(new URL(file, import.meta.url));

/** The only imports the E2E build replaces: one Admin client import per module. */
const REPLACEMENTS = [
  {
    // US-061: the public reviews loader reads fixed reviews.
    importer: '/app/lib/ratings/product-reviews.server.ts',
    source: './admin-client.server',
    target: fixture('./reviews-admin-client.ts'),
  },
  {
    // US-063: the feedback store "saves" without reaching Shopify.
    importer: '/app/lib/feedback/feedback-store.server.ts',
    source: '../ratings/admin-client.server',
    target: fixture('./feedback-admin-client.ts'),
  },
];
const FIXTURE_FOLDER = '/tests/e2e/fixtures/';

const posix = (path: string) => path.replace(/\\/g, '/');

/**
 * Gives the public reviews loader an Admin client with fixed records (US-061)
 * and the feedback store one that accepts saves without a connection (US-063).
 * CI runs on mock.shop, which has no Admin API. Only those two imports are
 * replaced, and only in a build made with {@link REVIEWS_FIXTURE_FLAG}: the
 * real loader, cache, date rules, sorting and filtering run on the records,
 * the real feedback action runs up to the write, and the app has no test code.
 *
 * Any other build stops if a fixture module ends up in it, so a production
 * bundle cannot contain one.
 */
export function reviewsFixture(env: Record<string, string | undefined>): Plugin {
  const enabled = env[REVIEWS_FIXTURE_FLAG] === '1';
  if (enabled && env.SHOPIFY_HYDROGEN_DEPLOYMENT_TOKEN) {
    throw new Error(`${REVIEWS_FIXTURE_FLAG} must never be set for a deployment.`);
  }
  if (!enabled) {
    return {
      name: 'no-e2e-fixture-in-bundle',
      generateBundle(_options, bundle) {
        for (const output of Object.values(bundle)) {
          if (output.type !== 'chunk') continue;
          const fixture = output.moduleIds.find((id) => posix(id).includes(FIXTURE_FOLDER));
          if (fixture) this.error(`E2E fixture in a production bundle: ${posix(fixture)}`);
        }
      },
    };
  }
  return {
    name: 'e2e-reviews-fixture',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer) return null;
      const from = posix(importer);
      const replacement = REPLACEMENTS.find(
        (entry) => from.endsWith(entry.importer) && source === entry.source,
      );
      return replacement?.target ?? null;
    },
  };
}
