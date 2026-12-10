import {CareInstructions} from '~/components/product/CareInstructions';
import type {ProductCare} from '~/lib/care/care';
import {useTranslation} from '~/lib/i18n';

type Props = {
  /** Shopify description HTML; the section is hidden when `hasDescription` is false. */
  descriptionHtml: string;
  hasDescription: boolean;
  details: Array<{label: string; value: string}>;
  materials: Array<{handle: string; label: string}>;
  care: ProductCare;
  className?: string;
};

/**
 * The product page accordions: Description, Details, Shipping, Materials and
 * Care. Rendered in the purchase panel on the standard page and in the
 * "Details & care" band of the story layout (US-079); the content is the same.
 */
export function ProductDetailsAccordions({
  descriptionHtml,
  hasDescription,
  details,
  materials,
  care,
  className = '',
}: Props) {
  const t = useTranslation();

  return (
    <div className={`divide-y divide-line border-y border-line text-sm ${className}`}>
      {hasDescription ? (
        <details open className="group py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] uppercase tracking-widest [&::-webkit-details-marker]:hidden">
            {t('product.description')}
            <span aria-hidden="true" className="group-open:hidden">
              +
            </span>
            <span aria-hidden="true" className="hidden group-open:inline">
              −
            </span>
          </summary>
          <div
            className="prose-sm mt-4 leading-7 text-primary [&_p]:mb-3"
            dangerouslySetInnerHTML={{__html: descriptionHtml}}
          />
        </details>
      ) : null}

      {details.length > 0 ? (
        <details className="group py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs uppercase tracking-widest [&::-webkit-details-marker]:hidden">
            {t('product.details')}
            <span aria-hidden="true" className="group-open:hidden">
              +
            </span>
            <span aria-hidden="true" className="hidden group-open:inline">
              −
            </span>
          </summary>

          <dl className="mt-5 space-y-3 text-sm">
            {details.map(({label, value}) => (
              <div
                key={label}
                className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4"
              >
                <dt className="text-primary">{label}</dt>
                <dd className="break-words text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}

      <details className="group py-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] uppercase tracking-widest [&::-webkit-details-marker]:hidden">
          {t('product.shipping')}
          <span aria-hidden="true" className="group-open:hidden">
            +
          </span>
          <span aria-hidden="true" className="hidden group-open:inline">
            −
          </span>
        </summary>
        <p className="mt-4 leading-7 text-primary">
          {t('product.shippingText')}
        </p>
      </details>

      {materials.length > 0 ? (
        <details className="group py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] uppercase tracking-widest [&::-webkit-details-marker]:hidden">
            {t('product.materials')}
            <span aria-hidden="true" className="group-open:hidden">
              +
            </span>
            <span aria-hidden="true" className="hidden group-open:inline">
              −
            </span>
          </summary>
          <ul className="mt-4 space-y-1 leading-7 text-primary">
            {materials.map((material) => (
              <li key={material.handle}>{material.label}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <CareInstructions care={care} />
    </div>
  );
}
