/**
 * US-061: deletes the demo reviews that the seed created (docs/demo-reviews.md).
 *
 *   npm run demo-reviews:remove                                dry run (default)
 *   npm run demo-reviews:remove -- --write --store=<domain>    deletes them
 *
 * A record is deleted only when it is in content/reviews/manifest.json, the
 * store has it under the same ID and handle, and both its customer and order
 * IDs carry the demo prefix. Anything else is kept and reported. The manifest
 * is saved after every deletion, so a run can stop and resume.
 *
 * Environment: PUBLIC_STORE_DOMAIN and the ratings app credentials.
 */
import {pathToFileURL} from 'node:url';
import {ADMIN_DEMO_RECORD_DELETE_MUTATION} from '../app/graphql/admin/DemoReviews.ts';
import {isDemoOnly, type FoundRecord, type ManifestRecord} from '../app/lib/ratings/demo-reviews.ts';
import {checkScopes, logUserErrors, runScript, StopError, type UserError} from './admin-script.ts';
import {
  findRecords,
  inBatches,
  openDemoSession,
  readManifest,
  runFromCommandLine,
  saveManifest,
  type DemoScriptDeps,
} from './demo-review-script.ts';

const SCOPES = ['read_metaobjects', 'write_metaobjects'];

type Verdict = 'delete' | 'gone' | 'keep';

function verdictFor(record: ManifestRecord, stored: FoundRecord | undefined): Verdict {
  if (!stored) return 'gone';
  return stored.id === record.id && isDemoOnly(stored) ? 'delete' : 'keep';
}

/** Runs the removal and returns the process exit code. */
export function removeDemoReviews(deps: DemoScriptDeps): Promise<number> {
  const {contentDir, log, sleep} = deps;
  return runScript(log, async () => {
    const {adminGraphql, scopes, store, write} = await openDemoSession(deps);
    checkScopes(scopes, SCOPES, write, log);
    const manifest = await readManifest(contentDir, store);
    if (manifest.records.length === 0) {
      log('The manifest has no records, so there is nothing to remove.');
      return 0;
    }
    // Comments first, so a stop never leaves a comment without its rating.
    const records = [...manifest.records].sort((a, b) => a.kind.localeCompare(b.kind));
    const found = await findRecords(adminGraphql, records);
    const having = (verdict: Verdict) =>
      records.filter((record) => verdictFor(record, found.get(record.handle)) === verdict);
    log(`Manifest: ${records.length} records. To delete: ${having('delete').length}; already gone: ${having('gone').length}; kept: ${having('keep').length}`);
    for (const record of having('keep')) {
      log(`  kept: ${record.kind} of review #${record.number} is not the demo record in the manifest; check it by hand`);
    }
    if (!write) {
      log('Dry run: nothing was deleted.');
      return 0;
    }

    let deleted = 0;
    await inBatches(records, sleep, async (batch) => {
      const stored = await findRecords(adminGraphql, batch);
      for (const record of batch) {
        const verdict = verdictFor(record, stored.get(record.handle));
        if (verdict === 'keep') continue;
        if (verdict === 'delete') {
          const data = await adminGraphql<{
            metaobjectDelete: {deletedId: string | null; userErrors: UserError[]} | null;
          }>(ADMIN_DEMO_RECORD_DELETE_MUTATION, {id: record.id});
          if (data.metaobjectDelete?.deletedId !== record.id) {
            logUserErrors(data.metaobjectDelete?.userErrors ?? [], log);
            throw new StopError(`Shopify did not delete the ${record.kind} of review #${record.number}.`);
          }
          deleted++;
        }
        manifest.records = manifest.records.filter((known) => known.id !== record.id);
        await saveManifest(contentDir, manifest);
      }
      log(`  deleted ${deleted}`);
    });
    log(`Done. Deleted ${deleted}; left in the manifest: ${manifest.records.length}.`);
    return manifest.records.length === 0 ? 0 : 1;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runFromCommandLine(removeDemoReviews);
}
