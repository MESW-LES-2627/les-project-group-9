# Demo reviews (US-061)

This is a demo store that will never have real orders, so its product pages would stay without
reviews. `content/reviews/` holds 121 written examples and three local scripts add them to the
store, remove them, and add the one field they need. Nothing here runs on its own, in CI or in
a deployment.

> **Status (2026-12-16):** tooling, content and dry runs done. **Nothing has been written to
> the store**: neither the field nor the reviews.

- [Order of the steps](#order-of-the-steps)
- [What is created](#what-is-created)
- [Content files](#content-files)
- [Step 1: the submitted_at field](#step-1-the-submitted_at-field)
- [Step 2: the seed](#step-2-the-seed)
- [Verify](#verify)
- [Remove](#remove)
- [Safety rules](#safety-rules)
- [Tests](#tests)

## Order of the steps

There is **one store**, `xujg7b-as.myshopify.com`, for every deployment: staging, production
and local. A seeded review appears on all of them within minutes. So the order matters:

1. Merge the feature ([Sort and filter reviews](architecture.md#sort-and-filter-reviews-us-061)).
2. Wait until **every** deployment that people use runs it. The old product page ignores
   `submitted_at` and the demo label: it would show each review with the seeding date and
   "Verified buyer".
3. Add the field (step 1 below), after an explicit decision.
4. Review the texts and the seed's dry run, then seed (step 2), after a separate decision.

The scripts cannot check step 2 of this list; the person who runs them must.

## What is created

Two metaobjects per review, the same kind as a real one: a `product_rating` and a published
`product_review_comment`. **No orders, customers, payments, stock changes, discounts, emails or
order webhooks.** Only product ratings and comments change, so sales reports are not affected.

| Field | Value |
| --- | --- |
| `customer_id`, `order_id` | `demo-customer-0001`, `demo-order-0001`, from the review's number. Real records hold Shopify GIDs, so these can never match one |
| `product_id`, `rating`, `comment` | As for a real review |
| `submitted_at` | The review's date (comments only) |

- **Mark:** the two ID prefixes. The product page shows "Example review" on these records, and
  the removal requires both. `content/reviews/manifest.json` lists every created record.
- **Average and total** on the product page include demo ratings.
- **App rules that are bypassed:** sign-in, owning the order, the delivery check, and the
  team's review of comments (they are created published).

## Content files

`content/reviews/products/<product handle>.json`, one per product. Edit them freely **before**
the seed:

| Key | Rule |
| --- | --- |
| `number` | Unique across all files and permanent: the stored IDs come from it. Do not renumber after the seed |
| `rating` | 1 to 5 |
| `language` | `en`, `pt` or `fr`; only used for the dry run's numbers |
| `date` | UTC, from 2026-08-15 to 2026-12-10 |
| `text` | Up to 1000 characters; no sentence may appear in two reviews |

Texts give opinions about look, feel, delivery and gifting. They must not state product facts:
materials, skin safety, water, wear, certificates. The scripts reject the usual claim words,
which helps but does not replace reading the texts. `customization` is an add-on and has no
file. A test fixes the approved numbers (121 reviews, stars per product, languages); change it
together with the files.

## Step 1: the submitted_at field

Shopify sets `updatedAt` itself, so a review's date needs its own field: **`submitted_at`, date
and time, optional, on `product_review_comment`**. Real comments leave it empty.

**Who owns the definition:** Shopify reports that both review definitions were created in the
admin ("Shopify Web"), and their types have no `$app:` prefix. They belong to the merchant, not
to the ratings app, which only uses them. The repository has no app configuration or script
that declares them. The smallest change is one Admin API call, `metaobjectDefinitionUpdate`,
which adds this field and sends no other.

**Scope:** `write_metaobject_definitions`. The ratings app does not have it. A person with
access to the app:

1. Dev Dashboard → *Jeweliette Order Ratings* → new version with `write_metaobject_definitions`
   added to the current scopes → release, then approve the new scope on the store.
2. Runs the step below.
3. Releases a version without the scope again. The deployed storefront uses this app and should
   not keep the right to change definitions.

```bash
npm run demo-reviews:field                                                   # dry run
npm run demo-reviews:field -- --write --store=xujg7b-as.myshopify.com        # adds the field
```

The script reads the definition, adds the field, reads it again, and reports an error if
anything else in it changed. If the field exists it does nothing.

**Undo** (after the demo reviews are removed; it stops while any comment has a date):

```bash
npm run demo-reviews:field -- --undo                                         # dry run
npm run demo-reviews:field -- --undo --write --store=xujg7b-as.myshopify.com
```

**Without the field** the seed refuses to write. The alternatives are worse:

| Alternative | Consequence |
| --- | --- |
| Add the field by hand in the admin (Settings → Custom data → Metaobjects) | Same result, no scope change; key and type must be exact |
| Run the step with the care app, which is set up with this scope | No scope change, but it uses a credential for another purpose; needs a decision |
| Seed without dates | Every review shows the seeding day, so "Newest" means nothing |
| Put the date inside the text or an ID | Hidden data in a public or identity field; not acceptable |

## Step 2: the seed

```bash
npm run demo-reviews:seed                                                    # dry run
npm run demo-reviews:seed -- --write --store=xujg7b-as.myshopify.com         # creates them
```

Environment (`.env`): `PUBLIC_STORE_DOMAIN`, `PUBLIC_STOREFRONT_API_TOKEN` (reads the product
IDs) and the ratings app's `PRIVATE_ADMIN_API_CLIENT_ID` and `PRIVATE_ADMIN_API_CLIENT_SECRET`.

The dry run prints, per product, the number of reviews, stars and average, and the store's
ratings now and after; then the dates, languages, a sample, and how many records would be
created, exist already or differ. The write run does the same, creates the missing records in
groups of 10 and reads everything back. **Commit `manifest.json` afterwards**: the removal
needs it.

- **Stopping is safe.** The manifest is saved after every record. Run the same command again to
  continue. If an answer was lost, the next run finds the record by its handle and adds it to
  the manifest.
- **Nothing is overwritten.** A record that differs from its file (edited in the admin) is
  reported and kept. To change a seeded text, edit it in the admin, or remove and seed again.

## Verify

1. `npm run demo-reviews:seed` says `0 to create, 242 already there, 0 different`.
2. After about five minutes (the reviews cache), open each product page: total and average as
   in the dry run, "Example review" on the demo reviews, dates from August to December.
3. Crystal necklace and butterfly earrings: "Show more" appears; the sort and each star filter
   work. The Marea earrings have only 4 and 5 stars, so the other filters show the empty text.

## Remove

```bash
npm run demo-reviews:remove                                                  # dry run
npm run demo-reviews:remove -- --write --store=xujg7b-as.myshopify.com       # deletes them
```

A record is deleted only if it is in the manifest, the store has the same ID under the same
handle, **and** both its IDs start with the demo prefixes. Anything else is kept and reported
for a manual check. Comments go before ratings, and the manifest shrinks after each deletion,
so this can stop and resume too.

## Safety rules

- A write needs `--write` **and** `--store=` with the exact domain. The default is a dry run.
- A throttled request is repeated after a growing pause. After a network or server error only
  reads are repeated; a create or delete stops the run, because it may have happened.
- Every handle is looked up for the plan and again right before its group is created. If
  Shopify still stores a record under another handle (the
  [open question](architecture.md#storage-private-metaobjects) about taken handles), the script
  deletes that copy, which it has just created, and stops.
- Tokens and secrets are never printed.

## Tests

`demo-reviews.test.ts` (rules and the content files) and `demo-review-scripts.test.ts` (the
three scripts against an in-memory Shopify) run in `npm test`. They replace `fetch`, so they
cannot reach the network. They cover dry runs, typed store, idempotency, stop and resume, lost
answers, throttling, taken handles, edited records, and which records may be deleted. How the
real Shopify answers is only known when the steps run.
