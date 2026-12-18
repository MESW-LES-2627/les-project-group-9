import type {AdminClient, MetaobjectNode} from '~/lib/ratings/admin-client.server';
import {
  FIXTURE_REVIEWS,
  FIXTURE_STAR_ONLY,
  FIXTURE_UPDATED_AT,
  fixtureHasReviews,
} from './reviews-data';

// Stands in for app/lib/ratings/admin-client.server.ts in the E2E build only
// (see reviews-fixture-plugin.ts). It answers the two public listings with
// fixed records in Shopify's shape; it never opens a connection.

export {RatingStoreError, readAdminConfig} from '~/lib/ratings/admin-client.server';

const LAST_PAGE = {hasNextPage: false, endCursor: null};

/** Replaces the real client; needs no credentials. */
export function createAdminClient(): AdminClient {
  return {
    async request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
      const productId = /"(gid:[^"]+)"/.exec(String(variables.query))?.[1] ?? '';
      const reviews = fixtureHasReviews(productId) ? FIXTURE_REVIEWS : [];
      const nodes = query.includes('ProductRatings')
        ? ratingNodes(productId, reviews.length ? [...reviews.map((r) => r.rating), ...FIXTURE_STAR_ONLY] : [])
        : reviews.map((review, index) => commentNode(productId, review, index));
      return {metaobjects: {nodes, pageInfo: LAST_PAGE}} as T;
    },
  };
}

function ratingNodes(productId: string, ratings: number[]) {
  return ratings.map((rating) => ({
    productId: {value: productId},
    rating: {value: String(rating)},
  }));
}

function commentNode(
  productId: string,
  review: (typeof FIXTURE_REVIEWS)[number],
  index: number,
): MetaobjectNode {
  const number = String(index + 1).padStart(4, '0');
  const [customerId, orderId] = review.demo
    ? [`demo-customer-${number}`, `demo-order-${number}`]
    : [`gid://shopify/Customer/${number}`, `gid://shopify/Order/${number}`];
  return {
    id: `gid://shopify/Metaobject/${number}`,
    handle: `comment-fixture-${number}`,
    updatedAt: FIXTURE_UPDATED_AT,
    capabilities: {publishable: {status: review.draft ? 'DRAFT' : 'ACTIVE'}},
    fields: [
      {key: 'customer_id', value: customerId},
      {key: 'order_id', value: orderId},
      {key: 'product_id', value: productId},
      {key: 'rating', value: String(review.rating)},
      {key: 'comment', value: review.text},
      ...(review.submittedAt ? [{key: 'submitted_at', value: review.submittedAt}] : []),
    ],
  };
}
