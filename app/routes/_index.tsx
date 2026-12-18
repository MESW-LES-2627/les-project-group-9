import {Link, useLoaderData} from 'react-router';
import {Image} from '@shopify/hydrogen';
import type {Route} from './+types/_index';
import {translatorFromMatches, useTranslation} from '~/lib/i18n';
import {ProductItem} from '~/components/product/ProductItem';
import {ProductSlideshow} from '~/components/product/ProductSlideshow';
import {RecommendedProducts} from '~/components/product/RecommendedProducts';
import {HeroEnhancer} from '~/components/home/HeroEnhancer';
import {ScrollRail} from '~/components/shared/ScrollRail';
import {
  JEWELIETTE_PRODUCT_CARD_FRAGMENT,
} from '~/lib/jeweliette-catalog';
import {HIDE_PERSONALIZATION_ADDON_QUERY} from '~/lib/personalization-addon';

export const meta: Route.MetaFunction = ({matches}) => {
  const t = translatorFromMatches(matches);
  return [
    {title: t('meta.homeTitle')},
    {name: 'description', content: t('meta.homeDescription')},
  ];
};

export async function loader({context}: Route.LoaderArgs) {
  const result = await context.storefront.query(HOME_QUERY, {
    variables: {productQuery: HIDE_PERSONALIZATION_ADDON_QUERY},
  });

  function findCollection(name: string) {
    const resource = result.contentMenu?.items.find(
      (item) =>
        item.title.trim().toLowerCase() === name.toLowerCase(),
    )?.resource;

    return resource?.__typename === 'Collection'
      ? resource
      : null;
  }

  const hero = findCollection('Hero');
  const featured = findCollection('Featured');
  const story = findCollection('Story');

  return {
    hero,
    story,
    topSellingProducts: result.topSellingProducts.nodes,
    featuredProducts: featured
      ? featured.products.nodes
      : result.topSellingProducts.nodes,
    featuredUrl: featured
      ? `/collections/${featured.handle}`
      : '/collections/all',
    fallbackProducts: result.topSellingProducts.nodes,
    collections: result.collections.nodes,
  };
}

export default function Homepage() {
  const {
    hero,
    story,
    topSellingProducts,
    featuredProducts,
    featuredUrl,
    fallbackProducts,
    collections,
  } = useLoaderData<typeof loader>();
  const t = useTranslation();

  const heroUrl = hero
    ? `/collections/${hero.handle}`
    : '/collections/all';

  const heroImage =
    hero?.image ??
    hero?.products.nodes[0]?.featuredImage ??
    fallbackProducts[0]?.featuredImage;

  const storyUrl = story
    ? `/collections/${story.handle}`
    : '/collections/all';

  const storyImage =
    story?.image ??
    story?.products.nodes[0]?.featuredImage ??
    fallbackProducts[1]?.featuredImage ??
    heroImage;

  return (
    <div className="overflow-x-clip">
      <section
        data-hero=""
        className="grid bg-secondary tablet:min-h-[min(620px,calc(100svh-90px))] tablet:grid-cols-[43%_57%]"
      >
        <HeroEnhancer />

        <div className="order-1 flex flex-col items-start justify-center px-[5vw] py-14 tablet:py-24">
          <p className="hero-rise text-xs font-medium uppercase tracking-[0.2em] text-bark">
            {t('home.eyebrow')}
          </p>

          <h1 className="hero-rise hero-rise-1 mt-6 max-w-[8ch] font-display text-[clamp(2.75rem,5vw,4.5rem)] font-medium leading-[0.9] tracking-[-0.05em] text-ink">
            {t('home.titleStart')}{' '}
            <em className="text-primary">{t('home.titleEmphasis')}</em>
          </h1>

          <p className="hero-rise hero-rise-2 mt-8 max-w-[38ch] text-base leading-7 text-bark">
            {t('home.intro')}
          </p>

          <div className="hero-rise hero-rise-3 mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
            <Link
              to={heroUrl}
              prefetch="intent"
              className="inline-flex min-h-[50px] items-center justify-between gap-10 bg-primary px-6 text-xs font-medium uppercase tracking-widest text-white transition-colors hover:bg-bark"
            >
              {t('home.exploreCollection')}
              <span aria-hidden="true">↗</span>
            </Link>

            <Link
              to={featuredUrl}
              prefetch="intent"
              className="inline-flex min-h-11 items-center gap-2 border-b border-ink text-xs uppercase tracking-widest text-ink transition-colors hover:text-bark"
            >
              {t('home.exploreFeatured')}
              <span aria-hidden="true">↗</span>
            </Link>
          </div>

          <a
            href="#featured"
            className="hero-rise hero-rise-3 group mt-8 inline-flex min-h-[44px] items-center gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-bark transition-colors hover:text-primary"
          >
            {t('home.discoverEdit')}
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-300 group-hover:translate-y-0.5"
            >
              ↓
            </span>
          </a>
        </div>

        {topSellingProducts.length ? (
          <ProductSlideshow products={topSellingProducts} />
        ) : (
          <Link
            to={heroUrl}
            prefetch="intent"
            aria-label={
              hero
                ? t('home.exploreTitle', {title: hero.title})
                : t('home.exploreAll')
            }
            className="group relative order-2 block min-h-[max(72svh,520px)] overflow-hidden bg-primary/10 tablet:min-h-0"
          >
            {heroImage ? (
              <span data-hero-media="" className="absolute inset-0 block overflow-hidden">
                <Image
                  data={heroImage}
                  alt={
                    heroImage.altText ||
                    hero?.title ||
                    t('home.heroAlt')
                  }
                  loading="eager"
                  fetchPriority="high"
                  sizes="(min-width: 800px) 57vw, 100vw"
                  className="animate-hero-reveal absolute inset-0 h-full w-full object-cover transition-transform duration-[1400ms] group-hover:scale-[1.025]"
                />
              </span>
            ) : null}

            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-ink/45 to-transparent"
            />

            <span className="absolute bottom-6 left-6 block max-w-[80%] border border-white/40 bg-paper/[0.92] px-6 py-5 text-primary shadow-stack backdrop-blur-md">
              <span className="block text-[10px] font-medium uppercase tracking-[0.18em]">
                {t('home.edit')}
              </span>

              <span className="mt-2 block font-display text-2xl text-ink">
                {hero?.title || t('home.editFallback')}
              </span>
            </span>
          </Link>
        )}
      </section>

      <div className="flex min-h-14 flex-wrap items-center justify-around gap-4 bg-primary px-6 py-4 text-xs uppercase tracking-[0.18em] text-white">
        <span>{t('home.madeToLayer')}</span>
        <span aria-hidden="true" className="landing-spark">✦</span>
        <span>{t('home.everydayFavorites')}</span>
        <span aria-hidden="true" className="landing-spark">✦</span>
        <span>{t('home.uniquelyYours')}</span>
      </div>

      <section
        id="featured"
        className="scroll-mt-[90px] px-[5vw] py-14 tablet:py-20"
        aria-labelledby="featured-heading"
      >
        <div className="mb-12 flex items-end justify-between gap-6">
          <div className="landing-reveal">
            <p className="text-xs uppercase tracking-[0.2em] text-primary">
              {t('home.selection')}
            </p>

            <h2
              id="featured-heading"
              className="mt-4 font-display text-[clamp(1.875rem,3vw,2.75rem)] leading-none tracking-tight"
            >
              {t('home.coveted')}
            </h2>
          </div>

          <Link
            to={featuredUrl}
            className="hidden min-h-11 items-center gap-2 border-b border-ink text-xs uppercase tracking-widest sm:inline-flex"
          >
            {t('home.viewAll')}
            <span aria-hidden="true">↗</span>
          </Link>
        </div>

        {featuredProducts.length ? (
          <div
            className={`-mx-[5vw] flex snap-x snap-mandatory gap-4 overflow-x-auto px-[5vw] pb-4 [scrollbar-width:none] tablet:mx-0 tablet:grid tablet:gap-x-6 tablet:gap-y-12 tablet:overflow-visible tablet:px-0 tablet:pb-0 [&::-webkit-scrollbar]:hidden ${
              featuredProducts.length === 1
                ? 'tablet:grid-cols-1 tablet:max-w-[460px]'
                : featuredProducts.length === 2
                  ? 'tablet:grid-cols-2'
                  : featuredProducts.length === 3
                    ? 'tablet:grid-cols-2 lg:grid-cols-3'
                    : 'tablet:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr] lg:items-start'
            }`}
          >
            {featuredProducts.map((product, index) => (
              <div
                key={product.id}
                data-landing-reveal={String(Math.min(index + 1, 4))}
                className={`landing-card-reveal w-[74vw] max-w-[320px] shrink-0 snap-start tablet:w-auto tablet:max-w-none ${
                  featuredProducts.length === 4
                    ? index === 1
                      ? 'lg:mt-10'
                      : index === 2
                        ? 'lg:mt-20'
                        : index === 3
                          ? 'lg:mt-10'
                          : ''
                    : ''
                }`}
              >
                <ProductItem product={product} featured={index === 0} />
              </div>
            ))}
          </div>
        ) : (
          <div className="border-y border-line py-12">
            <h3 className="font-display text-2xl">
              {t('home.emptyTitle')}
            </h3>

            <p className="mt-3 text-sm text-primary">
              {t('home.emptyText')}
            </p>
          </div>
        )}

        <Link
          to={featuredUrl}
          className="mt-10 inline-flex min-h-11 items-center border-b border-ink text-xs uppercase tracking-widest sm:hidden"
        >
          {t('home.viewAll')}
        </Link>
      </section>

      <RecommendedProducts className="px-[5vw] py-14 tablet:py-20" />

      <section
        data-story=""
        className="story-stage grid bg-primary text-white tablet:grid-cols-[52%_48%]"
      >
        <div className="relative min-h-[50svh] overflow-hidden bg-secondary">
          {storyImage ? (
            <span data-story-media="" className="story-image absolute inset-0 block">
              <Image
                data={storyImage}
                alt={
                  storyImage.altText ||
                  story?.title ||
                  t('home.storyAlt')
                }
                loading="lazy"
                sizes="(min-width: 800px) 52vw, 100vw"
                className="absolute inset-0 h-full w-full object-cover"
              />
            </span>
          ) : null}

          <span
            aria-hidden="true"
            className="story-spark pointer-events-none absolute right-5 top-5 select-none font-display text-2xl text-paper/80"
          >
            ✦
          </span>
        </div>

        <div className="flex flex-col items-start justify-center px-[5vw] py-12 tablet:py-16">
          <p
            data-story-rise="1"
            className="story-rise text-xs uppercase tracking-[0.2em] text-cream"
          >
            {t('home.makeItYours')}
          </p>

          <h2
            data-story-rise="2"
            className="story-rise mt-6 max-w-[9ch] font-display text-[clamp(2.25rem,4vw,3.5rem)] leading-none tracking-tight"
          >
            {t('home.oneOfOne')}
          </h2>

          <p
            data-story-rise="3"
            className="story-rise mt-7 max-w-[36ch] text-base leading-7 text-white/85"
          >
            {story?.description ||
              t('home.storyText')}
          </p>

          <Link
            data-story-rise="4"
            to={storyUrl}
            prefetch="intent"
            className="story-rise group mt-9 inline-flex min-h-[50px] items-center justify-between gap-10 bg-paper px-6 text-xs font-medium uppercase tracking-widest text-primary transition-colors hover:bg-secondary"
          >
            {t('home.discoverCollection')}
            <span
              aria-hidden="true"
              className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1 group-focus-visible:-translate-y-1 group-focus-visible:translate-x-1"
            >
              ↗
            </span>
          </Link>
        </div>
      </section>

      {collections.length ? (
        <section
          className="px-[5vw] py-14 tablet:py-20"
          aria-labelledby="collections-heading"
        >
          <div className="landing-reveal">
            <p className="text-xs uppercase tracking-[0.2em] text-primary">
              {t('catalog.nextFavorite')}
            </p>

            <h2
              id="collections-heading"
              className="mt-4 font-display text-[clamp(1.875rem,3vw,2.75rem)] leading-none tracking-tight"
            >
              {t('home.exploreCollections')}
            </h2>
          </div>

          <ScrollRail
            label={t('home.exploreCollections')}
            className="mt-10"
            railClassName="-mx-[5vw] px-[5vw] scroll-px-[5vw]"
          >
            {collections.map((collection, index) => {
              const image =
                collection.image ??
                collection.products.nodes[0]?.featuredImage;

              return (
                <Link
                  key={collection.id}
                  to={`/collections/${collection.handle}`}
                  prefetch="intent"
                  className="group block w-[72vw] max-w-[300px] shrink-0 snap-start sm:w-[44vw] tablet:w-[34vw] lg:w-[26vw] xl:w-[22vw]"
                >
                  <div className="relative aspect-[4/5] overflow-hidden bg-secondary">
                    {image ? (
                      <Image
                        data={image}
                        alt={image.altText || collection.title}
                        loading="lazy"
                        sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 72vw"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04] group-focus-visible:scale-[1.04]"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center px-4 text-center font-display text-xl text-primary">
                        {collection.title}
                      </div>
                    )}

                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-ink/45 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100"
                    />

                    <span
                      aria-hidden="true"
                      className="absolute left-4 top-4 bg-paper/90 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-primary"
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="mt-4 flex items-start justify-between gap-4">
                    <h3 className="font-display text-xl leading-tight transition-colors group-hover:text-bark">
                      {collection.title}
                    </h3>
                    <span
                      aria-hidden="true"
                      className="mt-1 text-sm transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-focus-visible:-translate-y-0.5 group-focus-visible:translate-x-0.5"
                    >
                      ↗
                    </span>
                  </div>
                </Link>
              );
            })}
          </ScrollRail>
        </section>
      ) : null}

      <section className="grid border-t border-line bg-paper px-[5vw] py-12 tablet:grid-cols-3 tablet:py-16">
        {[
          [t('home.detailsTitle'), t('home.detailsText')],
          [t('home.madeToLayer'), t('home.layerText')],
          [t('common.yourSelection'), t('home.selectionText')],
        ].map(([title, text], index) => (
          <article
            key={title}
            className={`py-7 tablet:px-8 ${
              index > 0
                ? 'border-t border-line tablet:border-l tablet:border-t-0'
                : ''
            }`}
          >
            <p className="text-xs tracking-widest text-primary">
              {String(index + 1).padStart(2, '0')}
            </p>

            <h2 className="mt-4 font-display text-2xl">
              {title}
            </h2>

            <p className="mt-3 text-sm leading-7 text-primary">
              {text}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}

const HOME_QUERY = `#graphql
  ${JEWELIETTE_PRODUCT_CARD_FRAGMENT}

  fragment JewelietteHomeCollection on Collection {
    id
    title
    handle
    description

    image {
      id
      url
      altText
      width
      height
    }

    products(first: 4) {
      nodes {
        ...JewelietteProductCard
      }
    }
  }

  query JewelietteHome(
    $country: CountryCode
    $language: LanguageCode
    $productQuery: String
  ) @inContext(country: $country, language: $language) {
    contentMenu: menu(handle: "home-content") {
      items {
        title

        resource {
          __typename

          ... on Collection {
            ...JewelietteHomeCollection
          }
        }
      }
    }

    collections(first: 8, sortKey: TITLE) {
      nodes {
        ...JewelietteHomeCollection
      }
    }

    topSellingProducts: products(
      first: 4
      sortKey: BEST_SELLING
      query: $productQuery
    ) {
      nodes {
        ...JewelietteProductCard
      }
    }
  }
` as const;