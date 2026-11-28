import {useLoaderData} from 'react-router';
import type {Route} from './+types/blogs.$blogHandle._index';
import {getPaginationVariables} from '@shopify/hydrogen';
import type {ArticleItemFragment} from 'storefrontapi.generated';
import {ArticleCard} from '~/components/blog/ArticleCard';
import {PaginatedResourceSection} from '~/components/shared/PaginatedResourceSection';
import {contentMeta} from '~/lib/blog/content';
import {translatorFromMatches, useTranslation} from '~/lib/i18n';
import {redirectIfHandleIsLocalized} from '~/lib/redirect';

const ARTICLES_PER_PAGE = 9;

export const meta: Route.MetaFunction = ({data, matches}) => {
  const t = translatorFromMatches(matches);
  if (!data?.blog) return [{title: `${t('meta.blogs')} | Jeweliette`}];
  return contentMeta(
    {title: data.blog.title, seo: data.blog.seo, type: 'website'},
    t('meta.blogsDescription'),
  );
};

/** One page of a blog's articles, newest first, in the active language. 404 when the blog does not exist. */
export async function loader({context, request, params}: Route.LoaderArgs) {
  if (!params.blogHandle) {
    throw new Response('Not found', {status: 404});
  }
  const paginationVariables = getPaginationVariables(request, {
    pageBy: ARTICLES_PER_PAGE,
  });

  const {blog} = await context.storefront.query(BLOG_QUERY, {
    variables: {blogHandle: params.blogHandle, ...paginationVariables},
  });

  if (!blog) {
    throw new Response('Not found', {status: 404});
  }

  redirectIfHandleIsLocalized(request, {handle: params.blogHandle, data: blog});

  return {blog};
}

export default function Blog() {
  const {blog} = useLoaderData<typeof loader>();
  const t = useTranslation();
  const isEmpty =
    blog.articles.nodes.length === 0 && !blog.articles.pageInfo.hasPreviousPage;

  return (
    <section className="mx-auto max-w-[1400px] px-[4vw] pb-20 pt-12">
      <header className="mb-12 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-primary">
          {t('blog.eyebrow')}
        </p>
        <h1 className="mt-4 font-display text-[clamp(2.5rem,5vw,4rem)] leading-none">
          {blog.title}
        </h1>
      </header>

      {isEmpty ? (
        <p className="py-16 text-center text-primary">{t('blog.empty')}</p>
      ) : (
        <PaginatedResourceSection<ArticleItemFragment>
          ariaLabel={t('blog.articles')}
          connection={blog.articles}
          resourcesClassName="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3"
        >
          {({node: article, index}) => (
            <ArticleCard
              article={article}
              key={article.id}
              loading={index < 3 ? 'eager' : 'lazy'}
            />
          )}
        </PaginatedResourceSection>
      )}
    </section>
  );
}

// NOTE: https://shopify.dev/docs/api/storefront/latest/objects/blog
const BLOG_QUERY = `#graphql
  query Blog(
    $language: LanguageCode
    $country: CountryCode
    $blogHandle: String!
    $first: Int
    $last: Int
    $startCursor: String
    $endCursor: String
  ) @inContext(language: $language, country: $country) {
    blog(handle: $blogHandle) {
      title
      handle
      seo {
        title
        description
      }
      articles(
        first: $first,
        last: $last,
        before: $startCursor,
        after: $endCursor,
        sortKey: PUBLISHED_AT,
        reverse: true
      ) {
        nodes {
          ...ArticleItem
        }
        pageInfo {
          hasPreviousPage
          hasNextPage
          endCursor
          startCursor
        }
      }
    }
  }
  fragment ArticleItem on Article {
    id
    handle
    title
    excerpt
    publishedAt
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
    blog {
      handle
    }
  }
` as const;
