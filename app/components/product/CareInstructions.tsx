import {formatList, useLocale, useTranslation} from '~/lib/i18n';
import type {CareProfileView, ProductCare} from '~/lib/care/care';
import {ProductDisclosure} from '~/components/product/ProductDisclosure';

/**
 * Care instructions section of the product page (US-077; presentation US-079:
 * a ProductDisclosure with plain topics and dividers). Shows the approved
 * profile assigned to the product, an approved general fallback, or a request
 * to contact the store; it never shows unapproved or code-written advice.
 * Profile text is Shopify content, rendered as plain text.
 */
export function CareInstructions({care}: {care: ProductCare}) {
  const t = useTranslation();
  return (
    <ProductDisclosure
      icon="sparkle"
      label={t('product.care.title')}
      data={{'data-care-status': care.status}}
    >
      {care.status === 'contact' ? (
        <p>{t('product.care.contact')}</p>
      ) : (
        <CareProfile
          profile={care.profile}
          isFallback={care.status === 'fallback'}
        />
      )}
    </ProductDisclosure>
  );
}

function CareProfile({
  profile,
  isFallback,
}: {
  profile: CareProfileView;
  isFallback: boolean;
}) {
  const t = useTranslation();
  const {tag} = useLocale();
  return (
    <>
      {isFallback ? (
        <p className="text-primary">{t('product.care.fallbackIntro')}</p>
      ) : null}
      {!isFallback && profile.materials.length > 0 ? (
        <p className="text-primary">
          {t('product.care.appliesTo', {
            materials: formatList(profile.materials, tag),
          })}
        </p>
      ) : null}
      <dl className="mt-2 divide-y divide-line/70">
        {profile.sections.map(({key, paragraphs}) => (
          <CareTopic
            key={key}
            label={t(`product.care.section.${key}`)}
            paragraphs={paragraphs}
          />
        ))}
        {profile.waterGuidance ? (
          <CareTopic
            label={t('product.care.waterGuidance')}
            paragraphs={profile.waterGuidance}
          />
        ) : null}
      </dl>
    </>
  );
}

function CareTopic({label, paragraphs}: {label: string; paragraphs: string[]}) {
  return (
    <div className="py-3">
      <dt className="font-semibold text-ink">{label}</dt>
      {/* One text node: a blank line between paragraphs, no HTML from Shopify. */}
      <dd className="mt-0.5 whitespace-pre-line break-words">
        {paragraphs.join('\n\n')}
      </dd>
    </div>
  );
}
