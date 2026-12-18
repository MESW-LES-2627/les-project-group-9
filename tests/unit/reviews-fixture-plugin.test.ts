import {readdirSync, readFileSync} from 'node:fs';
import {describe, expect, it, vi} from 'vitest';
import {REVIEWS_FIXTURE_FLAG, reviewsFixture} from '../e2e/fixtures/reviews-fixture-plugin';

type Hooks = {
  resolveId?: (source: string, importer?: string) => string | null;
  generateBundle?: (this: {error: (message: string) => never}, options: unknown, bundle: unknown) => void;
};
const plugin = (env: Record<string, string | undefined>) => reviewsFixture(env) as unknown as Hooks;
const LOADER = 'C:\\shop\\app\\lib\\ratings\\product-reviews.server.ts';
const FEEDBACK_STORE = 'C:\\shop\\app\\lib\\feedback\\feedback-store.server.ts';

describe('reviewsFixture (US-061 E2E reviews)', () => {
  it('replaces nothing unless the flag is exactly 1', () => {
    expect(plugin({}).resolveId).toBeUndefined();
    expect(plugin({[REVIEWS_FIXTURE_FLAG]: 'true'}).resolveId).toBeUndefined();
  });

  it('with the flag, replaces only the Admin client of the public reviews loader', () => {
    const {resolveId} = plugin({[REVIEWS_FIXTURE_FLAG]: '1'});
    expect(resolveId?.('./admin-client.server', LOADER)).toMatch(/reviews-admin-client\.ts$/);
    expect(resolveId?.('./rating-store.server', LOADER)).toBeNull();
    expect(resolveId?.('./admin-client.server', LOADER.replace('product-reviews', 'ratings'))).toBeNull();
    expect(resolveId?.('./admin-client.server')).toBeNull();
  });

  it('with the flag, replaces only the Admin client of the feedback store (US-063)', () => {
    const {resolveId} = plugin({[REVIEWS_FIXTURE_FLAG]: '1'});
    expect(resolveId?.('../ratings/admin-client.server', FEEDBACK_STORE)).toMatch(
      /feedback-admin-client\.ts$/,
    );
    expect(resolveId?.('~/lib/ratings/private-entry.server', FEEDBACK_STORE)).toBeNull();
    // The shared create helper and the US-074 messages keep the real client.
    expect(resolveId?.('./admin-client.server', 'C:\\shop\\app\\lib\\ratings\\private-entry.server.ts')).toBeNull();
    expect(
      resolveId?.('~/lib/ratings/admin-client.server', 'C:\\shop\\app\\lib\\support\\message-store.server.ts'),
    ).toBeNull();
  });

  it('stops a normal build that contains a fixture module', () => {
    const error = vi.fn((message: string): never => {
      throw new Error(message);
    });
    const build = (moduleIds: string[]) =>
      plugin({}).generateBundle?.call({error}, {}, {'a.js': {type: 'chunk', moduleIds}, 'a.css': {type: 'asset'}});

    expect(() => build([LOADER])).not.toThrow();
    expect(() => build([LOADER, 'C:\\shop\\tests\\e2e\\fixtures\\reviews-data.ts'])).toThrow(
      'E2E fixture in a production bundle',
    );
    expect(() =>
      build([FEEDBACK_STORE, 'C:\\shop\\tests\\e2e\\fixtures\\feedback-admin-client.ts']),
    ).toThrow('E2E fixture in a production bundle');
  });

  it('refuses to run in a deployment', () => {
    expect(() =>
      reviewsFixture({[REVIEWS_FIXTURE_FLAG]: '1', SHOPIFY_HYDROGEN_DEPLOYMENT_TOKEN: 'x'}),
    ).toThrow('must never be set for a deployment');
  });

  it('is not switched on by any workflow or npm script', () => {
    // Every workflow, including ones added later.
    const files = readdirSync('.github/workflows')
      .filter((name) => /\.ya?ml$/.test(name))
      .map((name) => `.github/workflows/${name}`);
    expect(files).toContain('.github/workflows/test.yml');
    for (const file of [...files, 'package.json']) {
      expect(readFileSync(file, 'utf8'), file).not.toContain(REVIEWS_FIXTURE_FLAG);
    }
  });
});
