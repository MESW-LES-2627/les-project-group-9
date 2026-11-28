import {useTranslation} from '~/lib/i18n';

/** An article's Shopify tags as a labelled list; renders nothing without tags. */
export function ArticleTags({tags}: {tags: string[]}) {
  const t = useTranslation();
  const visible = tags.map((tag) => tag.trim()).filter(Boolean);
  if (visible.length === 0) return null;

  return (
    <ul aria-label={t('blog.tags')} className="flex flex-wrap gap-2">
      {visible.map((tag) => (
        <li
          className="border border-line px-3 py-1 text-xs uppercase tracking-[0.12em] text-primary"
          key={tag}
        >
          {tag}
        </li>
      ))}
    </ul>
  );
}
