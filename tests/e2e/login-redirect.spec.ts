import {expect, test} from '@playwright/test';


test('login ignores a cross-site Referer', async ({request}) => {
  const response = await request.get('/account/login', {
    headers: {Referer: 'https://evil.example/'},
    maxRedirects: 0,
  });

  expect(response.status()).toBe(302);
  expect(response.headers().location).toBe(
    '/account/login?return_to=%2Faccount',
  );
});

test('login replaces an external return_to', async ({request}) => {
  const response = await request.get(
    '/account/login?return_to=https%3A%2F%2Fevil.example%2F',
    {maxRedirects: 0},
  );

  expect(response.status()).toBe(302);
  expect(response.headers().location).toBe(
    '/account/login?return_to=%2Faccount',
  );
});
