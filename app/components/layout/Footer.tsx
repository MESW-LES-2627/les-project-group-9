import {Suspense} from 'react';
import {Await, NavLink} from 'react-router';
import type {FooterQuery, HeaderQuery} from 'storefrontapi.generated';
import {Icon} from '~/components/shared/Icon';
import {useAside} from '~/components/layout/Aside';
import {useTranslation, type Translate} from '~/lib/i18n';
import {toMenuPath} from '~/lib/menu';
import {blogPath} from '~/lib/blog/content';
import {JOURNAL_BLOG_HANDLE} from '~/lib/blog/journal';

interface FooterProps {
  footer: Promise<FooterQuery | null>;
  header: HeaderQuery;
  publicStoreDomain: string;
}

export function Footer({
  footer: footerPromise,
  header,
  publicStoreDomain,
}: FooterProps) {
  const t = useTranslation();
  return (
    <Suspense>
      <Await resolve={footerPromise}>
        {(footer) => (
          <footer className="bg-ink px-[5vw] pb-8 pt-16 text-white sm:pt-20">
            <div className="grid gap-12 border-b border-white/15 pb-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_.7fr_.7fr_1.3fr] lg:gap-12">
              <div>
                <NavLink
                  className="font-display text-3xl tracking-[-0.04em]"
                  to="/"
                >
                  {header.shop.name || 'Jeweliette'}
                </NavLink>
                <p className="mt-5 max-w-[32ch] text-sm leading-7 text-white/65">
                  {t('footer.tagline')}
                </p>
              </div>

              <div>
                <p className="mb-5 text-xs font-medium uppercase tracking-[0.18em] text-secondary">
                  {t('footer.discover')}
                </p>
                <nav
                  aria-label={t('footer.discover')}
                  className="flex flex-col items-start gap-3 text-sm text-white/75"
                >
                  <NavLink
                    className="hover:text-white"
                    end
                    prefetch="intent"
                    to="/collections/all"
                  >
                    {t('common.allPieces')}
                  </NavLink>
                  <NavLink
                    className="hover:text-white"
                    end
                    prefetch="intent"
                    to="/collections"
                  >
                    {t('common.collections')}
                  </NavLink>
                  <NavLink
                    className="hover:text-white"
                    prefetch="intent"
                    to={blogPath(JOURNAL_BLOG_HANDLE)}
                  >
                    {t('footer.journal')}
                  </NavLink>
                </nav>
              </div>

              <div>
                <p className="mb-5 text-xs font-medium uppercase tracking-[0.18em] text-secondary">
                  {t('footer.information')}
                </p>
                {header.shop.primaryDomain?.url ? (
                  <FooterMenu
                    menu={footer?.menu ?? null}
                    primaryDomainUrl={header.shop.primaryDomain.url}
                    publicStoreDomain={publicStoreDomain}
                  />
                ) : null}
                {/* Outside the Shopify menu, so it stays when the store has its own (US-063). */}
                <NavLink
                  className="mt-1 inline-flex min-h-[44px] items-center text-sm text-white/75 hover:text-white"
                  end
                  prefetch="intent"
                  to="/feedback"
                >
                  {t('footer.feedback')}
                </NavLink>
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-secondary">
                  {t('footer.newsletterTitle')}
                </p>
                <p className="mt-4 text-sm leading-7 text-white/65">
                  {t('footer.newsletterText')}
                </p>
                <div className="mt-7 flex border-b border-white/40 pb-2">
                  <input
                    aria-label={t('footer.email')}
                    className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/45"
                    disabled
                    placeholder={t('footer.newsletterSoon')}
                    type="email"
                  />
                  <button
                    aria-label={t('footer.subscribe')}
                    className="grid size-11 place-items-center text-secondary opacity-50"
                    disabled
                    type="button"
                  >
                    <Icon name="arrow" size={18} />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-6 text-xs uppercase tracking-[0.12em] text-white/45 sm:flex-row sm:items-center sm:justify-between">
              <span>© {new Date().getFullYear()} {header.shop.name || 'Jeweliette'}</span>
              <span>{t('footer.signature')}</span>
            </div>
          </footer>
        )}
      </Await>
    </Suspense>
  );
}

function FooterMenu({
  menu,
  primaryDomainUrl,
  publicStoreDomain,
}: {
  menu: FooterQuery['menu'];
  primaryDomainUrl: FooterProps['header']['shop']['primaryDomain']['url'];
  publicStoreDomain: string;
}) {
  const {open} = useAside();
  const t = useTranslation();
  return (
    <nav className="flex flex-col items-start gap-3 text-sm text-white/75">
      {(menu || fallbackFooterMenu(t)).items.map((item) => {
        if (!item.url) return null;
        const url = toMenuPath(item.url, [publicStoreDomain, primaryDomainUrl]);
        if (url.startsWith('/') && url.split('?')[0] === '/search') {
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => open('search')}
              className="hover:text-white"
            >
              {t('nav.search')}
            </button>
          );
        }
        const isExternal = !url.startsWith('/');

        return isExternal ? (
          <a
            className="hover:text-white"
            href={url}
            key={item.id}
            rel="noopener noreferrer"
            target="_blank"
          >
            {item.title}
          </a>
        ) : (
          <NavLink
            className="hover:text-white"
            end
            key={item.id}
            prefetch="intent"
            to={url}
          >
            {item.title}
          </NavLink>
        );
      })}
    </nav>
  );
}

/** Used when Shopify returns no `footer` menu; titles come from the dictionary. */
function fallbackFooterMenu(t: Translate) {
  return {
    id: 'fallback-footer-menu',
    items: [
      {id: 'privacy', resourceId: null, tags: [], title: t('policy.privacy'), type: 'SHOP_POLICY', url: '/policies/privacy-policy', items: []},
      {id: 'refund', resourceId: null, tags: [], title: t('policy.refund'), type: 'SHOP_POLICY', url: '/policies/refund-policy', items: []},
      {id: 'shipping', resourceId: null, tags: [], title: t('policy.shipping'), type: 'SHOP_POLICY', url: '/policies/shipping-policy', items: []},
      {id: 'terms', resourceId: null, tags: [], title: t('policy.terms'), type: 'SHOP_POLICY', url: '/policies/terms-of-service', items: []},
    ],
  };
}
