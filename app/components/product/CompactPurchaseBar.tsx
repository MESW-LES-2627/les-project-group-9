import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import type {MoneyV2} from '@shopify/hydrogen/storefront-api-types';
import {ProductPrice} from '~/components/product/ProductPrice';
import {useTranslation} from '~/lib/i18n';

type Props = {
  /** The one Add to bag button (ProductForm); the bar forwards clicks to it. */
  addButtonRef: RefObject<HTMLButtonElement>;
  title: string;
  /** The selected variant's title, or null for a product without options. */
  variantTitle: string | null;
  price?: MoneyV2;
  compareAtPrice?: MoneyV2 | null;
  available: boolean;
  /** Compact material and colour selectors, shown on desktop only. */
  selectors?: ReactNode;
};

/**
 * Compact purchase bar of the product page (US-079), fixed to the bottom of
 * the viewport. It appears once the Add to bag button is out of view above
 * (page scroll, or the purchase panel's own scroll on desktop), watched with
 * an IntersectionObserver, and hides again when the button is back.
 *
 * It holds no purchase logic: its button clicks the real Add to bag button,
 * so the allergen warning, the cart drawer and the disabled, "Sold out" and
 * "Adding…" states all come from ProductForm and AddToBagGuard; the bar only
 * mirrors that button's label and disabled state.
 *
 * While it shows it reserves its own height (body padding,
 * scroll-padding-bottom and --pdp-bar-h for the sticky panel), so it never
 * covers the footer or a focused element. While hidden it is inert.
 */
export function CompactPurchaseBar({
  addButtonRef,
  title,
  variantTitle,
  price,
  compareAtPrice,
  available,
  selectors,
}: Props) {
  const t = useTranslation();
  const barRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [mirror, setMirror] = useState({label: '', disabled: true});

  useEffect(() => {
    const button = addButtonRef.current;
    if (!button) return;

    const sync = () =>
      setMirror({label: button.textContent ?? '', disabled: button.disabled});
    sync();
    const mutations = new MutationObserver(sync);
    mutations.observe(button, {
      attributes: true,
      childList: true,
      characterData: true,
      subtree: true,
    });

    if (typeof IntersectionObserver === 'undefined') {
      return () => mutations.disconnect();
    }
    const observer = new IntersectionObserver(([entry]) => {
      // Above the viewport, not below it: the shopper has scrolled past it.
      setVisible(
        !entry.isIntersecting &&
          entry.boundingClientRect.top < window.innerHeight / 2,
      );
    });
    observer.observe(button);
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, [addButtonRef]);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar || !visible) return;
    const root = document.documentElement;
    const reserve = () => {
      const height = `${bar.offsetHeight}px`;
      document.body.style.paddingBottom = height;
      root.style.scrollPaddingBottom = `calc(${height} + 16px)`;
      root.style.setProperty('--pdp-bar-h', height);
    };
    reserve();
    const resize =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(reserve);
    resize?.observe(bar);
    return () => {
      resize?.disconnect();
      document.body.style.paddingBottom = '';
      root.style.scrollPaddingBottom = '';
      root.style.removeProperty('--pdp-bar-h');
    };
  }, [visible]);

  return (
    <div
      ref={barRef}
      role="region"
      aria-label={t('product.quickBuy')}
      aria-hidden={visible ? undefined : true}
      // React 18 has no `inert` prop; an empty attribute sets it.
      {...(visible ? {} : ({inert: ''} as Record<string, string>))}
      data-compact-bar={visible ? 'shown' : 'hidden'}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper transition-transform duration-200 ease-out motion-reduce:transition-none ${
        visible ? 'translate-y-0' : 'translate-y-full'
      }`}
    >
      <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-[4vw] py-2 lg:gap-8 lg:px-[2.5vw]">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base leading-tight">
            {title}
          </p>
          <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-primary">
            <span className="shrink-0 text-ink sm:hidden">
              <ProductPrice price={price} compareAtPrice={compareAtPrice} />
            </span>
            {variantTitle ? (
              <span className="truncate">{variantTitle}</span>
            ) : null}
            <span aria-hidden="true">·</span>
            <span className="shrink-0">
              {available ? t('product.inStock') : t('product.soldOut')}
            </span>
          </div>
        </div>
        {selectors ? (
          <div className="hidden lg:block" data-compact-selectors="">
            {selectors}
          </div>
        ) : null}
        <div className="hidden text-base sm:block">
          <ProductPrice price={price} compareAtPrice={compareAtPrice} />
        </div>
        <button
          type="button"
          disabled={mirror.disabled}
          onClick={() => addButtonRef.current?.click()}
          className="flex min-h-[48px] shrink-0 items-center justify-center rounded-[4px] bg-primary px-6 text-xs font-medium uppercase tracking-widest text-white transition-colors hover:bg-bark disabled:cursor-not-allowed disabled:opacity-50 lg:min-w-[220px]"
        >
          {mirror.label}
        </button>
      </div>
    </div>
  );
}
