import {formatDate, useLocale, useTranslation} from '~/lib/i18n';

type Props = {
  publishedAt: string;
  authorName?: string | null;
  className?: string;
};

/** Publish date in the active locale and, when Shopify has one, the author. */
export function ArticleByline({publishedAt, authorName, className}: Props) {
  const t = useTranslation();
  const {tag} = useLocale();
  const author = authorName?.trim();

  return (
    <p className={className ?? 'text-xs uppercase tracking-[0.16em] text-primary'}>
      <time dateTime={publishedAt}>{formatDate(publishedAt, tag)}</time>
      {author ? (
        <>
          <span aria-hidden="true" className="mx-2">
            ·
          </span>
          <span>{t('blog.byAuthor', {author})}</span>
        </>
      ) : null}
    </p>
  );
}
