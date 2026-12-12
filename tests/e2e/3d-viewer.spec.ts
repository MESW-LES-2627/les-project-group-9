import {expect, test, type Page} from '@playwright/test';
import {productLinks} from './support/catalog';

// The CI catalog (mock.shop) has no 3D models, so the viewer test skips there;
// it runs against a store with a Model3d product (see docs/testing.md).

// The scan waits for each page's image gate and the model may take up to 60s
// to load (below); the default 30s test timeout is shorter than those waits.
test.describe.configure({timeout: 120_000});

/** How many collection products to inspect before declaring a feature absent. */
const MAX_PRODUCTS = 20;

const SHOW_3D = 'Show the 3D view';

/** The first collection product whose page offers the 3D entry, or null. */
async function findProduct(
  page: Page,
  withModel: boolean,
): Promise<string | null> {
  const hrefs = await productLinks(page);

  for (const href of hrefs.slice(0, MAX_PRODUCTS)) {
    await page.goto(href);
    // The 3D entry is server-rendered, so it is present before hydration;
    // the <model-viewer> element itself only appears after the chunk loads.
    const has3dEntry =
      (await page.getByRole('button', {name: SHOW_3D}).count()) > 0;
    if (has3dEntry === withModel) return href;
  }

  return null;
}

type CameraState = {orbit: string; fieldOfView: number};

/** Reads model-viewer's camera, or null while its API is not available. */
async function readCamera(page: Page): Promise<CameraState | null> {
  return page.evaluate(() => {
    const viewer = document.querySelector('model-viewer') as {
      getCameraOrbit?: () => unknown;
      getFieldOfView?: () => unknown;
    } | null;
    if (!viewer?.getCameraOrbit || !viewer.getFieldOfView) return null;
    return {
      orbit: String(viewer.getCameraOrbit()),
      fieldOfView: Number(viewer.getFieldOfView()),
    };
  });
}

async function cameraOf(page: Page): Promise<CameraState> {
  const camera = await readCamera(page);
  if (!camera) throw new Error('model-viewer exposes no camera API');
  return camera;
}

test('a product with a 3D model opens on the photos and the 3D entry shows the viewer', async ({
  page,
}) => {
  const href = await findProduct(page, true);

  test.skip(!href, 'The active catalog has no product with a 3D model');

  // The page opens on the photos (owner decision, 2026-11-26, overriding
  // US-011's AC1); the viewer is opt-in through the 3D entry.
  await expect(page.locator('model-viewer')).toHaveCount(0);

  const entry = page.getByRole('button', {name: SHOW_3D});
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(entry).toHaveAttribute('aria-current', 'true');

  const viewer = page.locator('model-viewer');
  await expect(viewer).toBeAttached({timeout: 20_000});
  await expect(viewer).toHaveAttribute('src', /\.(glb|gltf)($|\?)/);

  // The model really loads (AC1): model-viewer exposes `loaded`.
  await page.waitForFunction(
    () => Boolean(document.querySelector('model-viewer')?.loaded),
    null,
    {timeout: 60_000},
  );

  const box = await viewer.boundingBox();
  if (!box) throw new Error('The viewer has no layout box');
  expect(box.width).toBeGreaterThan(0);
  expect(box.height).toBeGreaterThan(0);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  // AC2: dragging rotates the model around.
  const before = await cameraOf(page);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 160, cy + 60, {steps: 12});
  await page.mouse.up();
  await expect
    .poll(async () => (await cameraOf(page)).orbit)
    .not.toBe(before.orbit);

  // AC2: the wheel zooms in on the model (a smaller field of view).
  const beforeZoom = await cameraOf(page);
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, -240);
  await expect
    .poll(async () => (await cameraOf(page)).fieldOfView)
    .toBeLessThan(beforeZoom.fieldOfView);

  // Going back to a photo replaces the viewer (when the product has photos).
  const firstPhoto = page.getByRole('button', {name: /^Show image 1 of/});
  if ((await firstPhoto.count()) > 0) {
    await firstPhoto.click();
    await expect(page.locator('model-viewer')).toHaveCount(0);
  }
});

test('a model that fails to load falls back to the gallery', async ({page}) => {
  const href = await findProduct(page, true);

  test.skip(!href, 'The active catalog has no product with a 3D model');
  if (!href) return;

  // Hold the model request until the viewer is on the page, so its error
  // listener is attached before the failure is dispatched.
  let releaseModel: () => void = () => {};
  const modelRequested = new Promise<void>((resolve) => {
    releaseModel = resolve;
  });
  await page.route(/\.(glb|gltf)(\?|$)/, async (route) => {
    await modelRequested;
    await route.abort();
  });

  await page.goto(href);
  await page.getByRole('button', {name: SHOW_3D}).click();
  await expect(page.locator('model-viewer')).toBeAttached({timeout: 20_000});
  releaseModel();

  // US-013: the gallery comes back and no error is visible to the shopper.
  await expect(page.locator('model-viewer')).toHaveCount(0);
  await expect(page.getByRole('button', {name: SHOW_3D})).toHaveCount(0);
  await expect(
    page.getByRole('main').getByRole('img').first(),
  ).toBeVisible();
  await expect(page.getByRole('main').getByText(/error/i)).toHaveCount(0);
});

test('a product without a model keeps the image gallery', async ({page}) => {
  const href = await findProduct(page, false);

  test.skip(!href, 'Every inspected product has a 3D model; nothing to compare');

  await expect(page.locator('model-viewer')).toHaveCount(0);
  await expect(page.getByRole('button', {name: SHOW_3D})).toHaveCount(0);
  // Scoped to the page content so the header logo cannot satisfy it.
  await expect(
    page.getByRole('main').getByRole('img').first(),
  ).toBeVisible();
});
