import {expect, test, type Page} from '@playwright/test';
import {productLinks} from './support/catalog';
import {waitForProductPage} from './support/product';

// The CI catalog (mock.shop) has no 3D models, so the viewer test skips there;
// it runs against a store with a Model3d product (see docs/testing.md).

// The scan waits for each page's image gate and the model may take up to 60s
// to load (below); the default 30s test timeout is shorter than those waits.
test.describe.configure({timeout: 120_000});

/** How many collection products to inspect before declaring a feature absent. */
const MAX_PRODUCTS = 20;

const SHOW_3D = 'Show the 3D view';
const ROTATE = 'Rotate in 3D';
const UNSUPPORTED_COLOR =
  'This option cannot be previewed in 3D. Showing the default finish.';

/** The first collection product whose page offers the 3D entry, or null. */
async function findProduct(
  page: Page,
  withModel: boolean,
): Promise<string | null> {
  const hrefs = await productLinks(page);

  for (const href of hrefs.slice(0, MAX_PRODUCTS)) {
    await page.goto(href);
    // Behind the image gate the page is aria-hidden; wait so role queries see it.
    await waitForProductPage(page);
    // The 3D tile and its Rotate button are server-rendered, so they are
    // present before hydration; <model-viewer> only appears when asked for.
    const has3dEntry =
      (await page.getByRole('button', {name: ROTATE}).count()) > 0;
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

type MaterialState = {factor: number[]; textured: boolean};

/** Reads the first model material's base colour, or null before it loads. */
async function readMaterial(page: Page): Promise<MaterialState | null> {
  return page.evaluate(() => {
    const viewer = document.querySelector('model-viewer') as {
      model?: {
        materials?: Array<{
          pbrMetallicRoughness?: {
            baseColorFactor: ReadonlyArray<number>;
            baseColorTexture: {texture: unknown} | null;
          };
        }>;
      };
    } | null;
    const pbr = viewer?.model?.materials?.[0]?.pbrMetallicRoughness;
    if (!pbr) return null;
    return {
      factor: [...pbr.baseColorFactor],
      textured: Boolean(pbr.baseColorTexture?.texture),
    };
  });
}

test('a product with a 3D model opens on the photos and its tile loads the viewer on demand', async ({
  page,
}) => {
  let modelRequests = 0;
  page.on('request', (request) => {
    if (/\.(glb|gltf)(\?|$)/.test(request.url())) modelRequests += 1;
  });

  const href = await findProduct(page, true);

  test.skip(!href, 'The active catalog has no product with a 3D model');

  // US-015 (AC1): the photo, name and price are ready before any 3D work.
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await expect(page.getByRole('group', {name: 'Price'})).toBeVisible();
  await expect(
    page.getByRole('main').getByRole('img').first(),
  ).toBeVisible();
  expect(modelRequests).toBe(0);

  // The page opens on the photos; the viewer is opt-in (owner decision,
  // 2026-11-26) and, since US-079, lives in its own gallery tile.
  await expect(page.locator('model-viewer')).toHaveCount(0);

  // The rail's 3D entry (desktop) scrolls to the tile.
  const entry = page.getByRole('button', {name: SHOW_3D});
  if (await entry.count()) {
    await entry.click();
    await expect(page.locator('[data-kind="model"]')).toBeInViewport();
  }

  await page.getByRole('button', {name: ROTATE}).click();

  const viewer = page.locator('model-viewer');
  await expect(viewer).toBeAttached({timeout: 20_000});
  await expect(viewer).toHaveAttribute('src', /\.(glb|gltf)($|\?)/);
  // US-079/US-014: wheel zoom is blocked in the page, but touch pinch stays enabled.
  await expect(viewer).toHaveAttribute('touch-action', 'pan-y');
  expect(await viewer.getAttribute('disable-zoom')).toBeNull();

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

  // US-079 (D3): the wheel over the model scrolls the page; the zoom stays.
  const beforeWheel = await cameraOf(page);
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, 240);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(scrollBefore);
  expect((await cameraOf(page)).fieldOfView).toBe(beforeWheel.fieldOfView);

  // The photos stay in the gallery next to the model.
  await expect(
    page.getByRole('main').getByRole('img').first(),
  ).toBeAttached();
});

test('the 3D model follows the selected metal and returns to its own material', async ({
  page,
}) => {
  const href = await findProduct(page, true);

  test.skip(!href, 'The active catalog has no product with a 3D model');
  if (!href) return;

  // Metal options are shown as material values. No value is named here: the
  // first one is the metal the model was made in (docs/product-page.md), and
  // a value that is not a known metal shows the "cannot be previewed" message.
  const group = page
    .locator('[data-purchase-panel] fieldset')
    .filter({has: page.locator('[data-material-value]')})
    .first();
  const radios = group.locator('input[type="radio"]');
  const count = await radios.count();
  test.skip(count < 2, 'The 3D product has no second metal');
  const choose = async (index: number) => {
    await radios.nth(index).locator('xpath=ancestor::label[1]').click();
    await expect(radios.nth(index)).toBeChecked();
  };
  const unsupported = page.getByText(UNSUPPORTED_COLOR);

  // Start on the default, whatever variant the page opened on.
  if (!(await radios.first().isChecked())) await choose(0);

  await page.getByRole('button', {name: ROTATE}).click();
  await expect(page.locator('model-viewer')).toBeAttached({timeout: 20_000});
  await page.waitForFunction(
    () => Boolean(document.querySelector('model-viewer')?.loaded),
    null,
    {timeout: 60_000},
  );
  const original = await readMaterial(page);
  expect(original).not.toBeNull();

  let changed = false;
  for (let index = 1; index < count && !changed; index++) {
    if (await radios.nth(index).isDisabled()) continue;
    await choose(index);
    if (await unsupported.isVisible()) continue;
    await expect
      .poll(async () => await readMaterial(page))
      .not.toEqual(original);
    changed = true;
  }
  test.skip(!changed, 'No other value of the 3D product is a known metal');

  await choose(0);
  await expect.poll(async () => await readMaterial(page)).toEqual(original);
});

test('shows a loading indicator while the 3D view loads and keeps the page usable', async ({
  page,
}) => {
  const href = await findProduct(page, true);

  test.skip(!href, 'The active catalog has no product with a 3D model');
  if (!href) return;

  let releaseModel: () => void = () => {};
  const modelRequested = new Promise<void>((resolve) => {
    releaseModel = resolve;
  });
  await page.route(/\.(glb|gltf)(\?|$)/, async (route) => {
    await modelRequested;
    await route.continue();
  });

  await page.getByRole('button', {name: ROTATE}).click();
  await expect(page.locator('model-viewer')).toBeAttached({timeout: 20_000});

  // US-015 (AC2): a loading indicator stays while the model downloads.
  const loading = page.getByRole('status', {name: 'Loading the 3D view…'});
  await expect(loading).toBeVisible();

  // The rest of the page stays visible and interactive.
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await expect(page.getByRole('group', {name: 'Price'})).toBeVisible();
  const addToBag = page
    .locator('[data-purchase-panel]')
    .getByRole('button', {name: /^(Add to bag|Sold out)$/});
  await expect(addToBag).toBeVisible();
  if (await addToBag.isEnabled()) {
    await addToBag.focus();
    await expect(addToBag).toBeFocused();
  }

  releaseModel();
  await page.waitForFunction(
    () => Boolean(document.querySelector('model-viewer')?.loaded),
    null,
    {timeout: 60_000},
  );
  await expect(loading).toHaveCount(0);
});

test('touch drag rotates the model and pinch zooms it', async ({browser}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: {width: 390, height: 844},
    locale: 'en-US',
  });
  const page = await context.newPage();
  try {
    const href = await findProduct(page, true);
    test.skip(!href, 'The active catalog has no product with a 3D model');
    if (!href) return;

    await page.getByRole('button', {name: ROTATE}).click();
    const viewer = page.locator('model-viewer');
    await expect(viewer).toBeAttached({timeout: 20_000});
    await page.waitForFunction(
      () => Boolean(document.querySelector('model-viewer')?.loaded),
      null,
      {timeout: 60_000},
    );

    const box = await viewer.boundingBox();
    if (!box) throw new Error('The viewer has no layout box');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const client = await context.newCDPSession(page);

    const beforeDrag = await cameraOf(page);
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{x: cx, y: cy, id: 1}],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{x: cx + 80, y: cy + 20, id: 1}],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect
      .poll(async () => (await cameraOf(page)).orbit)
      .not.toBe(beforeDrag.orbit);

    const beforePinch = await cameraOf(page);
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        {x: cx - 40, y: cy, id: 1},
        {x: cx + 40, y: cy, id: 2},
      ],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {x: cx - 80, y: cy, id: 1},
        {x: cx + 80, y: cy, id: 2},
      ],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect
      .poll(async () => (await cameraOf(page)).fieldOfView)
      .not.toBe(beforePinch.fieldOfView);
  } finally {
    await context.close();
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
  await page.getByRole('button', {name: ROTATE}).click();
  await expect(page.locator('model-viewer')).toBeAttached({timeout: 20_000});
  releaseModel();

  // US-013: the 3D tile and its rail entry go away and no error is visible.
  await expect(page.locator('model-viewer')).toHaveCount(0);
  await expect(page.locator('[data-kind="model"]')).toHaveCount(0);
  await expect(page.getByRole('button', {name: SHOW_3D})).toHaveCount(0);
  await expect(
    page.getByRole('main').getByRole('img').first(),
  ).toBeVisible();
  await expect(page.getByRole('main').getByText(/error/i)).toHaveCount(0);
});

test('a product card shows a 3D marker when the product has a model', async ({
  page,
}) => {
  const href = await findProduct(page, true);

  test.skip(!href, 'The active catalog has no product with a 3D model');
  if (!href) return;

  await page.goto('/collections/all');
  const card = page
    .locator('article')
    .filter({has: page.locator(`a[href="${href}"]`)})
    .first();
  await expect(card).toBeVisible();
  await expect(card.getByText('3D', {exact: true})).toBeVisible();
});

test('a product card has no 3D marker when the product has no model', async ({
  page,
}) => {
  const href = await findProduct(page, false);

  test.skip(!href, 'Every inspected product has a 3D model; nothing to compare');
  if (!href) return;

  await page.goto('/collections/all');
  const card = page
    .locator('article')
    .filter({has: page.locator(`a[href="${href}"]`)})
    .first();
  await expect(card).toBeVisible();
  await expect(card.getByText('3D', {exact: true})).toHaveCount(0);
});

test('a product without a model keeps the image gallery', async ({page}) => {
  const href = await findProduct(page, false);

  test.skip(!href, 'Every inspected product has a 3D model; nothing to compare');

  await expect(page.locator('model-viewer')).toHaveCount(0);
  await expect(page.getByRole('button', {name: SHOW_3D})).toHaveCount(0);
  await expect(page.getByRole('button', {name: ROTATE})).toHaveCount(0);
  // Scoped to the page content so the header logo cannot satisfy it.
  await expect(
    page.getByRole('main').getByRole('img').first(),
  ).toBeVisible();
});
