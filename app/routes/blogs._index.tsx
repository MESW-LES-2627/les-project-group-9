import {Link, useLoaderData} from 'react-router';
import type {Route} from './+types/blogs._index';
import {getPaginationVariables} from '@shopify/hydrogen';
import type {BlogsQuery} from 'storefrontapi.generated';
import {PaginatedResourceSection} from '~/components/shared/PaginatedResourceSection';
import {blogPath} from '~/lib/blog/content';
import {translatorFromMatches, useTranslation} from '~/lib/i18n';

type BlogNode = BlogsQuery['blogs']['nodes'][0];

export const meta: Route.MetaFunction = ({matches}) => {
  const t = translatorFromMatches(matches);
  return [
    {title: `${t('meta.blogs')} | Jeweliette`},
    {name: 'description', content: t('meta.blogsDescription')},
  ];
};

/** The shop's blogs, in the active language. */
export async function loader({context, request}: Route.LoaderArgs) {
  const paginationVariables = getPaginationVariables(request, {pageBy: 10});

  const {blogs} = await context.storefront.query(BLOGS_QUERY, {
    variables: {...paginationVariables},
  });

  return {blogs};
}

export default function Blogs() {
  const {blogs} = useLoaderData<typeof loader>();
  const t = useTranslation();
  const isEmpty = blogs.nodes.length === 0 && !blogs.pageInfo.hasPreviousPage;

  return (
    <section className="mx-auto max-w-[1400px] px-[4vw] pb-20 pt-12">
      <header className="mb-12 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-primary">
          {t('blog.eyebrow')}
        </p>
        <h1 className="mt-4 font-display text-[clamp(2.5rem,5vw,4rem)] leading-none">
          {t('meta.blogs')}
        </h1>
      </header>

      {isEmpty ? (
        <p className="py-16 text-center text-primary">{t('blog.blogsEmpty')}</p>
      ) : (
        <PaginatedResourceSection<BlogNode>
          ariaLabel={t('meta.blogs')}
          connection={blogs}
          resourcesClassName="mx-auto grid max-w-3xl gap-4"
        >
          {({node: blog}) => (
            <Link
              className="flex min-h-11 items-center justify-between gap-4 border-b border-line py-6 font-display text-3xl text-ink"
              key={blog.handle}
              prefetch="intent"
              to={blogPath(blog.handle)}
            >
              <h2>{blog.title}</h2>
              <span aria-hidden="true">↗</span>
            </Link>
          )}
        </PaginatedResourceSection>
      )}
    </section>
  );
}

// NOTE: https://shopify.dev/docs/api/storefront/latest/objects/blog
const BLOGS_QUERY = `#graphql
  query Blogs(
    $country: CountryCode
    $endCursor: String
    $first: Int
    $language: LanguageCode
    $last: Int
    $startCursor: String
  ) @inContext(country: $country, language: $language) {
    blogs(
      first: $first,
      last: $last,
      before: $startCursor,
      after: $endCursor
    ) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      nodes {
        title
        handle
      }
    }
  }
` as const;
