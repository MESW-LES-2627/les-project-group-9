/**
 * US-044: regenerates content/blog/journal/images/README.md, the image
 * checklist, from the drafts' image slots.
 *
 *   npm run blog:checklist
 *
 * Local only: no network, no Shopify. `tests/unit/blog-image-checklist.test.ts`
 * fails when the committed checklist is out of date.
 */
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {renderImageChecklist} from '../app/lib/blog/image-checklist.ts';
import {DEFAULT_DRAFTS_DIR, DEFAULT_IMAGES_DIR, loadDrafts, runScript} from './blog-admin.ts';

export const CHECKLIST_FILE = 'README.md';

/** Writes the checklist and returns the process exit code. */
export function writeImageChecklist(
  draftsDir: string,
  imagesDir: string,
  log: (line: string) => void,
): Promise<number> {
  return runScript(log, async () => {
    const drafts = await loadDrafts(draftsDir);
    await mkdir(imagesDir, {recursive: true});
    await writeFile(join(imagesDir, CHECKLIST_FILE), renderImageChecklist(drafts), 'utf8');
    const slots = drafts.reduce((total, draft) => total + draft.image_slots.length, 0);
    log(`Wrote ${join(imagesDir, CHECKLIST_FILE)} (${drafts.length} articles, ${slots} image slots).`);
    return 0;
  });
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  process.exitCode = await writeImageChecklist(DEFAULT_DRAFTS_DIR, DEFAULT_IMAGES_DIR, (line) =>
    process.stdout.write(`${line}\n`),
  );
}
