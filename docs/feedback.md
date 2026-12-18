# Store feedback (US-063)

> As a shopper, I want to send feedback about the store, so that the team can improve it.

Shoppers open **`/feedback`** from the **Send feedback** link in the footer (under
Information, on every page, also when the store has its own `footer` menu). The form takes a
message and an optional email. Each submission is saved as a private **`store_feedback`**
metaobject that the team reads and triages in the Shopify admin. It is separate from product
reviews (US-059 to US-061) and from messages to the team in the chatbot (US-074,
`support_message`): feedback is about the store, is not tied to a product or an order, and
does not promise a reply.

| Acceptance criterion | How it is met | Tested in |
| --- | --- | --- |
| A written message is sent and the team receives it | The action saves a `store_feedback` entry through the Admin API; the shopper sees the confirmation only after Shopify confirmed the save. The team reads it in Content → Metaobjects → Store feedback. An entry in the admin is what "the team receives it" means; a notification is optional (see [Notification](#optional-notification-shopify-flow)). | `feedback-route.test.ts` (the saved fields), `FeedbackPage.test.tsx`, `feedback.spec.ts` (AC1) |
| An empty message shows a message and is not sent | Empty and whitespace-only text is refused in the browser (no request) and on the server (400, nothing saved): an announced error, focus on the message, the text kept | `feedback.test.ts`, `feedback-route.test.ts`, `FeedbackPage.test.tsx`, `feedback.spec.ts` (AC2, also without JavaScript) |

## Flow

```
Footer link → GET /feedback (routes/feedback.tsx loader: form, or the one-time confirmation)
  │ <Form method="post"> (URL-encoded; works with and without JavaScript)
  ▼
POST /feedback (action), in this order:
  1. POST only                                   405 method_not_allowed (Allow: POST)
  2. same origin (isSameOriginRequest)           403 cross_origin
  3. URL-encoded form, body ≤ 16 KB              400 invalid_payload
  4. honeypot filled → answered like a success, nothing saved
  5. parseFeedback() (app/lib/feedback/feedback.ts, shared with the browser)
                                                 400 empty_message | message_too_long |
                                                     invalid_email | invalid_payload
  6. session cooldown: 5 sends per hour          429 too_many_requests
  7. Admin API configured?                       503 unavailable
  8. createFeedbackStore().save() → createPrivateEntry() (metaobjectCreate) with a
     neutral handle feedback-<random UUID>; a taken handle is retried once with a new one
                                                 503 unavailable when Shopify fails
                                                     (or the handle is taken twice)
  9. 303 redirect to /feedback with a one-time session flag → focused confirmation
```

Every response is `Cache-Control: no-store`. A rejected submission returns the error code and
the shopper's own text (to that shopper only), so the form keeps it.

React Router also checks the `Origin` of every page action before the route runs: a foreign
`Origin` is refused with 400 at that layer. The route's own check then refuses requests with
no `Origin` or with `Sec-Fetch-Site` other than `same-origin` (403).

### Validation (`app/lib/feedback/feedback.ts`)

- The message is normalised like review comments (`normalizeComment()`: line breaks become
  `\n`, control characters are removed, the ends are trimmed). Empty after that (including
  whitespace-only) is `empty_message`; more than **1000 characters** (Unicode code points, an
  emoji counts as one) is `message_too_long`.
- The email is optional. Blank means none; otherwise it must look like an address
  (`isEmailAddress()`, shared with US-074) and have at most 254 characters.
- The message is checked before the email. Anything that is not text is `invalid_payload`.
- The browser runs the same function before posting, so mistakes show without a request. The
  server runs it again and decides.

### Interface (`app/components/feedback/`)

- `FeedbackForm`: labelled textarea with a character counter (in its description), an
  optional email with help text, a privacy note with a link to the privacy policy, and a
  44px **Send feedback** button.
- **Empty message:** an error in a `role="alert"` region, focus on the textarea,
  `aria-invalid="true"` and `aria-describedby` pointing at the error, the text kept, nothing
  sent. Without JavaScript the server renders the same state, and the field gets focus through
  `autofocus`.
- **Pending:** the button is disabled and reads *Sending…*, and the form is `aria-busy`. A
  second click before the navigation starts is ignored.
- **Success:** post-redirect-get. The next page shows `FeedbackSent` (`role="status"`, takes
  focus) with a *Send more feedback* link. A reload shows the empty form and resends nothing.
- **Failure (503), 429, 403:** an alert that takes focus, the text kept, the button enabled
  again. A lost connection while posting is not one of these states: React Router reports
  it through the error boundary (not tested).
- Strings: `feedback.*` and `footer.feedback` in `app/lib/messages/{en,pt,fr}.ts`; the
  privacy link reuses `policy.privacy`.

## Abuse and privacy

- **No HTML:** the text is stored and shown in the admin as plain text; the storefront never
  renders it.
- **Honeypot:** a text field named `jw_ref_code` (a name no autofill heuristic recognises),
  `autocomplete="off"`, `tabIndex=-1`, inside an `aria-hidden` box moved off-screen (not
  `display: none`). People never fill it in. When it has a value, the action answers exactly
  like a success and saves nothing.
- **Cooldown:** the signed session cookie keeps the times of the last sends; the sixth within
  an hour gets 429 and a translated message. **It can be bypassed** by any client that drops
  or does not send cookies: it slows down a person or a simple script, not a determined
  sender. Oxygen offers no shared store (KV, Durable Objects or a rate-limit binding) for a
  stronger limit without a new dependency. A failed save does not use up a send.
- **Not read or stored:** IP addresses, user agents, names, customer IDs, the page, cookies.
- **Logs:** only `[feedback] Not saved: <code>` (for example `http_500`, `network`,
  `save_rejected`) and the Admin client's codes. Never the message, the email or Shopify's
  error text (`logUserErrors()` logs codes and field paths only).
- **Shown to shoppers under the form** (EN, with PT and FR translations): "We read every
  message to improve the store. Add your email only if you would like a reply; we use it just
  to answer this feedback." followed by a link to the privacy policy
  (`/policies/privacy-policy`).
- **For the team to decide (not decided in this repository):** how long entries are kept, and
  whether and how the privacy policy mentions feedback. This document makes no legal claim.
  Until then, delete entries once they are handled and review the list regularly.

## Shopify setup (manual, by a store admin)

Nothing is created by the app or by a script. The app cannot create or change definitions.

1. **Definition:** Settings → Custom data → Metaobjects → Add definition.

   | Setting | Value |
   | --- | --- |
   | Name | `Store feedback` |
   | Type (API handle) | **`store_feedback`** |
   | Admin API access | **`PUBLIC_READ_WRITE`** ("merchant and other apps can read and write"). With merchant-only access the app cannot create entries. |
   | Storefronts access | **Off** (`NONE`). Required, see below. |
   | Active-draft status | **Off**, if Shopify allows it (triage uses the `status` field) |
   | Translations, web pages | Off |

   - **Storefronts access must be off.** The public Storefront API token is sent to every
     shopper's browser on every page. With Storefronts access set to read
     (`PUBLIC_READ`), anyone holding that token could list the feedback, including the
     email addresses. The admin may offer it as an option when the definition is created;
     leave it unchecked.
   - **Active-draft status off**, if Shopify allows it: feedback is never published, so a
     draft/active state would only add a second, meaningless status next to `status`. The app
     sends no publish status.

   Fields, with exactly these keys and display names:

   | Key | Display name | Type | Required | Validation | Written by the app |
   | --- | --- | --- | --- | --- | --- |
   | `message` | Message | Multi-line text | yes | maximum 1000 characters | the normalised message |
   | `email` | Email | Single line text | no | maximum 254 characters | only when the shopper gave one |
   | `language` | Language | Single line text | yes | choices: `en`, `pt`, `fr` | the storefront language |
   | `submitted_at` | Submitted at | Date and time | yes | none | the server time of the save |
   | `status` | Status | Single line text | yes | choices: `new`, `in_progress`, `done` | always `new` |

   Optionally make `submitted_at` and `status` visible as columns in the admin list.

2. **Scopes:** no change. The ratings app already has `read_metaobjects` and
   `write_metaobjects`, which are enough to create entries of a merchant-owned type with the
   Admin access above. It has no `write_metaobject_definitions` and does not need it.
3. **Environment:** the same `PRIVATE_ADMIN_API_*` variables and `*.myshopify.com`
   `PUBLIC_STORE_DOMAIN` as the ratings ([architecture.md → Shopify
   setup](architecture.md#shopify-setup-manual-by-a-store-admin)). Without them, or before
   the definition exists, the form answers "Your feedback was not sent" (503) and saves
   nothing.

**Status (2026-12-18).**

- The project owner created `store_feedback` by hand. A read-only check of the project store
  found Storefronts access on (`PUBLIC_READ`) and Active-draft status on at first. Both were
  turned off, and the check was repeated: Admin access `PUBLIC_READ_WRITE`, Storefronts
  `NONE`, publishable, translatable, renderable and online store off, and the five fields with
  the keys, display names, types, required flags and validations above.
- The same check found the US-074 `support_message` definition **in the store**, with one
  entry (its content was not read), and Storefronts access `NONE` on `support_message`,
  `product_rating` and `product_review_comment`.
- One marked test entry and one empty submission were sent through the real page; see
  [Staging check](#staging-check-manual-after-the-definition-exists).

### Handles and stored values

- **Neutral handle.** Each entry is created with the handle `feedback-` + a random UUID
  (`newFeedbackHandle()`, `crypto.randomUUID()`, available on Oxygen), for example
  `feedback-0f8fad5b-d9cb-469f-a165-70867728950e`. It is URL-safe, unique, and carries
  nothing of the message, the email or the time. Without an explicit handle Shopify derives
  one from the display name field, so the first test entry on 2026-12-18 (created before
  this change) has the handle `test-us-063-delete-me-testing-the-feedback-form`; this is
  what the neutral handle avoids.
- **Taken handle.** If Shopify refuses the handle as taken (`TAKEN`), the store retries once
  with a new UUID; a second refusal is a failed save (503, log `[feedback] Not saved:
  handle_taken`). `createPrivateEntry()` only reports `handle_taken` when a handle was sent,
  so the US-074 messages (which send none) behave as before. Whether Shopify answers a taken
  explicit handle with `TAKEN` or another way is not documented (see
  [architecture.md → Storage](architecture.md#storage-private-metaobjects)); with a random
  UUID a collision is not expected in practice.
- **Admin list unchanged.** The definition's display name field is still `message`
  (checked read-only on 2026-12-18), so the admin list shows each entry by its message and
  triage works the same way; the handle only appears in the entry's URL and settings.
- **`submitted_at`** is stored in **whole seconds** (UTC): the app sends milliseconds and
  Shopify drops them.
- **No email:** the field is left out of the create and reads back as empty (`null`).

## For the team: reading and triaging feedback

1. Open **Content → Metaobjects → Store feedback**. Sort by *Submitted at* (newest first).
2. Open an entry and read it. Set **Status** to `in_progress` while someone works on it and
   to `done` when it is handled.
3. If the shopper left an **Email** and a reply helps, answer in the entry's **Language**
   (`en`, `pt` or `fr`). Use the address only for that reply.
4. **Delete** handled entries (open the entry → Delete), and review the list regularly. How
   long entries are kept is a team decision (see [Abuse and privacy](#abuse-and-privacy)).

### Optional notification (Shopify Flow)

Nothing in the app notifies the team, and a notification is not needed for US-063. If the
team wants an email, it can set this up in Shopify Flow without code:

1. Trigger: **Metaobject entry created**, definition `Store feedback`. Shopify documents
   that the trigger does not work with metaobjects whose access is *private*; this
   definition's Admin access is `PUBLIC_READ_WRITE`, but check that it is offered in the
   trigger list.
2. Action: **Send internal email** to the team address, subject **"New store feedback"**,
   with only a link to the admin list (Content → Metaobjects → Store feedback). **Do not
   include the message or the email address** in the notification.
3. Test it with the staging check below, and turn the workflow off when not needed.

Reference: [Metaobject entry created trigger](https://help.shopify.com/en/manual/shopify-flow/reference/triggers/metaobject-entry-created).

## Tests

| Layer | File | What it proves |
| --- | --- | --- |
| Unit | `tests/unit/feedback.test.ts` | The neutral handle (format, URL-safe, unique over 500 calls, only the random identifier, non-UUIDs refused); normalising, empty and whitespace-only, 1000 vs 1001 code points with emoji, optional and invalid email, message checked first, malformed values, error-to-field mapping, honeypot, cooldown window and tampered lists |
| Route integration | `tests/unit/feedback-route.test.ts` | The real action and loader with a real signed cookie session and a fake Admin API: the exact `store_feedback` input (neutral handle and fields, with and without email), a new handle per entry with nothing of the message or email, one retry with a new handle after `TAKEN` and 503 after a second (code-only log), no retry for other refusals, the one-time confirmation and no resend on reload, AC2 with the text echoed back, too long, invalid email, body over 16 KB, non-form bodies, cross-origin, 405, honeypot (no write), 429 after five sends and again after an hour, 503 without configuration and for each Shopify failure, no message, email or Shopify text in the logs |
| Plugin | `tests/unit/reviews-fixture-plugin.test.ts` | The E2E build replaces only the feedback store's Admin client import; a normal build fails if the fixture is in it |
| Component | `tests/components/feedback/FeedbackPage.test.tsx` | The real page through a router stub: labels, counter, privacy link, honeypot hidden from assistive technology and the tab order, AC2 (alert, focus, `aria-invalid`/`aria-describedby`, text kept, no post), clearing the error, too long, invalid email, pending and double submit, focused confirmation, 503 and 429 keeping the text, server-side empty message, PT and FR |
| Titles | `tests/unit/route-meta.test.ts`, `messages.test.ts` | Page title and every string in EN, PT and FR |
| E2E | `tests/e2e/feedback.spec.ts` | Footer link to the page; AC1 with a single post and no resend on reload; AC2 empty and whitespace-only with no post; failure and retry; a taken handle retried without the shopper noticing; 429; honeypot; cross-site, no-Origin and PUT rejected; without JavaScript (AC2 with focus, a send, a failure); PT and FR; axe (serious and critical) on the form, the error and the confirmation; 44px targets and no sideways scroll at 375px and on desktop |

**E2E never writes to a store.** The build that Playwright serves replaces the Admin client
of `feedback-store.server.ts` with `tests/e2e/fixtures/feedback-admin-client.ts`, which
accepts each create without a connection. It refuses a create without a neutral handle, and
markers in `feedback-data.ts` make it refuse a save (to test the failure) or answer the first
handle as taken (to test the retry). It uses the same switch and guard as the review
fixture ([testing.md → Review and feedback fixture](testing.md#review-and-feedback-fixture)).

**Not automated:** the real `store_feedback` definition and write, how the admin shows the
entry, a Flow notification, and screen reader output.

## Staging check (manual, after the definition exists)

Only with explicit approval, on a confirmed store domain:

1. On staging, or on `npm run preview` with the store's `.env`, open `/feedback`.
2. Send one entry whose message starts with **`[TEST US-063 – delete me]`**, without an
   email. Expect the confirmation.
3. In Content → Metaobjects → Store feedback, check the entry: `message`, no `email`,
   `language` (`en`, `pt` or `fr`), `submitted_at`, `status` = `new`.
4. Send an empty message: the error shows and no new entry appears.
5. **Remove the test entry:** open it → Delete. (Or, with approval, Admin API
   `metaobjectDelete(id: "<the entry's gid>")` with the ratings app's `write_metaobjects`.)
   Nothing else is touched.
