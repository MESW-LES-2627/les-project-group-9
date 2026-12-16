import {Image} from '@shopify/hydrogen';
import {useEffect, useId, useRef, useState} from 'react';
import {Link} from 'react-router';
import {Dialog} from '~/components/shared/Dialog';
import {Icon} from '~/components/shared/Icon';
import {Money} from '~/components/shared/Money';
import {MAX_QUESTION_LENGTH} from '~/lib/chat/question';
import type {ChatProduct, ChatReply} from '~/lib/chat/types';
import {useTranslation} from '~/lib/i18n';

type Message =
  | {id: number; role: 'user'; text: string}
  | {id: number; role: 'assistant'; reply: ChatReply};

function isChatProduct(value: unknown): value is ChatProduct {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  const price = record.price;
  return (
    typeof record.id === 'string' &&
    typeof record.title === 'string' &&
    typeof record.handle === 'string' &&
    typeof record.availableForSale === 'boolean' &&
    !!price &&
    typeof price === 'object' &&
    typeof (price as Record<string, unknown>).amount === 'string' &&
    typeof (price as Record<string, unknown>).currencyCode === 'string' &&
    (record.image === null ||
      (!!record.image &&
        typeof record.image === 'object' &&
        typeof (record.image as Record<string, unknown>).url === 'string'))
  );
}

export function isChatReply(value: unknown): value is ChatReply {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (record.kind === 'unknown') return true;
  if (record.kind !== 'answer') return false;
  return (
    (record.text === null || typeof record.text === 'string') &&
    Array.isArray(record.products) &&
    record.products.every(isChatProduct)
  );
}

export function ChatWidget() {
  const t = useTranslation();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const nextId = useRef(1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, pending]);

  useEffect(
    () => () => {
      requestRef.current?.abort();
    },
    [],
  );

  function close() {
    setOpen(false);
  }

  async function ask(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || pending) return;

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;

    setError(false);
    setPending(true);
    setMessages((previous) => [
      ...previous,
      {id: nextId.current++, role: 'user', text: question},
    ]);
    setInput('');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({message: question}),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('chat-unavailable');
      const reply: unknown = await response.json();
      if (!isChatReply(reply)) throw new Error('chat-invalid-reply');
      setMessages((previous) => [
        ...previous,
        {id: nextId.current++, role: 'assistant', reply},
      ]);
    } catch (cause) {
      if (controller.signal.aborted) return;
      console.error(
        '[chat] Widget request failed:',
        cause instanceof Error ? cause.name : 'unknown',
      );
      setError(true);
      setInput(question);
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setPending(false);
      }
    }
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(input);
  }

  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t('chat.open')}
        className="fixed bottom-[calc(18px_+_var(--pdp-bar-h,0px))] right-5 z-[60] grid size-[52px] place-items-center rounded-full bg-ink text-white shadow-stack transition-colors hover:bg-bark"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Icon name="sparkle" size={22} />
      </button>

      <Dialog
        bodyClassName="mt-4 flex min-h-0 flex-col gap-3"
        className="max-w-lg p-5 sm:p-6"
        headerAction={
          <button
            aria-label={t('chat.close')}
            className="-mr-2 -mt-2 grid size-[44px] shrink-0 place-items-center text-primary hover:text-bark"
            onClick={close}
            type="button"
          >
            <Icon name="close" />
          </button>
        }
        onClose={close}
        open={open}
        title={t('chat.title')}
      >
        <div
          aria-label={t('chat.messages')}
          aria-live="polite"
          className="max-h-[min(55dvh,420px)] min-h-32 space-y-4 overflow-y-auto border-y border-line py-4"
          ref={listRef}
          role="log"
        >
          {messages.length === 0 && !pending ? (
            <p className="text-sm leading-7 text-primary/80">
              {t('chat.intro')}
            </p>
          ) : null}

          {messages.map((message) =>
            message.role === 'user' ? (
              <p
                className="ml-auto max-w-[85%] bg-ink px-3 py-2 text-sm leading-6 text-white [overflow-wrap:anywhere]"
                key={message.id}
              >
                {message.text}
              </p>
            ) : (
              <AssistantMessage
                key={message.id}
                onNavigate={close}
                reply={message.reply}
              />
            ),
          )}

          {pending ? (
            <p
              className="text-xs font-medium uppercase tracking-[0.14em] text-primary/70"
              role="status"
            >
              {t('chat.thinking')}
            </p>
          ) : null}
        </div>

        {error ? (
          <div
            className="flex flex-wrap items-center justify-between gap-2 text-sm text-red-800"
            role="alert"
          >
            <p>{t('chat.error')}</p>
            <button
              className="min-h-[44px] border-b border-current text-xs font-medium uppercase tracking-widest"
              onClick={() => void ask(input)}
              type="button"
            >
              {t('chat.retry')}
            </button>
          </div>
        ) : null}

        <form className="flex items-end gap-2" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor={inputId}>
            {t('chat.inputLabel')}
          </label>
          <input
            autoComplete="off"
            className="min-h-[44px] min-w-0 flex-1 border border-line bg-transparent px-3 text-sm text-primary outline-none placeholder:text-primary/50 focus:border-bark"
            id={inputId}
            maxLength={MAX_QUESTION_LENGTH}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t('chat.placeholder')}
            ref={inputRef}
            type="text"
            value={input}
          />
          <button
            aria-label={t('chat.send')}
            className="grid size-[44px] shrink-0 place-items-center bg-ink text-white transition-colors hover:bg-bark disabled:cursor-not-allowed disabled:opacity-40"
            disabled={pending || !input.trim()}
            type="submit"
          >
            <Icon name="arrow" size={18} />
          </button>
        </form>
      </Dialog>
    </>
  );
}

function AssistantMessage({
  reply,
  onNavigate,
}: {
  reply: ChatReply;
  onNavigate: () => void;
}) {
  const t = useTranslation();

  if (reply.kind === 'unknown') {
    return (
      <p className="mr-auto max-w-[90%] text-sm leading-7 text-primary">
        {t('chat.unknown')}
      </p>
    );
  }

  return (
    <div className="mr-auto max-w-[95%] space-y-3">
      <p className="whitespace-pre-line text-sm leading-7 text-primary">
        {reply.text ?? t('chat.results')}
      </p>
      <ul className="space-y-2">
        {reply.products.map((product) => (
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
    </div>
  );
}
