import {useId} from 'react';
import {useTranslation} from '~/lib/i18n';

/** An article's Shopify tags as a list with a visible label; renders nothing without tags. */
export function ArticleTags({tags}: {tags: string[]}) {
  const t = useTranslation();
  const labelId = useId();
  const visible = tags.map((tag) => tag.trim()).filter(Boolean);
  if (visible.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span
        className="text-xs uppercase tracking-[0.12em] text-primary"
        id={labelId}
      >
        {t('blog.tags')}
      </span>
      <ul aria-labelledby={labelId} className="flex flex-wrap gap-2">
        {visible.map((tag) => (
          <li
            className="border border-line px-3 py-1 text-xs uppercase tracking-[0.12em] text-primary"
            key={tag}
          >
            {tag}
          </li>
        ))}
      </ul>
    </div>
  );
}
