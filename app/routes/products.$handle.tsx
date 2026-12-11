import {Suspense, useCallback, useRef, useState} from 'react';
import {Await, Link, redirect, useLoaderData} from 'react-router';
import type {Route} from './+types/products.$handle';
import {translatorFromMatches, useTranslation} from '~/lib/i18n';
import {
  getSelectedProductOptions,
  Analytics,
  useOptimisticVariant,
  getProductOptions,
  getAdjacentAndFirstAvailableVariants,
  useSelectedOptionInUrlParam,
} from '@shopify/hydrogen';
import {ProductPrice} from '~/components/product/ProductPrice';
import {ProductForm} from '~/components/product/ProductForm';
import {ProductMediaGallery} from '~/components/product/ProductMediaGallery';
import {orderImages} from '~/lib/product-page/media';
import {ProductMediaGate} from '~/components/product/ProductMediaGate';
import {
  PRODUCT_PAGE_CONTAINER,
  PRODUCT_PAGE_GRID,
  PRODUCT_SECONDARY_ACTION,
} from '~/components/product/product-page-layout';
import {ProductItem} from '~/components/product/ProductItem';
import {AllergenBadge} from '~/components/product/AllergenBadge';
import {FavoriteButton} from '~/components/product/FavoriteButton';
import {FittingRoomButton} from '~/components/product/FittingRoomButton';
import {TryOnButton} from '~/components/product/TryOnButton';
import {CareInstructions} from '~/components/product/CareInstructions';
import {
  ProductRatingLink,
  ProductReviews,
  ProductReviewsLoading,
} from '~/components/product/ProductReviews';
import {loadProductReviews} from '~/lib/ratings/product-reviews.server';
import {loadProductCare} from '~/lib/care/care.server';
import {JEWELIETTE_CARE_PROFILE_FRAGMENT} from '~/lib/care/care';
import {redirectIfHandleIsLocalized} from '~/lib/redirect';
import {
  JEWELIETTE_MATERIAL_METAFIELD_FRAGMENT,
  JEWELIETTE_PRODUCT_CARD_FRAGMENT,
  formatMetafieldValue,
} from '~/lib/jeweliette-catalog';
import {materialsForColor, parseProductMaterials} from '~/lib/materials';
import {pick3dModel} from '~/lib/model3d';
import {hasHtmlContent} from '~/lib/html';
import {parseSafeHtml} from '~/lib/safe-html';
import {SafeNodes} from '~/components/shared/SafeNodes';
import {isColorOption} from '~/lib/options';
import {isRingProduct} from '~/lib/profile/ringCategory';
import {
  PRODUCT_CUSTOMIZATION_FRAGMENT,
  parseProductCustomization,
} from '~/lib/customization';
import {resolveTryOn} from '~/lib/try-on/catalog';
import {isMobileRequest} from '~/lib/try-on/device';
import {withoutPersonalizationAddon} from '~/lib/personalization-addon';

export const meta: Route.MetaFunction = ({data, matches}) => [
  {
    title: `${data?.product.title ?? translatorFromMatches(matches)('meta.productFallback')} | Jeweliette`,
  },
  {
    name: 'description',
    content: data?.product.seo.description ?? data?.product.description ?? '',
  },
  {rel: 'canonical', href: `/products/${data?.product.handle}`},
];

export async function loader(args: Route.LoaderArgs) {
  const {product} = await loadCriticalData(args);

  const recommendations = args.context.storefront
    .query(RECOMMENDATIONS_QUERY, {
      variables: {productId: product.id},
    })
    .then((result) =>
      withoutPersonalizationAddon(result.productRecommendations ?? []),
    )
    .catch(() => []);

  // Not awaited: the page renders while public reviews load (US-060).
  const reviews = loadProductReviews({
    env: args.context.env,
    productId: product.id,
    withCache: args.context.withCache,
  });

  // Awaited after the deferred queries start; only approved content is returned.
  const care = await loadProductCare(args.context.storefront, product);

  return {
    product,
    // Sanitized on the server (allow list in lib/safe-html), so the page renders
    // nodes, never raw HTML, and does not ship the parser.
    description: hasHtmlContent(product.descriptionHtml)
      ? parseSafeHtml(product.descriptionHtml)
      : [],
    care,
    customization: parseProductCustomization(product),
    recommendations,
    reviews,
    isMobile: isMobileRequest(args.request),
  };
}

async function loadCriticalData({context, params, request}: Route.LoaderArgs) {
  const {handle} = params;
  if (!handle) throw new Error('Expected product handle to be defined');

  const {product} = await context.storefront.query(PRODUCT_QUERY, {
    variables: {
      handle,
      selectedOptions: getSelectedProductOptions(request),
    },
  });

  if (!product?.id) throw new Response(null, {status: 404});

  redirectIfHandleIsLocalized(request, {handle, data: product});
  return {product};
}

export default function Product() {
  const {
    product,
    description,
    care,
    customization,
    recommendations,
    reviews,
    isMobile,
  } = useLoaderData<typeof loader>();
  const t = useTranslation();
  const [readyProductId, setReadyProductId] = useState<string | null>(null);
  const markMainImageReady = useCallback(
    () => setReadyProductId(product.id),
    [product.id],
  );
  const mediaReady =
    product.images.nodes.length === 0 || readyProductId === product.id;

  const knownVariants = getAdjacentAndFirstAvailableVariants(product);
  const selectedVariant = useOptimisticVariant(
    product.selectedOrFirstAvailableVariant,
    knownVariants,
  );
  const addButtonRef = useRef<HTMLButtonElement>(null);

  useSelectedOptionInUrlParam(selectedVariant.selectedOptions);

  // Try-on is per variant: only the selected colour may have an overlay.
  const tryOn = resolveTryOn(product, selectedVariant);

  const productOptions = getProductOptions({
    ...product,
    selectedOrFirstAvailableVariant: selectedVariant,
  });

  const model = pick3dModel(product.media.nodes);
  const collection = product.collections.nodes[0];
  const materials = parseProductMaterials(product);
  const colorOption = product.options?.find((option) =>
    isColorOption(option.name),
  );
  const selectedColor = selectedVariant?.selectedOptions?.find((option) =>
    isColorOption(option.name),
  )?.value;
  const visibleMaterials = materialsForColor(
    materials,
    colorOption?.optionValues.map((value) => value.name) ?? [],
    selectedColor,
  );

  const productDetails = [
    {label: t('product.detail.type'), value: product.productType},
    {label: t('product.detail.metal'), value: product.metal?.value},
    {label: t('product.detail.gemstone'), value: product.gemstone?.value},
    {label: t('product.detail.gemColor'), value: product.gemColor?.value},
  ]
    .map((item) => ({
      ...item,
      value: formatMetafieldValue(item.value),
    }))
    .filter((item) => item.value !== '');

  const hasDescription = description.length > 0;

  return (
    <ProductMediaGate
      ready={mediaReady}
      onTimeout={markMainImageReady}
      className={`${PRODUCT_PAGE_CONTAINER} pb-20 pt-6`}
    >
      <nav
        aria-label={t('product.breadcrumb')}
        className="mb-6 flex flex-wrap gap-2 text-[11px] uppercase tracking-widest text-primary"
      >
        <Link to="/" className="hover:text-bark">
          {t('nav.home')}
        </Link>
        {collection ? (
          <>
            <span aria-hidden="true">/</span>
            <Link
              to={`/collections/${collection.handle}`}
              className="hover:text-bark"
            >
              {collection.title}
            </Link>
          </>
        ) : null}
        <span aria-hidden="true">/</span>
        <span className="text-ink" aria-current="page">
          {product.title}
        </span>
      </nav>

      <div className={PRODUCT_PAGE_GRID} data-product-page="">
        {/* Keyed by product so media state (failed images or model) resets
            when navigating between products. */}
        <div className="min-w-0">
          <ProductMediaGallery
            key={product.id}
            images={orderImages(product.images.nodes, selectedVariant?.image)}
            title={product.title}
            model={model}
            onLeadReady={markMainImageReady}
          />
        </div>

        <div className="min-w-0">
          {/* Sticky on desktop; scrolls inside itself when taller than the
              viewport (minus the compact bar when it shows), so every control
              stays reachable. */}
          <div
            data-purchase-panel=""
            data-selected-variant-id={selectedVariant?.id}
            className="lg:sticky lg:top-[90px] lg:max-h-[calc(100svh-90px-var(--pdp-bar-h,0px)-12px)] lg:overflow-y-auto lg:px-1 lg:pb-6 [scrollbar-width:thin]"
          >
            <AllergenBadge allergens={product.allergens} className="mb-4" />

            {product.category?.name ? (
              <p className="text-[11px] uppercase tracking-[0.2em] text-primary">
                {product.category.name}
              </p>
            ) : null}
            <h1 className="mt-2 font-display text-[clamp(1.9rem,2.6vw,2.6rem)] leading-[1.1]">
              {product.title}
            </h1>
            {visibleMaterials.length > 0 ? (
              <p className="mt-2 text-sm text-primary">
                {visibleMaterials.map((material) => material.label).join(' · ')}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
              <div className="text-xl">
                <ProductPrice
                  price={selectedVariant?.price}
                  compareAtPrice={selectedVariant?.compareAtPrice}
                />
              </div>
              <Suspense fallback={null}>
                <Await resolve={reviews}>
                  {(view) => <ProductRatingLink view={view} href="#reviews" />}
                </Await>
              </Suspense>
            </div>
            <p
              className="mt-1 text-sm text-primary"
              data-availability={
                selectedVariant?.availableForSale ? 'in-stock' : 'sold-out'
              }
            >
              {selectedVariant?.availableForSale
                ? t('product.inStock')
                : t('product.soldOut')}
            </p>

            <div className="mt-5 border-t border-line pt-5">
              {/* Keyed by product so the customization choice resets on another product. */}
              <ProductForm
                key={product.id}
                allergens={product.allergens}
                productOptions={productOptions}
                selectedVariant={selectedVariant}
                knownVariants={knownVariants}
                isRing={isRingProduct(product)}
                customization={customization}
                addButtonRef={addButtonRef}
                besideAdd={
                  <FavoriteButton
                    productId={product.id}
                    title={product.title}
                    shape="square"
                  />
                }
                secondaryActions={
                  tryOn
                    ? [
                        {
                          key: 'try-on',
                          node: (
                            <TryOnButton
                              isMobile={isMobile}
                              piece={tryOn}
                              title={product.title}
                              className={PRODUCT_SECONDARY_ACTION}
                            />
                          ),
                        },
                        {
                          key: 'fitting-room',
                          node: (
                            <FittingRoomButton
                              variant="action"
                              canTryOn
                              title={product.title}
                              variantId={selectedVariant.id}
                            />
                          ),
                        },
                      ]
                    : []
                }
              />
            </div>

            <div className="mt-10 divide-y divide-line border-y border-line text-sm">
              {hasDescription ? (
                <details open className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] uppercase tracking-widest [&::-webkit-details-marker]:hidden">
                    {t('product.description')}
                    <span aria-hidden="true" className="group-open:hidden">
                      +
                    </span>
                    <span
                      aria-hidden="true"
                      className="hidden group-open:inline"
                    >
                      −
                    </span>
                  </summary>
                  <div className="prose-sm mt-4 leading-7 text-primary [&_p]:mb-3">
                    <SafeNodes nodes={description} />
                  </div>
                </details>
              ) : null}

              {productDetails.length > 0 ? (
                <details className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-xs uppercase tracking-widest [&::-webkit-details-marker]:hidden">
                    {t('product.details')}
                    <span aria-hidden="true" className="group-open:hidden">
                      +
                    </span>
                    <span
                      aria-hidden="true"
                      className="hidden group-open:inline"
                    >
                      −
                    </span>
                  </summary>

                  <dl className="mt-5 space-y-3 text-sm">
                    {productDetails.map(({label, value}) => (
                      <div
                        key={label}
                        className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4"
                      >
                        <dt className="text-primary">{label}</dt>
                        <dd className="break-words text-ink">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ) : null}

              <details className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] uppercase tracking-widest [&::-webkit-details-marker]:hidden">
                  {t('product.shipping')}
                  <span aria-hidden="true" className="group-open:hidden">
                    +
                  </span>
                  <span aria-hidden="true" className="hidden group-open:inline">
                    −
                  </span>
                </summary>
                <p className="mt-4 leading-7 text-primary">
                  {t('product.shippingText')}
                </p>
              </details>

              {visibleMaterials.length > 0 ? (
                <details className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] uppercase tracking-widest [&::-webkit-details-marker]:hidden">
                    {t('product.materials')}
                    <span aria-hidden="true" className="group-open:hidden">
                      +
                    </span>
                    <span
                      aria-hidden="true"
                      className="hidden group-open:inline"
                    >
                      −
                    </span>
                  </summary>
                  <ul className="mt-4 space-y-1 leading-7 text-primary">
                    {visibleMaterials.map((material) => (
                      <li key={material.handle}>{material.label}</li>
                    ))}
                  </ul>
                </details>
              ) : null}

              <CareInstructions care={care} />
            </div>
          </div>
        </div>
      </div>

      <div id="reviews">
        <Suspense fallback={<ProductReviewsLoading />}>
          <Await resolve={reviews}>
            {(view) => <ProductReviews view={view} />}
          </Await>
        </Suspense>
      </div>

      <Suspense fallback={null}>
        <Await resolve={recommendations}>
          {(items) =>
            items.length ? (
              <section className="mt-20" aria-labelledby="related-heading">
                <h2 id="related-heading" className="font-display text-2xl">
                  {t('product.related')}
                </h2>
                <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">
                  {items.slice(0, 4).map((item) => (
                    <ProductItem key={item.id} product={item} />
                  ))}
                </div>
              </section>
            ) : null
          }
        </Await>
      </Suspense>

      <Analytics.ProductView
        data={{
          products: [
            {
              id: product.id,
              title: product.title,
              price: selectedVariant?.price.amount || '0',
              vendor: product.vendor,
              variantId: selectedVariant?.id || '',
              variantTitle: selectedVariant?.title || '',
              quantity: 1,
            },
          ],
        }}
      />
    </ProductMediaGate>
  );
}

const PRODUCT_VARIANT_FRAGMENT = `#graphql
  fragment ProductVariant on ProductVariant {
    availableForSale
    compareAtPrice { amount currencyCode }
    id
    image { __typename id url altText width height }
    price { amount currencyCode }
    product { title handle }
    selectedOptions { name value }
    sku
    title
    unitPrice { amount currencyCode }
    tryOnOverlay: metafield(namespace: "custom", key: "try_on_overlay") {
      reference {
        ... on MediaImage { image { url } }
        ... on GenericFile { url }
      }
    }
    tryOnSize: metafield(namespace: "custom", key: "try_on_size_cm") { value }
  }
` as const;

const PRODUCT_FRAGMENT = `#graphql
  fragment Product on Product {
    id
    title
    vendor
    handle
    descriptionHtml
    description
    encodedVariantExistence
    encodedVariantAvailability
    productType
    jewelryMaterial: metafield(namespace: "shopify", key: "jewelry-material") {
      ...JewelietteMaterialMetafield
    }
    watchMaterial: metafield(namespace: "shopify", key: "watch-material") {
      ...JewelietteMaterialMetafield
    }
    metal: metafield(namespace: "custom", key: "metal") { value }
    gemstone: metafield(namespace: "custom", key: "gemstone") { value }
    gemColor: metafield(namespace: "custom", key: "gem_color") { value }
    allergens: metafield(namespace: "custom", key: "allergens") { value }
    careProfile: metafield(namespace: "jeweliette", key: "care_profile") {
      reference { ... on Metaobject { ...JewelietteCareProfile } }
    }
    ...ProductCustomizationFields
    images(first: 10) { nodes { id url altText width height } }
    media(first: 10) {
      nodes {
        __typename
        ... on Model3d {
          id
          alt
          sources { url mimeType format filesize }
          previewImage { url altText width height }
        }
      }
    }
    collections(first: 1) { nodes { title handle } }
    category { id name }
    options {
      name
      optionValues {
        name
        firstSelectableVariant { ...ProductVariant }
        swatch { color image { previewImage { url } } }
      }
    }
    selectedOrFirstAvailableVariant(selectedOptions: $selectedOptions, ignoreUnknownOptions: true, caseInsensitiveMatch: true) {
      ...ProductVariant
    }
    adjacentVariants(selectedOptions: $selectedOptions) { ...ProductVariant }
    seo { description title }
  }
  ${PRODUCT_VARIANT_FRAGMENT}
  ${JEWELIETTE_MATERIAL_METAFIELD_FRAGMENT}
  ${PRODUCT_CUSTOMIZATION_FRAGMENT}
  ${JEWELIETTE_CARE_PROFILE_FRAGMENT}
` as const;

const PRODUCT_QUERY = `#graphql
  query Product(
    $country: CountryCode
    $handle: String!
    $language: LanguageCode
    $selectedOptions: [SelectedOptionInput!]!
  ) @inContext(country: $country, language: $language) {
    product(handle: $handle) { ...Product }
  }
  ${PRODUCT_FRAGMENT}
` as const;

const RECOMMENDATIONS_QUERY = `#graphql
  ${JEWELIETTE_PRODUCT_CARD_FRAGMENT}
  query JewelietteRecommendations(
    $productId: ID!
    $country: CountryCode
    $language: LanguageCode
  ) @inContext(country: $country, language: $language) {
    productRecommendations(productId: $productId) {
      ...JewelietteProductCard
    }
  }
` as const;
