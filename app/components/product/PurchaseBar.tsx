import type {ReactNode, RefObject} from 'react';
import {Money} from '~/components/shared/Money';
import {useTranslation} from '~/lib/i18n';

type PurchaseBarProps = {
  visible: boolean;
  barRef: RefObject<HTMLDivElement>;
  price?: {amount?: string | null; currencyCode?: string | null} | null;
  /** Selected variant name and/or availability, already translated or Shopify content. */
  detail: string | null;
  /** The bar's submit button, rendered by `ProductForm` inside its own cart form. */
  children: ReactNode;
};

/**
 * Fixed phone purchase bar of the story layout (US-079): price, the selected
 * variant and a second submit button of the same cart form. It is never shown
 * where the desktop panel is pinned (`rail-pinned:hidden`). While hidden it is
 * `invisible`, so it is out of the tab order and the accessibility tree.
 * It sits below dialogs, the cart drawer and the header (z-45).
 */
export function PurchaseBar({
  visible,
  barRef,
  price,
  detail,
  children,
}: PurchaseBarProps) {
  const t = useTranslation();
  return (
    <div
      ref={barRef}
      role="group"
      aria-label={t('product.purchaseBar')}
      data-purchase-bar
      data-visible={visible}
      className={`fixed inset-x-0 bottom-0 z-[45] flex items-center gap-3 border-t border-line bg-paper px-[4vw] pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] transition-transform duration-200 rail-pinned:hidden ${
        visible ? 'translate-y-0' : 'invisible translate-y-full'
      }`}
    >
      <div className="min-w-0 flex-1 text-xs leading-snug text-primary">
        {price ? <Money data={price} className="block text-sm text-ink" /> : null}
        {detail ? <span className="block truncate">{detail}</span> : null}
      </div>
      <div className="w-[min(12rem,45vw)] shrink-0">{children}</div>
    </div>
  );
}
