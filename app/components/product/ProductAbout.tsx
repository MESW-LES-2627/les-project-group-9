import type {SafeNode} from '~/lib/safe-html';
import {useTranslation} from '~/lib/i18n';
import {SafeNodes} from '~/components/shared/SafeNodes';

/**
 * "About this piece" (US-079): the Shopify description, sanitized on the
 * server (lib/safe-html) and rendered as nodes, with its first paragraph set
 * as a lead. Nothing is shown without a description.
 */
export function ProductAbout({description}: {description: SafeNode[]}) {
  const t = useTranslation();
  if (!description.length) return null;
  return (
    <section
      aria-labelledby="product-about-heading"
      className="mt-16 border-t border-line pt-12 lg:mt-24"
    >
      <div className="grid gap-6 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-4">
          <p className="text-[11px] uppercase tracking-[0.2em] text-primary">
            {t('product.description')}
          </p>
          <h2 id="product-about-heading" className="mt-2 font-display text-3xl">
            {t('product.about')}
          </h2>
        </div>
        <div
          data-description=""
          className="max-w-[64ch] text-[15px] leading-8 text-bark lg:col-span-8 [&>p:first-child]:mb-5 [&>p:first-child]:font-display [&>p:first-child]:text-xl [&>p:first-child]:leading-9 [&>p:first-child]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-4 [&_ul]:space-y-1.5"
        >
          <SafeNodes nodes={description} />
        </div>
      </div>
    </section>
  );
}
