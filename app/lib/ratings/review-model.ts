/**
 * Identifiers of the stored rating and comment records (US-058 to US-061),
 * shared by the storefront and the local demo review scripts.
 *
 * No `~/` imports: the scripts load this file with Node's type stripping.
 */

/** Metaobject definition type that holds rating records (see docs/architecture.md → Order ratings). */
export const RATING_METAOBJECT_TYPE = 'product_rating';

/** Metaobject definition type that holds comments (docs/architecture.md → Rating comments). */
export const COMMENT_METAOBJECT_TYPE = 'product_review_comment';

/**
 * Optional date and time field of a comment (US-061): when the review was
 * written. Shopify's own `updatedAt` cannot be set, so demo reviews carry
 * their date here. Comments without it use `updatedAt`.
 */
export const SUBMITTED_AT_FIELD = 'submitted_at';

/**
 * A `submitted_at` value in milliseconds since the epoch, or `NaN` when it is
 * not a date. Shopify date-times may come without an offset and are then UTC.
 */
export function submittedAtTime(value: string): number {
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`);
}

/**
 * ID prefixes of demo reviews (docs/demo-reviews.md). Real records hold Shopify
 * GIDs (`gid://shopify/…`), so these values can never match a real one.
 */
export const DEMO_CUSTOMER_PREFIX = 'demo-customer-';
export const DEMO_ORDER_PREFIX = 'demo-order-';

/** Whether a stored customer or order ID marks the record as demo data. */
export function isDemoRecord(ids: {
  customerId?: string | null;
  orderId?: string | null;
}): boolean {
  return Boolean(
    ids.customerId?.startsWith(DEMO_CUSTOMER_PREFIX) ||
    ids.orderId?.startsWith(DEMO_ORDER_PREFIX),
  );
}

/** Identifies one rating: a customer's rating of a product within one order. */
export type RatingKey = {
  customerId: string;
  orderId: string;
  productId: string;
};

/**
 * Deterministic storage key (metaobject handle) for a rating key: the same
 * customer, order and product always give the same handle, which is how the
 * store asks Shopify for one record per key (whether Shopify enforces that for
 * explicit handles is covered in docs/architecture.md → Storage). The SHA-256
 * only gives a fixed-length, handle-safe key; it is not a privacy measure, as
 * the record's fields store the IDs and the hash of known IDs can be recomputed.
 */
export async function ratingHandle(key: RatingKey): Promise<string> {
  return `rating-${await keyDigest(key)}`;
}

/**
 * Handle of the comment that belongs to a rating (US-059): the same digest as
 * {@link ratingHandle}, so there is at most one comment per rating.
 */
export async function commentHandle(key: RatingKey): Promise<string> {
  return `comment-${await keyDigest(key)}`;
}

// Changing this input orphans every saved rating: tests pin known handles.
async function keyDigest(key: RatingKey): Promise<string> {
  const input = new TextEncoder().encode(
    `${key.customerId}|${key.orderId}|${key.productId}`,
  );
  const digest = await crypto.subtle.digest('SHA-256', input);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
