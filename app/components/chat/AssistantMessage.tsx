import {Image} from '@shopify/hydrogen';
import type {ReactNode} from 'react';
import {Link} from 'react-router';
import {Money} from '~/components/shared/Money';
import type {ChatProduct, ChatReply} from '~/lib/chat/types';
import {useTranslation} from '~/lib/i18n';
import {loginUrl} from '~/lib/redirect';

const ORDERS_PATH = '/account/orders';
const ACTION =
  'inline-flex min-h-[44px] items-center text-xs font-medium uppercase tracking-widest text-primary underline underline-offset-4 hover:text-bark';

type AssistantMessageProps = {
  reply: ChatReply;
  /** Called when a link in the reply is followed. */
  onNavigate: () => void;
  /** Called when the shopper wants to write to the team. */
  onContact: () => void;
};

/** One assistant reply in the chat thread. */
export function AssistantMessage({
  reply,
  onNavigate,
  onContact,
}: AssistantMessageProps) {
  const t = useTranslation();

  switch (reply.kind) {
    case 'answer':
      return (
        <Bubble text={reply.text ?? t('chat.results')}>
          <ProductCards onNavigate={onNavigate} products={reply.products} />
        </Bubble>
      );
    case 'store-info':
      return (
        <Bubble text={t(`chat.source.${reply.topic}`)}>
          <blockquote className="space-y-2 border-l-2 border-line pl-4 text-sm leading-7 text-primary [overflow-wrap:anywhere]">
            {reply.heading ? (
              <p className="font-medium text-ink">{reply.heading}</p>
            ) : null}
            {reply.paragraphs.map((paragraph, index) => (
              // eslint-disable-next-line react/no-array-index-key -- fixed text, never reordered
              <p key={index}>{paragraph}</p>
            ))}
          </blockquote>
          <Link className={ACTION} onClick={onNavigate} to={reply.path}>
            {t(`chat.sourceLink.${reply.topic}`)}
          </Link>
        </Bubble>
      );
    case 'orders':
      return (
        <Bubble
          text={t(reply.loggedIn ? 'chat.ordersReady' : 'chat.ordersLogin')}
        >
          <Link
            className={ACTION}
            onClick={onNavigate}
            to={reply.loggedIn ? ORDERS_PATH : loginUrl(ORDERS_PATH)}
          >
            {t(reply.loggedIn ? 'chat.ordersLink' : 'chat.loginLink')}
          </Link>
        </Bubble>
      );
    case 'handoff':
    case 'unknown':
      return (
        <Bubble
          text={t(reply.kind === 'handoff' ? 'chat.handoff' : 'chat.unknown')}
        >
          <button className={ACTION} onClick={onContact} type="button">
            {t('support.open')}
          </button>
        </Bubble>
      );
  }
}

function Bubble({text, children}: {text: string; children?: ReactNode}) {
  return (
    <div className="mr-auto max-w-[95%] space-y-3">
      <p className="whitespace-pre-line text-sm leading-7 text-primary">
        {text}
      </p>
      {children}
    </div>
  );
}

function ProductCards({
  products,
  onNavigate,
}: {
  products: ChatProduct[];
  onNavigate: () => void;
}) {
  const t = useTranslation();

  return (
    <ul className="space-y-2">
      {products.map((product) => (
        <li key={product.id}>
          <Link
            className="flex min-h-[44px] items-center gap-3 border border-line p-2 transition-colors hover:border-bark"
            onClick={onNavigate}
            to={`/products/${product.handle}`}
          >
            <span className="block size-16 shrink-0 overflow-hidden bg-secondary">
              {product.image ? (
                <Image
                  alt={product.image.altText || product.title}
                  className="h-full w-full object-cover"
                  data={product.image}
                  loading="lazy"
                  sizes="64px"
                />
              ) : null}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-base leading-tight text-ink">
                {product.title}
              </span>
              <span className="mt-1 block text-sm text-primary">
                <Money data={product.price} withoutTrailingZeros />
              </span>
              {!product.availableForSale ? (
                <span className="mt-1 block text-[11px] uppercase tracking-widest text-primary/70">
                  {t('product.soldOut')}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
