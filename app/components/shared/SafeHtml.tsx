import {createElement, Fragment, type ReactNode} from 'react';
import {parseSafeHtml, type SafeNode} from '~/lib/safe-html';

/** React prop names for the HTML attributes `parseSafeHtml` can keep. */
const PROP_NAMES: Record<string, string> = {colspan: 'colSpan', rowspan: 'rowSpan'};

function renderNodes(nodes: SafeNode[]): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === 'text') return node.text;
    const props: Record<string, string | number> = {key: index};
    for (const [name, value] of Object.entries(node.attrs)) {
      props[PROP_NAMES[name] ?? name] = value;
    }
    return node.children.length > 0
      ? createElement(node.tag, props, ...renderNodes(node.children))
      : createElement(node.tag, props);
  });
}

/**
 * Renders Shopify rich text through the allow list in `lib/safe-html.ts`:
 * React builds every element and escapes every text node, so no HTML from the
 * source is injected as markup.
 */
export function SafeHtml({html}: {html: string | null | undefined}) {
  return createElement(Fragment, null, ...renderNodes(parseSafeHtml(html)));
}
