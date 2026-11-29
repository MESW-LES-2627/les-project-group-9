/**
 * US-044: uploads the Journal images in content/blog/journal/images/ to Shopify
 * Files and places them in their articles.
 *
 *   npm run blog:images              dry run (default): checks the folder and
 *                                    Shopify, uploads and changes nothing
 *   npm run blog:images -- --write   uploads new images, records them in
 *                                    images/manifest.json, then updates the
 *                                    managed articles that use them
 *
 * Each file must be named `<article-handle>--<slot>.<jpg|jpeg|png|webp>` (see
 * images/README.md). Uploads use stagedUploadsCreate → POST → fileCreate and
 * wait until the file is READY. The Shopify file name is
 * `<handle>--<slot>-<hash>.<ext>`, so a rerun finds the existing file instead
 * of uploading it twice. Missing images keep their placeholders. Nothing is
 * deleted or published, and unrelated files and unmanaged articles are never
 * touched. Needs `write_files` and `write_content`. See docs/blog.md.
 */
import {createHash} from 'node:crypto';
import {open, readdir, readFile, stat} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {
  ADMIN_FILE_CREATE_MUTATION,
  ADMIN_FILE_STATUS_QUERY,
  ADMIN_FILES_BY_NAME_QUERY,
  ADMIN_STAGED_UPLOADS_CREATE_MUTATION,
} from '../app/graphql/admin/BlogArticles.ts';
import type {ImageManifest, UploadedImage} from '../app/lib/blog/article-body.ts';
import {imageMatchesFile, planSync} from '../app/lib/blog/article-sync.ts';
import type {ArticleDraft} from '../app/lib/blog/drafts.ts';
import {
  groupUnexpectedFiles,
  mimeTypeOf,
  scanImageFiles,
  shopifyFilename,
  type ImageScan,
  type LocalImageFile,
  type ValidImage,
} from '../app/lib/blog/image-files.ts';
import {
  checkScopes,
  connect,
  DEFAULT_DRAFTS_DIR,
  DEFAULT_IMAGES_DIR,
  findJournal,
  listArticles,
  loadDrafts,
  loadManifest,
  logUserErrors,
  parseMode,
  readEnvironment,
  runScript,
  saveManifest,
  StopError,
  updateArticle,
  type AdminGraphql,
  type ScriptDeps,
} from './blog-admin.ts';

export const IMAGE_SCOPES = ['write_files', 'write_content'];
const POLL_ATTEMPTS = 30;
const POLL_INTERVAL_MS = 2_000;
const UPLOAD_TIMEOUT_MS = 120_000;

export type ImageScriptDeps = ScriptDeps & {sleep?: (ms: number) => Promise<void>};

/** A Shopify file as `MEDIA_IMAGE_FIELDS` reads it (`fileStatus`: UPLOADED, PROCESSING, READY or FAILED). */
type FileNode = {
  id?: string;
  fileStatus?: string;
  alt?: string | null;
  image?: {url?: string; width?: number | null; height?: number | null} | null;
  fileErrors?: Array<{code?: string; message?: string}>;
};

/** A Shopify file that already holds an upload: reusable, still being processed, or failed. */
type ExistingFile = {kind: 'ready' | 'pending' | 'failed'; node: FileNode & {id: string}};

type PlannedUpload = ValidImage & {sha256: string; filename: string; alt: string};

async function readFolder(imagesDir: string): Promise<LocalImageFile[]> {
  let names: string[];
  try {
    names = await readdir(imagesDir);
  } catch {
    return [];
  }
  const files: LocalImageFile[] = [];
  for (const name of names.sort()) {
    const path = join(imagesDir, name);
    const info = await stat(path);
    if (!info.isFile()) continue;
    const handle = await open(path, 'r');
    try {
      const head = new Uint8Array(16);
      const {bytesRead} = await handle.read(head, 0, 16, 0);
      files.push({name, size: info.size, head: head.slice(0, bytesRead)});
    } finally {
      await handle.close();
    }
  }
  return files;
}

/** Handles of the articles that have at least one uploaded image. */
function handlesWithImages(manifest: ImageManifest): Set<string> {
  return new Set(Object.keys(manifest.files).map((stem) => stem.split('--')[0]));
}

function slotAlt(drafts: ArticleDraft[], handle: string, slotId: string): string {
  return drafts.find((draft) => draft.handle === handle)?.image_slots.find((slot) => slot.id === slotId)?.alt ?? '';
}

const hasId = (node: FileNode): node is FileNode & {id: string} => typeof node.id === 'string' && node.id !== '';

const fileErrorText = (node: FileNode) =>
  (node.fileErrors ?? []).map((error) => `${error.code ?? '-'}: ${error.message ?? ''}`).join('; ') || 'no details';

/**
 * The Shopify file that already holds this upload (newest first), if any. A
 * READY file is matched by its image URL. A file still being processed has no
 * URL yet, so the name search (the name carries the content hash) plus the
 * slot's alt text identify it. A READY file whose URL names another file is
 * ignored.
 */
async function findExistingFile(adminGraphql: AdminGraphql, upload: PlannedUpload): Promise<ExistingFile | null> {
  const stem = upload.filename.replace(/\.[a-z0-9]+$/i, '');
  const data = await adminGraphql<{files?: {nodes?: FileNode[]}}>(ADMIN_FILES_BY_NAME_QUERY, {
    query: `filename:${stem}*`,
  });
  const nodes = (data.files?.nodes ?? []).filter(hasId);
  const ready = nodes.find(
    (node) => node.fileStatus === 'READY' && typeof node.image?.url === 'string' && imageMatchesFile(node.image.url, upload.filename),
  );
  if (ready) return {kind: 'ready', node: ready};
  const sameSlot = nodes.filter((node) => node.alt === upload.alt && !(node.fileStatus === 'READY' && node.image?.url));
  const pending = sameSlot.find((node) => node.fileStatus !== 'FAILED');
  if (pending) return {kind: 'pending', node: pending};
  const failed = sameSlot.find((node) => node.fileStatus === 'FAILED');
  return failed ? {kind: 'failed', node: failed} : null;
}

/** Polls a file, at most POLL_ATTEMPTS times, until it is READY with a usable image URL. */
async function waitUntilReady(
  adminGraphql: AdminGraphql,
  id: string,
  upload: PlannedUpload,
  sleep: (ms: number) => Promise<void>,
): Promise<FileNode> {
  for (let attempt = 1; attempt <= POLL_ATTEMPTS; attempt++) {
    const node = (await adminGraphql<{node?: FileNode | null}>(ADMIN_FILE_STATUS_QUERY, {id})).node;
    if (!node) throw new StopError(`Shopify file ${id} for ${upload.name} was not found.`);
    if (node.fileStatus === 'FAILED') {
      throw new StopError(`Shopify could not process ${upload.name} (${fileErrorText(node)}). The file ${id} is left in Shopify Files for review.`);
    }
    if (node.fileStatus === 'READY' && node.image?.url) {
      if (!imageMatchesFile(node.image.url, upload.filename)) {
        throw new StopError(`Shopify file ${id} is READY but its URL does not name ${upload.filename}. Check it in Shopify Files.`);
      }
      return node;
    }
    if (attempt < POLL_ATTEMPTS) await sleep(POLL_INTERVAL_MS);
  }
  throw new StopError(`${upload.name} was not READY after ${POLL_ATTEMPTS} checks. Rerun later: the file ${id} will be found by name.`);
}

/** Lists unexpected files (leftovers of unknown handles grouped apart), then the missing slot files by article. */
function logFolderDetails(scan: ImageScan, drafts: ArticleDraft[], log: (line: string) => void) {
  const groups = groupUnexpectedFiles(scan.unexpected, drafts);
  for (const {handle, files} of groups.unknownHandles) {
    log(`  Unexpected files for "${handle}" (${files.length}): this handle does not match any current article; ignored, never uploaded:`);
    for (const name of files) log(`    ${name}`);
  }
  for (const name of groups.other) log(`  unexpected  ${name} (not a slot file name; ignored)`);
  if (scan.missing.length === 0) return;
  log(`  Missing images (${scan.missing.length}), by article (save as .jpg, .jpeg, .png or .webp):`);
  for (const draft of drafts) {
    const missing = scan.missing.filter((slot) => slot.handle === draft.handle);
    if (missing.length === 0) continue;
    log(`    ${draft.handle} ("${draft.title}"): ${missing.length} missing`);
    for (const slot of missing) log(`      ${slot.stem}.jpg`);
  }
}

async function uploadToStagedTarget(
  adminGraphql: AdminGraphql,
  fetchImpl: typeof fetch,
  upload: PlannedUpload,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const mimeType = mimeTypeOf(upload.extension);
  const data = await adminGraphql<{
    stagedUploadsCreate?: {
      stagedTargets?: Array<{url?: string; resourceUrl?: string; parameters?: Array<{name: string; value: string}>}>;
      userErrors?: Array<{field?: string[] | null; message?: string}>;
    };
  }>(ADMIN_STAGED_UPLOADS_CREATE_MUTATION, {
    input: [{filename: upload.filename, mimeType, resource: 'IMAGE', httpMethod: 'POST', fileSize: String(upload.size)}],
  });
  const userErrors = data.stagedUploadsCreate?.userErrors ?? [];
  const target = data.stagedUploadsCreate?.stagedTargets?.[0];
  if (userErrors.length > 0 || !target?.url || !target.resourceUrl) {
    throw new StopError(`stagedUploadsCreate failed for ${upload.name}: ${userErrors.map((e) => e.message ?? 'unknown error').join('; ') || 'no target returned'}`);
  }
  // Parameters first, then the file, as Shopify's multipart upload expects.
  const form = new FormData();
  for (const parameter of target.parameters ?? []) form.append(parameter.name, parameter.value);
  form.append('file', new Blob([bytes], {type: mimeType}), upload.filename);
  let response: Response;
  try {
    response = await fetchImpl(target.url, {method: 'POST', body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS)});
  } catch {
    throw new StopError(`Upload of ${upload.name} failed (network error or timeout).`);
  }
  // The signed target URL is never printed.
  if (!response.ok) throw new StopError(`Upload of ${upload.name} failed with HTTP ${response.status}.`);
  return target.resourceUrl;
}

async function createFileAndWait(
  adminGraphql: AdminGraphql,
  upload: PlannedUpload,
  resourceUrl: string,
  sleep: (ms: number) => Promise<void>,
): Promise<FileNode> {
  const data = await adminGraphql<{
    fileCreate?: {files?: FileNode[]; userErrors?: Array<{field?: string[] | null; message?: string; code?: string | null}>};
  }>(ADMIN_FILE_CREATE_MUTATION, {
    files: [
      {
        originalSource: resourceUrl,
        alt: upload.alt,
        contentType: 'IMAGE',
        filename: upload.filename,
        duplicateResolutionMode: 'RAISE_ERROR',
      },
    ],
  });
  const userErrors = data.fileCreate?.userErrors ?? [];
  const id = data.fileCreate?.files?.[0]?.id;
  if (userErrors.length > 0 || !id) {
    const lines: string[] = [];
    logUserErrors(userErrors, (line) => lines.push(line.trim()));
    throw new StopError(`fileCreate failed for ${upload.name}: ${lines.join('; ') || 'no file returned'}`);
  }
  return waitUntilReady(adminGraphql, id, upload, sleep);
}

function manifestEntry(upload: PlannedUpload, node: FileNode): UploadedImage {
  return {
    filename: upload.filename,
    sha256: upload.sha256,
    fileId: node.id ?? '',
    url: node.image?.url ?? '',
    width: node.image?.width ?? null,
    height: node.image?.height ?? null,
  };
}

/** Runs the image upload and returns the process exit code. */
export function uploadBlogImages(deps: ImageScriptDeps): Promise<number> {
  const {argv, env, fetchImpl, draftsDir, imagesDir, log} = deps;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  return runScript(log, async () => {
    const write = parseMode(argv);
    const environment = readEnvironment(env);
    const drafts = await loadDrafts(draftsDir);
    const manifest: ImageManifest = await loadManifest(imagesDir);
    const scan = scanImageFiles(await readFolder(imagesDir), drafts);

    const uploads: PlannedUpload[] = [];
    const current: ValidImage[] = [];
    for (const image of scan.valid) {
      const sha256 = createHash('sha256').update(await readFile(join(imagesDir, image.name))).digest('hex').slice(0, 16);
      if (manifest.files[image.stem]?.sha256 === sha256) {
        current.push(image);
      } else {
        uploads.push({...image, sha256, filename: shopifyFilename(image.stem, sha256, image.extension), alt: slotAlt(drafts, image.handle, image.slotId)});
      }
    }

    log(`Mode: ${write ? 'WRITE (uploads images, updates the articles that use them)' : 'dry run (no uploads, no changes)'}`);
    log(`Images folder: ${imagesDir}`);
    log(`Slots: ${scan.valid.length + scan.missing.length + scan.invalid.length}, images found: ${scan.valid.length}, missing: ${scan.missing.length}, invalid: ${scan.invalid.length}, unexpected files: ${scan.unexpected.length}`);
    for (const {name, reason} of scan.invalid) log(`  invalid     ${name}: ${reason}`);
    for (const image of current) log(`  uploaded    ${image.name} (unchanged since its upload)`);
    for (const upload of uploads) log(`  new         ${upload.name} → ${upload.filename}`);
    logFolderDetails(scan, drafts, log);
    if (scan.invalid.length > 0 && write) throw new StopError('Fix or remove the invalid files first; nothing was uploaded.');

    const {adminGraphql, scopes} = await connect(environment, fetchImpl, log);
    const scoped = checkScopes(scopes, IMAGE_SCOPES, write, log);
    const blog = await findJournal(adminGraphql, log);
    const articles = await listArticles(adminGraphql, blog.id);
    const existing = new Set(articles.map((article) => article.handle));
    const withoutArticle = [...new Set(uploads.map((upload) => upload.handle))].filter((handle) => !existing.has(handle));
    if (withoutArticle.length > 0) {
      const message = `No Shopify article yet for: ${withoutArticle.join(', ')}. Run npm run blog:sync first.`;
      if (write) throw new StopError(`${message} Nothing was uploaded.`);
      log(`Warning: ${message}`);
    }

    if (!write) {
      if (scoped) {
        for (const upload of uploads) {
          const found = await findExistingFile(adminGraphql, upload);
          if (!found) log(`  upload      ${upload.filename}`);
          else if (found.kind === 'ready') log(`  reuse       ${upload.filename} (already in Shopify Files, READY)`);
          else if (found.kind === 'pending') {
            log(`  wait        ${upload.filename} (already in Shopify Files, ${found.node.fileStatus ?? 'processing'}; a write run waits for it)`);
          } else log(`  failed      ${upload.filename} (in Shopify Files with status FAILED: ${fileErrorText(found.node)}; a write run stops here)`);
        }
      }
      // Same rule as a write run: articles with a new image, or with a recorded image not yet placed.
      const withImages = handlesWithImages(manifest);
      const pending = planSync(drafts, articles, manifest).update.filter(({draft}) => withImages.has(draft.handle));
      const affected = new Set([...uploads.map((u) => u.handle), ...pending.map((p) => p.draft.handle)].filter((h) => existing.has(h)));
      log('');
      log(`To upload: ${uploads.length}`);
      log(`Articles to update after uploading: ${affected.size}`);
      log(`Slots that keep their placeholder: ${scan.missing.length + scan.invalid.length}`);
      log('');
      log('Dry run: nothing was uploaded or changed.');
      return 0;
    }

    log('');
    for (const upload of uploads) {
      const existingFile = await findExistingFile(adminGraphql, upload);
      let node: FileNode;
      if (existingFile?.kind === 'failed') {
        throw new StopError(
          `Shopify Files already has ${upload.filename} (${existingFile.node.id}) with status FAILED (${fileErrorText(existingFile.node)}). Review or delete it in Shopify Files, then rerun. No duplicate was created.`,
        );
      } else if (existingFile?.kind === 'pending') {
        log(`  waiting     ${upload.filename} (${existingFile.node.id}, ${existingFile.node.fileStatus ?? 'processing'})`);
        node = await waitUntilReady(adminGraphql, existingFile.node.id, upload, sleep);
        log(`  reused      ${upload.filename} (${existingFile.node.id}, READY)`);
      } else if (existingFile) {
        node = existingFile.node;
        log(`  reused      ${upload.filename} (${existingFile.node.id})`);
      } else {
        const bytes = new Uint8Array(await readFile(join(imagesDir, upload.name)));
        const resourceUrl = await uploadToStagedTarget(adminGraphql, fetchImpl, upload, bytes);
        node = await createFileAndWait(adminGraphql, upload, resourceUrl, sleep);
        log(`  uploaded    ${upload.filename} (${node.id}, READY)`);
      }
      // Recorded at once, so a later failure leaves a manifest that a rerun can continue from.
      manifest.files[upload.stem] = manifestEntry(upload, node);
      await saveManifest(imagesDir, manifest);
    }

    // Place the images: update managed articles that use an uploaded image.
    const withImages = handlesWithImages(manifest);
    const updates = planSync(drafts, articles, manifest).update.filter(({draft}) => withImages.has(draft.handle));
    let failures = 0;
    for (const {draft, article, fields} of updates) {
      if (!(await updateArticle(adminGraphql, draft, article, fields, manifest, log))) failures++;
    }
    log('');
    log(`Uploaded or reused: ${uploads.length}. Articles updated: ${updates.length - failures}, failed: ${failures}.`);
    log(`Slots that keep their placeholder: ${scan.missing.length}.`);
    return failures > 0 ? 1 : 0;
  });
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  process.exitCode = await uploadBlogImages({
    argv: process.argv.slice(2),
    env: process.env,
    fetchImpl: fetch,
    draftsDir: DEFAULT_DRAFTS_DIR,
    imagesDir: DEFAULT_IMAGES_DIR,
    log: (line) => process.stdout.write(`${line}\n`),
  });
}
