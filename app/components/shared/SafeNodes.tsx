import {createElement, Fragment, type ReactNode} from 'react';
import {ImagePlaceholder} from '~/components/shared/ImagePlaceholder';
// Types only: this module must not pull the parser into the client bundle.
import type {
  FigureLayout,
  FigureRatio,
  SafeElement,
  SafeNode,
} from '~/lib/safe-html';

/** React prop names for the HTML attributes `parseSafeHtml` can keep. */
const PROP_NAMES: Record<string, string> = {
  colspan: 'colSpan',
  rowspan: 'rowSpan',
};

/** `data-layout` → classes. Floats only from `md` up; on phones every figure is full width. */
const LAYOUT_CLASSES: Record<FigureLayout, string> = {
  wide: 'lg:-mx-24',
  inline: 'md:float-right md:mb-4 md:ml-8 md:mt-2 md:w-2/5',
  half: 'md:float-left md:mb-4 md:mr-8 md:mt-2 md:w-1/2',
  pair: 'grid grid-cols-1 gap-4 sm:grid-cols-2 sm:[&>figcaption]:col-span-2',
};

/** `data-ratio` → aspect-ratio classes, listed literally so Tailwind generates them. */
const RATIO_CLASSES: Record<FigureRatio, string> = {
  '16:9': 'aspect-video',
  '21:9': 'aspect-[21/9]',
  '3:2': 'aspect-[3/2]',
  '4:3': 'aspect-[4/3]',
  '1:1': 'aspect-square',
  '4:5': 'aspect-[4/5]',
  '3:4': 'aspect-[3/4]',
};

const DEFAULT_RATIO: FigureRatio = '16:9';

function attributeProps(
  node: SafeElement,
  key: number,
): Record<string, string | number> {
  const props: Record<string, string | number> = {key};
  for (const [name, value] of Object.entries(node.attrs)) {
    props[PROP_NAMES[name] ?? name] = value;
  }
  return props;
}

function hasText(nodes: SafeNode[]): boolean {
  return nodes.some((node) =>
    node.type === 'text' ? node.text.trim().length > 0 : hasText(node.children),
  );
}

/**
 * A figure block. A slot figure (`data-image-slot`) without an image renders an
 * empty box with the slot's aspect ratio, hidden from assistive technology;
 * the whole figure is hidden when it has no caption either.
 */
function renderFigure(node: SafeElement, key: number): ReactNode {
  const layout = node.attrs['data-layout'] as FigureLayout | undefined;
  const ratio =
    (node.attrs['data-ratio'] as FigureRatio | undefined) ?? DEFAULT_RATIO;
  const isSlot = node.attrs['data-image-slot'] !== undefined;
  const ratioClass =
    isSlot || node.attrs['data-ratio'] ? RATIO_CLASSES[ratio] : '';
  const hasImage = node.children.some(
    (child) => child.type === 'element' && child.tag === 'img',
  );
  const isEmptySlot = isSlot && !hasImage;

  const children = node.children.map((child, index) => {
    if (child.type === 'element' && child.tag === 'img') {
      return createElement('img', {
        ...attributeProps(child, index),
        className:
          `h-auto w-full bg-secondary object-cover ${ratioClass}`.trim(),
      });
    }
    return renderNode(child, index);
  });
  if (isEmptySlot) {
    children.unshift(
      createElement(ImagePlaceholder, {
        key: 'placeholder',
        className: ratioClass,
      }),
    );
  }

  const props = attributeProps(node, key);
  if (layout) props.className = LAYOUT_CLASSES[layout];
  const hasCaption = node.children.some(
    (child) =>
      child.type === 'element' &&
      child.tag === 'figcaption' &&
      hasText(child.children),
  );
  if (isEmptySlot && !hasCaption) {
    props['aria-hidden'] = 'true';
  }
  return createElement('figure', props, ...children);
}

function renderNode(node: SafeNode, key: number): ReactNode {
  if (node.type === 'text') return node.text;
  if (node.tag === 'figure') return renderFigure(node, key);
  const props = attributeProps(node, key);
  return node.children.length > 0
    ? createElement(node.tag, props, ...node.children.map(renderNode))
    : createElement(node.tag, props);
}

/**
 * Renders nodes already produced by `parseSafeHtml` (for example on the server,
 * so the page does not ship the parser): React builds every element and
 * escapes every text node, so nothing is injected as markup.
 */
export function SafeNodes({nodes}: {nodes: SafeNode[]}) {
  return createElement(Fragment, null, ...nodes.map(renderNode));
}
