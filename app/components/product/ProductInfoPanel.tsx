import type {ProductCare} from '~/lib/care/care';
import {useTranslation} from '~/lib/i18n';
import {CareInstructions} from '~/components/product/CareInstructions';
import {ProductDisclosure} from '~/components/product/ProductDisclosure';

export type ProductFact = {label: string; value: string};

type Props = {
  /** Key facts with a value (empty metafields already left out). */
  facts: ProductFact[];
  /** Material labels of the selected colour. */
  materials: string[];
  care: ProductCare;
};

/**
 * The information under the purchase actions (US-079): Details (the key
 * facts), Materials, Care instructions (US-077 rules) and Shipping. A section
 * without data is not shown; Care and Shipping always are. Only existing data
 * and approved copy: no delivery, return or guarantee claims.
 */
export function ProductInfoPanel({facts, materials, care}: Props) {
  const t = useTranslation();
  return (
    <div className="border-t border-line">
      {facts.length > 0 ? (
        <ProductDisclosure icon="details" label={t('product.details')}>
          <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] gap-x-6 gap-y-1.5">
            {facts.map(({label, value}) => (
              <div key={label} className="contents">
                <dt className="text-primary">{label}</dt>
                <dd className="break-words text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </ProductDisclosure>
      ) : null}
      {materials.length > 0 ? (
        <ProductDisclosure icon="gem" label={t('product.materials')}>
          <ul>
            {materials.map((material) => (
              <li key={material}>{material}</li>
            ))}
          </ul>
        </ProductDisclosure>
      ) : null}
      <CareInstructions care={care} />
      <ProductDisclosure icon="shipping" label={t('product.shipping')}>
        <p>{t('product.shippingText')}</p>
      </ProductDisclosure>
    </div>
  );
}
