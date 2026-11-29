/**
 * US-044: syncs the local Journal articles (content/blog/journal/*.json) to the
 * Shopify blog "journal".
 *
 *   npm run blog:sync              dry run (default): reads only, writes nothing
 *   npm run blog:sync -- --write   creates missing articles (unpublished) and
 *                                  updates the managed fields of existing ones
 *
 * Managed fields: body, summary, tags, author, SEO metafields and, once uploaded
 * with `npm run blog:images`, the featured image. Manual Shopify edits to those
 * fields are overwritten. Titles, handles, published state and publication
 * dates are never changed; articles without a local draft are never touched;
 * nothing is ever deleted or published. Needs `write_content`.
 *
 * Environment: PUBLIC_STORE_DOMAIN (`*.myshopify.com`), BLOG_PUBLISHER_CLIENT_ID,
 * BLOG_PUBLISHER_CLIENT_SECRET. See docs/blog.md.
 */
import {pathToFileURL} from 'node:url';
import {countSlotsWithoutImage, planSync} from '../app/lib/blog/article-sync.ts';
import {
  checkScopes,
  connect,
  createArticle,
  DEFAULT_DRAFTS_DIR,
  DEFAULT_IMAGES_DIR,
  findJournal,
  listArticles,
  loadDrafts,
  loadManifest,
  parseMode,
  readEnvironment,
  runScript,
  updateArticle,
  type ScriptDeps,
} from './blog-admin.ts';

export const SYNC_SCOPES = ['write_content'];

/** Runs the sync and returns the process exit code. */
export function syncBlogArticles({argv, env, fetchImpl, draftsDir, imagesDir, log}: ScriptDeps): Promise<number> {
  return runScript(log, async () => {
    const write = parseMode(argv);
    const environment = readEnvironment(env);
    const drafts = await loadDrafts(draftsDir);
    const manifest = await loadManifest(imagesDir);

    log(`Mode: ${write ? 'WRITE (creates unpublished articles, updates managed fields)' : 'dry run (no changes)'}`);
    const {adminGraphql, scopes} = await connect(environment, fetchImpl, log);
    checkScopes(scopes, SYNC_SCOPES, write, log);
    const blog = await findJournal(adminGraphql, log);
    const articles = await listArticles(adminGraphql, blog.id);
    const plan = planSync(drafts, articles, manifest);

    log('');
    log(`Local articles (${drafts.length}):`);
    for (const draft of plan.create) log(`  create     ${draft.handle} (unpublished)`);
    for (const {draft, article, fields} of plan.update) {
      log(`  update     ${draft.handle} (${fields.join(', ')}; ${article.isPublished ? 'published' : 'unpublished'}, kept)`);
    }
    for (const {draft} of plan.unchanged) log(`  unchanged  ${draft.handle}`);
    for (const handle of plan.titleDiffers) {
      log(`  note       ${handle}: the Shopify title differs from the draft; titles are not updated`);
    }
    if (plan.unmanaged.length > 0) {
      log(`Unmanaged articles in the blog (never touched): ${plan.unmanaged.map((a) => a.handle).join(', ')}`);
    }
    log('');
    log(`To create: ${plan.create.length}`);
    log(`To update: ${plan.update.length}`);
    log(`Skipped (unchanged): ${plan.unchanged.length}`);
    log(`Skipped (unmanaged): ${plan.unmanaged.length}`);
    log(`Image slots without an uploaded image: ${countSlotsWithoutImage(drafts, manifest)}`);

    if (!write) {
      log('');
      log('Dry run: nothing was written. Re-run with --write to apply the plan above.');
      return 0;
    }
    if (plan.create.length === 0 && plan.update.length === 0) {
      log('Nothing to change.');
      return 0;
    }

    log('');
    let failures = 0;
    for (const draft of plan.create) {
      if (!(await createArticle(adminGraphql, draft, blog.id, manifest, log))) failures++;
    }
    for (const {draft, article, fields} of plan.update) {
      if (!(await updateArticle(adminGraphql, draft, article, fields, manifest, log))) failures++;
    }
    const done = plan.create.length + plan.update.length - failures;
    log('');
    log(`Done: ${done}, failed: ${failures}.`);
    return failures > 0 ? 1 : 0;
  });
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  process.exitCode = await syncBlogArticles({
    argv: process.argv.slice(2),
    env: process.env,
    fetchImpl: fetch,
    draftsDir: DEFAULT_DRAFTS_DIR,
    imagesDir: DEFAULT_IMAGES_DIR,
    log: (line) => process.stdout.write(`${line}\n`),
  });
}
