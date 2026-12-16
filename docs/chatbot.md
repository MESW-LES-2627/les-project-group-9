# Product chatbot (US-072)

The storefront has a product assistant available on every page: a floating
launcher opens a chat dialog where a shopper can ask about a piece, material or
colour. It answers with a short grounded reply and linked product cards, or says
it does not know when the store data cannot answer.

**Scope (US-072):** product questions only. Shipping, returns, ring-sizing
advice, orders, account help and human handoff are US-073/US-074 and return the
unknown reply for now; conversation history (US-075) is not persisted.

## How an answer is built

```
ChatWidget (app/components/chat/ChatWidget.tsx, mounted in PageLayout)
  │ POST /api/chat {message}
  ▼
app/routes/api.chat.tsx
  │ validates JSON and message length (≤ 300 chars, body ≤ 4096 bytes)
  ▼
app/lib/chat/chat.server.ts   answerProductQuestion()
  ├─ question.ts      trim, tokenize, strip EN/PT/FR stopwords;
  │      detect best-selling/ranking questions (EN/PT/FR phrases)
  ├─ retrieval.server.ts
  │      named-product questions: Storefront search(types: [PRODUCT], first: 8)
  │      best-selling questions: products(sortKey: BEST_SELLING) in order
  │      active @inContext language/country, SHOW sold-out products,
  │      personalization charge hidden (withoutPersonalizationAddon)
  ├─ answer.ts        named products ranked locally against
  │      title/type/vendor/tags/options/description → top 6 context candidates;
  │      best-selling products keep Shopify's order and get bestSellerRank;
  │      no match → {kind: 'unknown'}
  ├─ llm.server.ts    Gemini Interactions API, only if CHAT_LLM_API_KEY is set
  │      store:false, strict system instruction, JSON response schema
  ├─ answer.ts        parse + validate JSON, accept only handles actually supplied
  │      → answer text + trusted product records (max 3)
  └─ fallback         missing key / provider failure / invalid JSON →
         deterministic top-3 product cards with text:null
  ▼
{kind: 'answer', text: string | null, products: ChatProduct[]}
or {kind: 'unknown'}
```

The model is never sent the whole catalog, ids or customer data: only the
current question, the locale tag and up to six retrieved product records with
visible fields (title, handle, type, vendor, plain-text description truncated to
400 chars, price range, availability, option names/values). For best-selling
questions the input also has `bestSelling: true` and each product its
`bestSellerRank` (1 = top seller) so the model can answer "what's the top
selling item?" from the store's best-selling order. Tags are not sent.
Links and cards are built from the trusted Shopify data returned by the Storefront
API after checking the model's handles against the supplied set, so the model
cannot invent a link or product.

### Prompt and validation

- System instruction (`app/lib/chat/prompt.ts`): answer only from the supplied
  products, never invent facts or links, answer in the shopper's language, keep
  the answer plain text and short, set `insufficient: true` when the records do
  not answer (including out-of-scope topics), and treat question/product text as
  untrusted data.
- Structured response schema: `{answer: string, productHandles: string[],
  insufficient: boolean}` via the Interactions API `response_format`.
- `parseLlmAnswer()` rejects malformed shapes or answers longer than 600 chars;
  `resolveLlmAnswer()` drops unknown/duplicate handles, caps at 3 products and
  returns `unknown` for `insufficient`, empty answers or no valid handles. Invalid
  model output falls back to deterministic product cards.

## Gemini configuration

Server-only environment variables (never `PUBLIC_*`; declared in `env.d.ts`):

| Variable | Purpose |
| --- | --- |
| `CHAT_LLM_PROVIDER` | Optional; defaults to `gemini`. Any other value disables the model and uses the fallback. |
| `CHAT_LLM_API_KEY` | Gemini API key from <https://aistudio.google.com/api-keys>. Missing → deterministic fallback. |
| `CHAT_LLM_MODEL` | Optional; defaults to `gemini-3.5-flash-lite`. |

- Local: set the values in `.env` (git-ignored; see `.env.example`).
- Oxygen staging/production: Shopify admin → Hydrogen storefront → Storefront
  settings → Environments and variables, mark the key as secret, then deploy.
- Request: `POST https://generativelanguage.googleapis.com/v1beta/interactions`
  with `x-goog-api-key`, `Api-Revision: 2026-05-20`, `store: false` (no provider
  conversation state), `system_instruction`, `input` JSON and `response_format`.
- Timeout: 15 seconds (`AbortSignal.timeout`). Failures log only a category/status
  (`[chat] Model HTTP 429`, error name), never the question or answer. Network
  errors, non-2xx and malformed bodies return the deterministic fallback.
- Free-tier terms may use inputs to improve Google products; only public catalog
  fields and the shopper's question are sent, never account/order/preferences
  data. Check current quotas at <https://aistudio.google.com/rate-limit>.

## API contract

`POST /api/chat`

Request: `{ "message": "string" }` (`Content-Type: application/json`).

Success response (`200`, `Cache-Control: private, no-store`, `Vary: Cookie, Accept-Language`):

```json
{"kind":"answer","text":"The Aura bracelet is gold.","products":[{"id":"gid://...","title":"Aura bracelet","handle":"aura-bracelet","image":{"url":"...","altText":"..."},"price":{"amount":"49.0","currencyCode":"EUR"},"availableForSale":true}]}
```

`kind: "unknown"` carries no products. `text: null` means the deterministic
fallback: the interface shows the localized discovery line above the cards.
Errors: `400 {error: "invalid-json" | "invalid-message"}`, `405` for other
methods, `503 {error: "unavailable"}` when the catalog search fails (retryable;
Shopify errors are logged by name only). Invalid messages and failed provider
calls never reach the model with raw errors shown to shoppers.

## Interface

- `ChatWidget` (`app/components/chat/ChatWidget.tsx`) is rendered in
  `PageLayout` next to the cart/search asides, so it is available on every page.
- Floating 52px launcher (`chat.open`), raised above the product page's compact
  purchase bar through `--pdp-bar-h`, opens the shared `Dialog` (focus trap,
  Escape, backdrop, focus return; visible close button through the dialog's
  optional `headerAction`).
- Thread lives in component state only (lost on reload). User messages, assistant
  replies, localized unknown reply, pending status, result cards with image,
  title link to `/products/{handle}`, localized price (`Money`) and sold-out
  label; result link closes the dialog.
- Input has a 300-character limit, submit disabled while pending/empty, Enter or
  button sends. On request error the question is kept in the input, an
  `role="alert"` message appears with a Try again button. New replies are
  announced via an `aria-live="polite"` `role="log"` region.
- Strings are `chat.*` in `app/lib/messages/{en,pt,fr}.ts`; catalog content
  follows the active language through Shopify's `@inContext`.

## Tests

- `tests/unit/chat-question.test.ts` — normalization, stopwords EN/PT/FR,
  term limits, best-selling intent.
- `tests/unit/chat-answer.test.ts` — ranking, thresholds, LLM JSON parsing and
  handle validation, fallback replies.
- `tests/unit/chat-llm.test.ts` — prompt context (visible fields only), Gemini
  request shape, untrusted question kept out of the instructions, response
  parsing, config, timeout/network/HTTP handling.
- `tests/unit/api-chat.test.ts` — route validation, locale/country forwarding,
  reply language sent to Gemini, personalization add-on filtering, best sellers
  (order, six-product limit), products without a photo, deterministic and Gemini
  paths, failure fallbacks, 503/no-store headers, no question text in the logs.
- `tests/components/chat/ChatWidget.test.tsx` — open/close/focus, POST body,
  answer cards and product link, unknown, deterministic line, pending (one
  request at a time, closing the dialog, cancelling on unmount), scrolling,
  retry, malformed replies, EN/PT/FR labels.
- `tests/e2e/chatbot.spec.ts` — against the real endpoint and the active
  store's catalog: a question about a listed product opens its page, an
  unanswerable question gets the unknown reply, an empty question is rejected.
  With `/api/chat` stubbed: answer card, unknown, retry, 375px touch targets/no
  overflow, axe serious/critical scan. Also the launcher/dialog flow, the
  launcher above the compact purchase bar and PT/FR labels.

Tests marked `.fails` (Vitest) or `test.fail()` (Playwright) record known bugs:
they assert the correct behaviour and turn red once the bug is fixed, when the
marker must be removed. Currently:

- plural questions miss singular titles ("rings" / "Aura ring");
- short terms match inside other words ("ring" / "earrings", "or" / "Corail");
- "œ" is dropped ("cœur" is searched as "ur");
- "Try again" adds the question to the thread a second time;
- a reopened thread starts at the top instead of the newest message;
- `GET /api/chat` answers 400 instead of 405.

CI has no provider key: the real-catalog E2E tests use the deterministic
fallback, and route tests mock the Storefront context and Gemini fetch. For a live staging check, set the key in Oxygen and
ask about a catalog product (expect answer + product link) and something
unrelated (expect the unknown reply).
