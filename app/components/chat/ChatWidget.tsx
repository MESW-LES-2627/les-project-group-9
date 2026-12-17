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
  /** The question whose request failed; it is already in the thread. */
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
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
  }, [messages, pending, open]);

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

    setFailedQuestion(null);
    setPending(true);
    if (question !== failedQuestion) {
      setMessages((previous) => [
        ...previous,
        {id: nextId.current++, role: 'user', text: question},
      ]);
    }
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
      setFailedQuestion(question);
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
        className="fixed bottom-[calc(18px_+_var(--pdp-bar-h,0px))] right-5 z-[60] grid size-[52px] place-items-center rounded-full bg-primary text-white shadow-stack transition-colors hover:bg-bark"
        onClick={() => setOpen(true)}
        type="button"
      >
        <ChatLauncherIcon size={26} />
      </button>

      <Dialog
        bodyClassName="mt-4 flex min-h-0 flex-col gap-4"
        className="max-w-xl rounded-[4px] p-6 sm:max-w-2xl sm:p-8"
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
          className="h-[min(60dvh,500px)] space-y-4 overflow-y-auto border-y border-line py-5"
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
                className="ml-auto max-w-[85%] bg-primary px-3 py-2 text-sm leading-6 text-white [overflow-wrap:anywhere]"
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

        {failedQuestion !== null ? (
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
            className="grid size-[44px] shrink-0 place-items-center bg-primary text-white transition-colors hover:bg-bark disabled:cursor-not-allowed disabled:opacity-40"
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

function ChatLauncherIcon({size = 26}: {size?: number}) {
  return (
    <svg
      aria-hidden="true"
      className="shrink-0"
      fill="currentColor"
      focusable="false"
      height={size}
      preserveAspectRatio="xMidYMid meet"
      stroke="none"
      viewBox="0 0 512 512"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <g
        fill="currentColor"
        stroke="none"
        transform="translate(0,512) scale(0.1,-0.1)"
      >
        <path d="M2451 5104 c-80 -21 -147 -62 -201 -121 -154 -169 -154 -414 1 -578 57 -60 112 -96 177 -115 l42 -13 0 -264 0 -263 -766 0 c-844 0 -819 2 -953 -63 -92 -45 -207 -159 -254 -253 -59 -117 -67 -165 -67 -403 l0 -211 -43 0 c-169 0 -292 -72 -356 -209 l-26 -56 0 -340 0 -340 28 -57 c40 -82 120 -152 204 -178 36 -11 93 -20 129 -20 l64 0 0 -211 c0 -234 8 -286 63 -399 39 -79 143 -192 220 -238 67 -41 172 -77 249 -86 l57 -7 3 -316 3 -315 29 -25 c21 -18 38 -24 60 -21 20 3 209 123 531 338 l500 335 1030 5 1030 5 65 22 c199 68 354 233 404 429 12 47 16 113 16 273 l0 211 64 0 c36 0 93 9 129 20 84 26 164 96 204 178 l28 57 0 340 0 340 -26 56 c-64 137 -187 209 -356 209 l-43 0 0 211 c0 239 -8 289 -68 404 -48 93 -163 209 -252 252 -132 65 -107 63 -952 63 l-768 0 0 263 0 264 43 12 c65 19 117 54 175 115 156 165 157 410 2 579 -104 114 -268 162 -419 121z m191 -170 c103 -35 170 -129 171 -239 0 -80 -25 -136 -83 -188 -101 -91 -239 -91 -340 0 -58 52 -83 108 -83 188 1 175 170 296 335 239z m1639 -1396 c93 -46 158 -112 202 -206 l32 -67 0 -1045 0 -1045 -32 -68 c-38 -80 -114 -163 -183 -201 -103 -56 -98 -56 -1180 -56 -940 0 -997 -1 -1035 -19 -22 -10 -225 -142 -452 -294 -226 -152 -418 -280 -427 -283 -14 -6 -16 18 -16 238 0 238 -1 246 -23 279 -31 47 -83 79 -126 79 -62 0 -171 28 -220 56 -95 55 -166 141 -201 243 -20 61 -20 70 -18 1089 l3 1027 32 67 c53 113 138 188 258 230 47 16 154 17 1681 15 l1630 -2 75 -37z m-3853 -1320 l2 -428 -57 0 c-74 0 -132 26 -169 76 l-29 37 -3 301 c-3 296 -2 302 20 345 37 72 93 101 188 98 l45 -2 3 -427z m4431 408 c37 -20 68 -59 82 -105 7 -23 9 -140 7 -327 l-3 -291 -29 -37 c-37 -50 -95 -76 -168 -76 l-58 0 0 423 c0 233 3 427 8 431 11 12 128 -1 161 -18z" />
        <path d="M1406 2881 c-122 -40 -232 -147 -273 -264 -24 -70 -24 -213 0 -284 57 -163 227 -283 401 -283 120 0 218 41 303 126 214 214 136 586 -147 696 -79 30 -206 34 -284 9z m215 -166 c95 -34 157 -113 166 -212 10 -108 -35 -197 -124 -250 -41 -24 -59 -28 -123 -28 -110 0 -189 48 -236 141 -27 55 -26 165 3 219 62 118 194 172 314 130z" />
        <path d="M3458 2881 c-119 -38 -203 -112 -261 -231 -30 -61 -32 -71 -32 -175 0 -99 3 -116 28 -169 55 -119 146 -199 266 -236 259 -81 525 98 548 370 17 204 -116 393 -312 444 -78 21 -166 19 -237 -3z m235 -176 c91 -43 141 -126 142 -230 0 -59 -5 -78 -30 -123 -68 -124 -229 -169 -350 -97 -184 107 -159 384 41 460 50 19 148 14 197 -10z" />
        <path d="M2104 1870 c-30 -12 -54 -49 -54 -83 0 -41 85 -126 170 -171 103 -54 201 -76 340 -76 199 0 357 57 459 165 59 62 66 97 27 141 -38 45 -85 39 -144 -18 -85 -83 -187 -118 -342 -118 -153 0 -257 35 -340 115 -48 47 -82 60 -116 45z" />
      </g>
    </svg>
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
