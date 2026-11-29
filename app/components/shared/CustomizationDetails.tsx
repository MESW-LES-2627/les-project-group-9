import {useTranslation, type MessageKey} from '~/lib/i18n';
import {
  customizationLineDetails,
  type CustomizationField,
} from '~/lib/customization';

const CUSTOMIZATION_LABEL_KEYS = {
  gemColor: 'product.detail.gemColor',
  engraving: 'product.customize.engraving',
} as const satisfies Record<CustomizationField, MessageKey>;

type CustomizationDetailsProps = {
  /** Cart line or order line attributes; other keys are ignored. */
  attributes?: ReadonlyArray<{key: string; value?: string | null}> | null;
  className?: string;
};

/**
 * The shopper's gem colour and engraving, with translated labels. Used by the
 * shopping bag and the account order page; the engraving keeps the case it was
 * typed in. Renders nothing when the line has no customization.
 */
export function CustomizationDetails({
  attributes,
  className = 'mt-2 space-y-1 text-xs',
}: CustomizationDetailsProps) {
  const t = useTranslation();
  const details = customizationLineDetails(attributes);
  if (!details.length) return null;

  return (
    <dl className={className}>
      {details.map(({field, value}) => (
        <div key={field} className="flex flex-wrap gap-x-1">
          <dt className="uppercase tracking-wider text-primary">
            {t(CUSTOMIZATION_LABEL_KEYS[field])}
          </dt>
          <dd className="break-words text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
