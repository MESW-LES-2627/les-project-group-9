# Demo reviews (US-061)

This is a demo store that will never have real orders, so its product pages would stay without
reviews. `content/reviews/` holds 121 written examples, and local scripts add them to the
store and remove them. Nothing here runs on its own, in CI or in a deployment.

> **Status:** seeded on **16 December 2026** to `xujg7b-as.myshopify.com`: **242 records (121
> ratings and 121 comments)**, with no errors or retries. The two ratings and the draft comment
> that were there before were not touched. The `submitted_at` field was added by hand in the
> Shopify admin before that.

- [What the pages show](#what-the-pages-show)
- [Order of the steps](#order-of-the-steps)
- [What is created](#what-is-created)
- [Content files](#content-files)
- [The submitted_at field](#the-submitted_at-field)
- [The seed](#the-seed)
- [Verify](#verify)
- [Remove](#remove)
- [Safety rules](#safety-rules)
- [Tests](#tests)

## What the pages show

Read back from the Admin API after the seed. The product page follows within about five
minutes (the reviews cache). Real ratings given later change these numbers.

| Product | Total | Average | Written reviews | Written, 5/4/3/2/1 stars |
| --- | --- | --- | --- | --- |
| `crystal-necklace` | 29 | 4.3 | 28 | 15/8/3/1/1 |
| `gold-butterfly-earrings` | 27 | 4.5 | 26 | 17/6/2/1/0 |
| `aura-bracelet` | 12 | 3.8 | 12 | 5/3/2/1/1 |
| `customizable-round-signet-ring` | 11 | 4.5 | 11 | 7/3/1/0/0 |
| `teardrop-pave-necklace` | 10 | 4.0 | 10 | 4/3/2/1/0 |
| `heart-watch-with-animal-engraving` | 10 | 3.6 | 10 | 3/3/2/1/1 |
| `marea-earrings` | 9 | 4.7 | 9 | 6/3/0/0/0 |
| `moonlight-eye-bangle` | 8 | 4.4 | 8 | 5/2/0/1/0 |
| `turtle-hoop-charm` | 7 | 4.4 | 7 | 4/2/1/0/0 |

The crystal necklace and the butterfly earrings each have **one more 5-star rating, with no
published text**, from before the seed. It counts in the total and the average, but not in the
list or the star filters, which cover written reviews only. (The necklace's rating has a comment
that is still a draft; publishing it would add one written review.)

## Order of the steps

There is **one store**, `xujg7b-as.myshopify.com`, for every deployment: staging, production,
previews and local. A seeded review appears on all of them within minutes.

**Lesson learned: deploy first, then seed.** The seed ran before the feature was merged, so that
the branch's preview could be tested with data. A deployment with older code ignores
`submitted_at` and the demo IDs, so it shows every seeded review as "Verified buyer", with the
seeding date (16 December 2026), and only the newest 20 of a product. That lasts on each
deployment until it runs this feature. The scripts cannot check it; the person who runs them must.

To seed again, for example after a removal:

1. Make sure **every** deployment that people use runs the feature
   ([Sort and filter reviews](architecture.md#sort-and-filter-reviews-us-061)).
2. Check that the [field](#the-submitted_at-field) exists; the dry run warns when it does not.
3. Review the texts and the dry run, get an explicit approval, then run [the seed](#the-seed).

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

`content/reviews/products/<product handle>.json`, one per product. They are what the
store has now: changing a file does not change the store, and the dry run then reports the
record as different.

| Key | Rule |
| --- | --- |
| `number` | Unique across all files and permanent: the stored IDs come from it. Never renumber: the records are in the store |
| `rating` | 1 to 5 |
| `language` | `en`, `pt` or `fr`; only used for the dry run's numbers |
| `date` | UTC, from 2026-08-15 to 2026-12-10 |
| `text` | Up to 1000 characters; no sentence may appear in two reviews |

Texts give opinions about look, feel, delivery and gifting. They must not state product facts:
materials, skin safety, water, wear, certificates. The scripts reject the usual claim words,
which helps but does not replace reading the texts. `customization` is an add-on and has no
file. A test fixes the approved numbers (121 reviews, stars per product, languages); change it
together with the files.

## The submitted_at field

Shopify sets `updatedAt` itself, so a review's date needs its own field on
`product_review_comment`. It was **added by hand in the Shopify admin** (Settings → Custom data →
Metaobjects) on 16 December 2026, and checked through the API before the seed:

| Key | Type | Required |
| --- | --- | --- |
| `submitted_at` (exactly) | Date and time | No; real comments leave it empty |

The rest of the definition did not change. Shopify returns the dates as they were sent
(`2026-11-03T18:42:00Z`).

**Who owns the definition:** Shopify reports that both review definitions were created in the
admin ("Shopify Web"), and their types have no `$app:` prefix. They belong to the merchant; the
ratings app only uses them. The scope that lets an app change definitions,
`write_metaobject_definitions`, was **never needed here and never granted** to it.

### Alternative: the script

For another store, `npm run demo-reviews:field` can add the same field. It was only ever run as a
dry run. A write needs `write_metaobject_definitions` on the ratings app, which should be taken
away again afterwards, because the deployed storefront uses that app. Adding the field by hand
avoids this.

```bash
npm run demo-reviews:field                                                   # dry run
npm run demo-reviews:field -- --write --store=<domain>                       # adds the field
npm run demo-reviews:field -- --undo                                         # dry run of the undo
npm run demo-reviews:field -- --undo --write --store=<domain>                # deletes the field
```

It sends this one field, reads the definition again, and reports an error if anything else in it
changed. If the field exists it does nothing. The undo stops while any comment has a date, so
the demo reviews must be removed first. Without the scope, delete the field in the admin.

**Without the field** the seed refuses to write: every review would show the seeding day, and
"Newest" would mean nothing.

## The seed

```bash
npm run demo-reviews:seed                                                    # dry run
npm run demo-reviews:seed -- --write --store=xujg7b-as.myshopify.com         # creates what is missing
```

All records exist, so today this creates nothing. Every write run needs a new explicit approval.

Environment (`.env`): `PUBLIC_STORE_DOMAIN`, `PUBLIC_STOREFRONT_API_TOKEN` (reads the product
IDs) and the ratings app's `PRIVATE_ADMIN_API_CLIENT_ID` and `PRIVATE_ADMIN_API_CLIENT_SECRET`.

The dry run prints, per product, the number of reviews, stars and average, and the store's
ratings now and after; then the dates, languages, a sample, and how many records would be
created, exist already or differ. The write run does the same, creates the missing records in
groups of 10 and reads everything back. **`content/reviews/manifest.json` is versioned: commit
it after every seed or removal.** It is the only list the removal works from, and holds only
record IDs, handles, product handles and review numbers.

- **Stopping is safe.** The manifest is saved after every record. Run the same command again to
  continue. If an answer was lost, the next run finds the record by its handle and adds it to
  the manifest.
- **Nothing is overwritten.** A record that differs from its file (edited in the admin) is
  reported and kept. To change a seeded text, edit it in the admin, or remove and seed again.

## Verify

1. `npm run demo-reviews:seed` (a dry run) says `0 to create, 242 already there, 0 different`.
2. `npm run demo-reviews:remove` (a dry run) says `To delete: 242; already gone: 0; kept: 0`.
3. On a deployment with the feature, each product page shows the numbers
   [above](#what-the-pages-show), "Example review" on the demo reviews, and dates from August to
   December 2026.
4. Crystal necklace and butterfly earrings: "Show more" appears; the sort and each star filter
   work. The Marea earrings have only 4 and 5 stars, so the other filters show the empty text.

## Remove

```bash
npm run demo-reviews:remove                                                  # dry run
npm run demo-reviews:remove -- --write --store=xujg7b-as.myshopify.com       # deletes them
```

**The second command needs a new explicit approval**; the one for the seed does not cover it. Run
the dry run first: it should count 242 records to delete and none kept.

A record is deleted only if it is in the manifest, the store has the same ID under the same
handle, **and** both its IDs start with the demo prefixes. Anything else is kept and reported
for a manual check. Comments go before ratings, and the manifest shrinks after each deletion,
so this can stop and resume too.

## Safety rules

- A write needs `--write` **and** `--store=` with the exact domain. The default is a dry run.
- A throttled request is repeated after a growing pause. After a network or server error only
  reads are repeated; a create or delete stops the run, because it may have happened.
- Every handle is looked up for the plan and again right before its group is created. How
  Shopify treats a create with an **already taken handle is still untested** (the
  [open question](architecture.md#storage-private-metaobjects)): no handle was taken during the
  seed. If Shopify stores a copy under another handle, the script deletes that copy, which it
  has just created, and stops.
- Tokens and secrets are never printed.

## Tests

`demo-reviews.test.ts` (rules and the content files) and `demo-review-scripts.test.ts` (the
three scripts against an in-memory Shopify) run in `npm test`. They replace `fetch`, so they
cannot reach the network. They cover dry runs, typed store, idempotency, stop and resume, lost
answers, throttling, taken handles, edited records, an unreadable or invalid manifest, and which
records may be deleted. The real
runs on 16 December 2026 are the only check against Shopify itself.
