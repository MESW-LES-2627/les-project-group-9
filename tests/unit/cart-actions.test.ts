import {describe, expect, it, vi} from 'vitest';
import {CartForm} from '@shopify/hydrogen';
import {action, headers, loader} from '../../app/routes/cart';

type ActionArgs = Parameters<typeof action>[0];

const CART = {id: 'gid://shopify/Cart/1'};

function fakeCart() {
  const reply = vi.fn().mockResolvedValue({cart: CART, errors: [], warnings: []});
  return {
    get: vi.fn().mockResolvedValue(CART),
    removeLines: reply,
    updateDiscountCodes: reply,
    addGiftCardCodes: reply,
    removeGiftCardCodes: reply,
    updateBuyerIdentity: reply,
    setCartId: vi.fn(() => new Headers({'Set-Cookie': 'cart=1'})),
    reply,
  };
}

function cartRequest(cartAction: string, inputs: object, extra: Record<string, string> = {}) {
  const body = new FormData();
  body.set(CartForm.INPUT_NAME, JSON.stringify({action: cartAction, inputs}));
  for (const [key, value] of Object.entries(extra)) body.set(key, value);
  return new Request('https://shop.test/cart', {method: 'POST', body});
}

async function run(request: Request, cart = fakeCart()) {
  const result = (await action({
    request,
    context: {cart},
    params: {},
  } as unknown as ActionArgs)) as unknown as {
    data: Record<string, unknown>;
    init: {status: number; headers: Headers};
  };
  return {cart, status: result.init.status, headers: result.init.headers, body: result.data};
}

describe('cart action', () => {
  it('removes lines and sets the cart cookie', async () => {
    const {cart, status, headers: responseHeaders, body} = await run(
      cartRequest(CartForm.ACTIONS.LinesRemove, {lineIds: ['line-1']}),
    );

    expect(cart.removeLines).toHaveBeenCalledWith(['line-1']);
    expect(status).toBe(200);
    expect(responseHeaders.get('Set-Cookie')).toBe('cart=1');
    expect(body).toEqual({cart: CART, errors: [], warnings: [], analytics: {cartId: CART.id}});
  });

  it('adds a typed discount code to the ones already applied', async () => {
    const {cart} = await run(
      cartRequest(CartForm.ACTIONS.DiscountCodesUpdate, {discountCode: 'NEW', discountCodes: ['OLD']}),
    );
    expect(cart.updateDiscountCodes).toHaveBeenCalledWith(['NEW', 'OLD']);

    const empty = await run(
      cartRequest(CartForm.ACTIONS.DiscountCodesUpdate, {discountCode: '', discountCodes: []}),
    );
    expect(empty.cart.updateDiscountCodes).toHaveBeenCalledWith([]);
  });

  it('adds and removes gift cards', async () => {
    const added = await run(cartRequest(CartForm.ACTIONS.GiftCardCodesAdd, {giftCardCode: 'GIFT'}));
    expect(added.cart.addGiftCardCodes).toHaveBeenCalledWith(['GIFT']);

    const none = await run(cartRequest(CartForm.ACTIONS.GiftCardCodesAdd, {giftCardCode: ''}));
    expect(none.cart.addGiftCardCodes).toHaveBeenCalledWith([]);

    const removed = await run(
      cartRequest(CartForm.ACTIONS.GiftCardCodesRemove, {giftCardCodes: ['gift-1']}),
    );
    expect(removed.cart.removeGiftCardCodes).toHaveBeenCalledWith(['gift-1']);
  });

  it('updates the buyer identity', async () => {
    const {cart} = await run(
      cartRequest(CartForm.ACTIONS.BuyerIdentityUpdate, {buyerIdentity: {countryCode: 'PT'}}),
    );
    expect(cart.updateBuyerIdentity).toHaveBeenCalledWith({countryCode: 'PT'});
  });

  it('answers 303 with a Location when a redirect path is posted', async () => {
    const {status, headers: responseHeaders} = await run(
      cartRequest(CartForm.ACTIONS.LinesRemove, {lineIds: []}, {redirectTo: '/checkout-start'}),
    );
    expect(status).toBe(303);
    expect(responseHeaders.get('Location')).toBe('/checkout-start');
  });

  it('keeps the query and hash of a same-origin absolute URL as a path', async () => {
    const {status, headers: responseHeaders} = await run(
      cartRequest(CartForm.ACTIONS.LinesRemove, {lineIds: []}, {redirectTo: '/cart?step=2#top'}),
    );
    expect(status).toBe(303);
    expect(responseHeaders.get('Location')).toBe('/cart?step=2#top');
  });

  it.each([
    ['an external URL', 'https://evil.test/phish'],
    ['a protocol-relative URL', '//evil.test'],
    ['a backslash host', '/\\evil.test'],
    ['a relative path', 'checkout'],
    ['a javascript URL', 'javascript:alert(1)'],
  ])('ignores %s as redirect target and still applies the change', async (_label, redirectTo) => {
    const {cart, status, headers: responseHeaders, body} = await run(
      cartRequest(CartForm.ACTIONS.LinesRemove, {lineIds: ['line-1']}, {redirectTo}),
    );
    expect(cart.removeLines).toHaveBeenCalledWith(['line-1']);
    expect(status).toBe(200);
    expect(responseHeaders.get('Location')).toBeNull();
    expect(body.cart).toEqual(CART);
  });

  it('sends no cart cookie when the result has no cart', async () => {
    const cart = fakeCart();
    cart.reply.mockResolvedValue({cart: null, errors: [{message: 'x'}], warnings: []});
    const {headers: responseHeaders, body} = await run(
      cartRequest(CartForm.ACTIONS.LinesRemove, {lineIds: ['a']}),
      cart,
    );
    expect(cart.setCartId).not.toHaveBeenCalled();
    expect(responseHeaders.get('Set-Cookie')).toBeNull();
    expect(body.analytics).toEqual({cartId: undefined});
  });

  it('fails without an action or with an unknown one', async () => {
    const missing = new FormData();
    await expect(
      run(new Request('https://shop.test/cart', {method: 'POST', body: missing})),
    ).rejects.toThrow('No action provided');
    await expect(run(cartRequest('Explode', {}))).rejects.toThrow('Explode cart action is not defined');
  });
});

describe('cart loader and headers', () => {
  it('returns the current cart', async () => {
    const cart = fakeCart();
    expect(await loader({context: {cart}} as never)).toBe(CART);
  });

  it('forwards the action headers', () => {
    const actionHeaders = new Headers({'Set-Cookie': 'cart=1'});
    expect(headers({actionHeaders} as never)).toBe(actionHeaders);
  });
});
