import type {APIResponse, PlaywrightWorkerArgs} from '@playwright/test';

export type ApiResult = {
  status: number;
  json: unknown;
  headers: ReturnType<APIResponse['headers']>;
};

/**
 * POSTs JSON to an `api.*` route from its own request context.
 *
 * Rejected POSTs (401/403) are answered before their body is read. The local
 * MiniOxygen preview server then resets the next request on that keep-alive
 * connection (ECONNRESET; curl shows the same), and a `Connection: close`
 * request header did not stop Playwright from reusing it. A fresh context per
 * POST means no connection is shared.
 */
export async function postJson(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  path: string,
  data: unknown,
  headers: Record<string, string> = {},
): Promise<ApiResult> {
  const context = await playwright.request.newContext({baseURL});
  try {
    const response = await context.post(path, {data, headers});
    return {
      status: response.status(),
      json: await response.json(),
      headers: response.headers(),
    };
  } finally {
    await context.dispose();
  }
}

/**
 * Sends a URL-encoded form to a page action from its own request context, for
 * the same reason as {@link postJson}: a rejected request leaves a keep-alive
 * connection that the preview server resets. Returns the status only.
 */
export async function sendForm(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  path: string,
  form: Record<string, string>,
  {method = 'POST', headers = {}}: {method?: string; headers?: Record<string, string>} = {},
): Promise<number> {
  const context = await playwright.request.newContext({baseURL});
  try {
    const response = await context.fetch(path, {method, form, headers, maxRedirects: 0});
    return response.status();
  } finally {
    await context.dispose();
  }
}
