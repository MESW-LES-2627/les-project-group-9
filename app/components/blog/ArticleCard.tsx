import {Link} from 'react-router';
import {Image} from '@shopify/hydrogen';
import type {ArticleItemFragment} from 'storefrontapi.generated';
import {ArticleByline} from '~/components/blog/ArticleByline';
import {ImagePlaceholder} from '~/components/shared/ImagePlaceholder';
import {articlePath} from '~/lib/blog/content';

type Props = {
  article: ArticleItemFragment;
  loading?: HTMLImageElement['loading'];
};

/** Article teaser for a blog listing: image, title, date, author and excerpt. */
export function ArticleCard({article, loading}: Props) {
  return (
    <article className="group relative flex flex-col">
      <div className="aspect-video overflow-hidden bg-secondary">
        {article.image ? (
          <Image
            alt={article.image.altText || article.title}
            aspectRatio="16/9"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            data={article.image}
            loading={loading}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          />
        ) : (
          <ImagePlaceholder className="h-full" />
        )}
      </div>
      <ArticleByline
        authorName={article.author?.name}
        className="mt-5 text-xs uppercase tracking-[0.16em] text-primary"
        publishedAt={article.publishedAt}
      />
      <h2 className="mt-3 font-display text-2xl leading-tight text-ink">
        {/* The link covers the whole card, so the card is one large touch target. */}
        <Link
          className="after:absolute after:inset-0"
          prefetch="intent"
          to={articlePath(article.blog.handle, article.handle)}
        >
          {article.title}
        </Link>
      </h2>
      {article.excerpt ? (
        <p className="mt-3 line-clamp-3 text-sm leading-7 text-primary">
          {article.excerpt}
        </p>
      ) : null}
    </article>
  );
}
