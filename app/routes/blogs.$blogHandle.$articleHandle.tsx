import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/blogs.$blogHandle.$articleHandle';
import {Image} from '@shopify/hydrogen';
import {ArticleByline} from '~/components/blog/ArticleByline';
import {ArticleTags} from '~/components/blog/ArticleTags';
import {RichText} from '~/components/RichText';
import {ImagePlaceholder} from '~/components/shared/ImagePlaceholder';
import {SafeHtml} from '~/components/shared/SafeHtml';
import {blogPath, contentMeta} from '~/lib/blog/content';
import {translatorFromMatches, useTranslation} from '~/lib/i18n';
import {redirectIfHandleIsLocalized} from '~/lib/redirect';

export const meta: Route.MetaFunction = ({data, matches}) => {
  const t = translatorFromMatches(matches);
  if (!data?.article) return [{title: `${t('meta.articleFallback')} | Jeweliette`}];
  const {article} = data;
  return contentMeta(
    {
      title: article.title,
      seo: article.seo,
      summary: article.excerpt,
      image: article.image,
      publishedAt: article.publishedAt,
      type: 'article',
    },
    t('meta.blogsDescription'),
  );
};

/** A published article in the active language. 404 when the blog or the article does not exist. */
export async function loader({context, request, params}: Route.LoaderArgs) {
  const {blogHandle, articleHandle} = params;
  if (!articleHandle || !blogHandle) {
    throw new Response('Not found', {status: 404});
  }

  const {blog} = await context.storefront.query(ARTICLE_QUERY, {
    variables: {blogHandle, articleHandle},
  });

  if (!blog?.articleByHandle) {
    throw new Response('Not found', {status: 404});
  }

  redirectIfHandleIsLocalized(
    request,
    {handle: articleHandle, data: blog.articleByHandle},
    {handle: blogHandle, data: blog},
  );

  return {blog: {handle: blog.handle, title: blog.title}, article: blog.articleByHandle};
}

export default function Article() {
  const {blog, article} = useLoaderData<typeof loader>();
  const t = useTranslation();

  return (
    <article className="mx-auto max-w-3xl px-[5vw] pb-24 pt-12 sm:px-0">
      <Link
        className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.16em] text-primary underline-offset-4 hover:underline"
        prefetch="intent"
        to={blogPath(blog.handle)}
      >
        <span aria-hidden="true" className="mr-2">
          ←
        </span>
        {t('blog.backToBlog', {blog: blog.title})}
      </Link>

      <header className="mt-6">
        <h1 className="font-display text-[clamp(2.25rem,5vw,3.75rem)] leading-tight text-ink">
          {article.title}
        </h1>
        <ArticleByline
          authorName={article.author?.name}
          className="mt-5 text-xs uppercase tracking-[0.16em] text-primary"
          publishedAt={article.publishedAt}
        />
        {article.excerpt ? (
          <p className="mt-6 text-lg leading-8 text-primary">{article.excerpt}</p>
        ) : null}
      </header>

      {article.image ? (
        <figure className="mt-10 aspect-video overflow-hidden bg-secondary">
          <Image
            alt={article.image.altText || article.title}
            aspectRatio="16/9"
            className="h-full w-full object-cover"
            data={article.image}
            loading="eager"
            sizes="(min-width: 768px) 768px, 100vw"
          />
        </figure>
      ) : (
        <div className="mt-10">
          <ImagePlaceholder className="aspect-video" />
        </div>
      )}

      <div className="mt-10 flow-root">
        <RichText>
          <SafeHtml html={article.contentHtml} />
        </RichText>
      </div>

      {article.tags.length > 0 ? (
        <footer className="mt-12 border-t border-line pt-8">
          <ArticleTags tags={article.tags} />
        </footer>
      ) : null}
    </article>
  );
}

// NOTE: https://shopify.dev/docs/api/storefront/latest/objects/blog#field-blog-articlebyhandle
const ARTICLE_QUERY = `#graphql
  query Article(
    $articleHandle: String!
    $blogHandle: String!
    $country: CountryCode
    $language: LanguageCode
  ) @inContext(language: $language, country: $country) {
    blog(handle: $blogHandle) {
      handle
      title
      articleByHandle(handle: $articleHandle) {
        id
        handle
        title
        excerpt
        contentHtml
        publishedAt
        tags
        author: authorV2 {
          name
        }
        image {
          id
          altText
          url
          width
          height
        }
        seo {
          description
          title
        }
      }
    }
  }
` as const;
