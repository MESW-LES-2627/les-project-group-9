import {createElement} from 'react';
import {SafeNodes} from '~/components/shared/SafeNodes';
import {parseSafeHtml} from '~/lib/safe-html';

/**
 * Renders Shopify rich text through the allow list in `lib/safe-html.ts`:
 * React builds every element and escapes every text node, so no HTML from the
 * source is injected as markup. Layout attributes map to the fixed classes in
 * `SafeNodes`; classes from the source are never used.
 */
export function SafeHtml({html}: {html: string | null | undefined}) {
  return createElement(SafeNodes, {nodes: parseSafeHtml(html)});
}
