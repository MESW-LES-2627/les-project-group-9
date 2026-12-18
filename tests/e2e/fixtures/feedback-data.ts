/**
 * Markers that change how the E2E feedback fixture answers (US-063), shared by
 * the fixture client and the spec. Only the fixture build knows them.
 */

/** Feedback containing this is refused, as when Shopify is unavailable. */
export const E2E_FEEDBACK_FAILURE = '[e2e-shopify-unavailable]';

/** The first handle sent for feedback containing this is answered as taken. */
export const E2E_FEEDBACK_HANDLE_TAKEN_ONCE = '[e2e-handle-taken-once]';

/** The neutral handle the feedback store must send: a prefix and a random UUID. */
export const E2E_FEEDBACK_HANDLE =
  /^feedback-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
