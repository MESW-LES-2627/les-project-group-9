import {formatList, useLocale, useTranslation} from '~/lib/i18n';
import type {CareProfileView, ProductCare} from '~/lib/care/care';

/**
 * Care instructions accordion of the product page (US-077). Shows the approved
 * profile assigned to the product, an approved general fallback, or a request
 * to contact the store; it never shows unapproved or code-written advice.
 * Profile text is Shopify content, rendered as plain text.
 */
export function CareInstructions({care}: {care: ProductCare}) {
  const t = useTranslation();
  return (
    <details className="group py-2" data-care-status={care.status}>
      {/* min-h in px: the root font is 14px, so rem sizes fall short of 44px. */}
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between text-[11px] uppercase tracking-widest [&::-webkit-details-marker]:hidden">
        {t('product.care.title')}
        <span aria-hidden="true" className="group-open:hidden">
          +
        </span>
        <span aria-hidden="true" className="hidden group-open:inline">
          −
        </span>
      </summary>
      <div className="mt-2 space-y-4 pb-2 leading-7 text-primary">
        {care.status === 'contact' ? (
          <p>{t('product.care.contact')}</p>
        ) : (
          <CareProfile profile={care.profile} isFallback={care.status === 'fallback'} />
        )}
      </div>
    </details>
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
      {isFallback ? <p>{t('product.care.fallbackIntro')}</p> : null}
      {!isFallback && profile.materials.length > 0 ? (
        <p>
          {t('product.care.appliesTo', {
            materials: formatList(profile.materials, tag),
          })}
        </p>
      ) : null}
      <dl className="space-y-4">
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
    <div>
      <dt className="text-[11px] uppercase tracking-widest text-ink">
        {label}
      </dt>
      {/* One text node: a blank line between paragraphs, no HTML from Shopify. */}
      <dd className="mt-1 whitespace-pre-line break-words">
        {paragraphs.join('\n\n')}
      </dd>
    </div>
  );
}
