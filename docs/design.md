# Design Report — Jeweliette
#### Beatriz Oziel de Lima - 202510621

<!--
Keep this report in docs/design.md and update it throughout the semester.
Replace all placeholders and remove these comments as you complete the relevant sections.
Make every referenced model, diagram, and code location accessible from this report.
Sections 4–6 are completed progressively, according to the iteration schedule.
-->

## 1. Project overview

Jeweliette is an e-commerce application for fashion jewelry. The project explores personalized product recommendations based on customer preferences and favorite products.

### Technology Choices

- **Shopify Hydrogen:** Proposed storefront framework.
- **React Router:** Used by the selected Hydrogen stack.
- **TypeScript:** Proposed programming language.

The technology choices and their suitability for the course requirements must be validated with the professors.

## 2. Domain discovery and modeling

### 2.1. EventStorming results

<img width="1743" height="896" alt="DOO - ITERATION 0 - Jeweliette" src="https://github.com/user-attachments/assets/ffc06b39-1b85-4e0e-a464-e6e5b91b0dd5" />

#### Main Business Processes

- Creating a customer style profile.
- Adding products to favorites.
- Generating personalized product recommendations.
- Retrieving best-selling products when no similar products are found.

#### Business Rules

- Customer favorites can be used to personalize product recommendations.
- Best-selling products may be presented when no similar products are found.
- The exact timing and trigger for generating recommendations remain undecided.

### 2.2. Domain model

#### Iteration 2

#### Iteration 1

<img width="930" height="657" alt="Jeweliette - Iteration 1 - Domain model" src="https://github.com/user-attachments/assets/2f42789c-7975-40a0-afcd-42d4b61933a8" />

**Main Domain Classes**

- `Customer`
- `Product`
- `PreferenceProfile`
- `FittingRoom`
- `ProductTraits`
- `Recommendation`

#### Iteration 0

<img width="898" height="396" alt="Jeweliette - Iteration 0 - Domain model" src="https://github.com/user-attachments/assets/b069e5ba-c544-4f3f-9637-65e5728e642b" />

**Main Domain Classes**

- `Customer`
- `Product`
- `StyleProfile`
- `Favorite`
- `RecommendationSet`
- `Recommendation`


## 3. High-level architecture

#### Iteration 2

```mermaid
flowchart LR
  Shopper(["Shopper (browser)"])
  Team(["Jeweliette team"])

  subgraph App["«system» Jeweliette storefront — Hydrogen on Oxygen"]
    UI["«component»<br/>Storefront UI<br/>app/components"]
    Routes["«component»<br/>Routes: pages and api.* endpoints<br/>app/routes"]
    I18n["«component»<br/>Translation layer<br/>app/lib/i18n.ts, app/lib/messages"]
    Catalog["«component»<br/>Catalog, Search and Trending<br/>jeweliette-catalog, search, trending"]
    Cart["«component»<br/>Cart and Personalization<br/>customization, personalization-addon"]
    Profile["«component»<br/>Customer Profile<br/>favorites, fitting room, preferences<br/>app/lib/profile"]
    Reco["«component»<br/>Recommendation Engine<br/>app/lib/recommendation"]
    TryOn["«component»<br/>Try-on<br/>app/lib/try-on"]
    Ratings["«component»<br/>Ratings and Reviews<br/>app/lib/ratings"]
    Care["«component»<br/>Product Care<br/>app/lib/care"]
    Blog["«component»<br/>Journal<br/>app/lib/blog"]
  end

  Scripts["«component»<br/>Content scripts: blog and care sync<br/>scripts/ (local, not deployed)"]

  SF["«external system»<br/>Shopify Storefront API<br/>products, collections, cart, metaobjects"]:::ext
  CA["«external system»<br/>Shopify Customer Account API<br/>login, orders, customer metafields"]:::ext
  Admin["«external system»<br/>Shopify Admin API<br/>rating and comment metaobjects"]:::ext
  Checkout["«external system»<br/>Shopify Checkout"]:::ext
  ShopAdmin["«external system»<br/>Shopify Admin<br/>moderation, care approval, Trending curation"]:::ext

  Shopper --> UI
  UI --> Routes
  UI --> I18n
  UI --> TryOn
  Routes --> I18n
  Routes --> Catalog
  Routes --> Cart
  Routes --> Profile
  Routes --> Reco
  Routes --> Ratings
  Routes --> Care
  Routes --> Blog
  Reco -->|favorites and preferences| Profile
  Profile -->|try-on gate for the fitting room| TryOn
  Catalog --> SF
  Cart -->|Cart API| SF
  Reco -->|candidate products| SF
  Care --> SF
  Blog --> SF
  Profile -->|customer metafields| CA
  Ratings -->|delivered orders| CA
  Ratings -->|ratings and comments| Admin
  Scripts --> Admin
  Scripts -.->|token provider| Ratings
  Cart -->|checkout URL| Checkout
  Team --> ShopAdmin
  ShopAdmin -.-> Admin

  classDef ext fill:#f3f3f3,stroke:#888,stroke-dasharray: 4 3
```


#### Iteration 1

<img width="482" height="644" alt="Jeweliette - Iteration 1 - Component Diagram" src="https://github.com/user-attachments/assets/e7b73483-165b-483e-9db7-74262fd4e017" />

#### Iteration 0

<img width="770" height="252" alt="Jeweliette - Iteration 0 - Diagram" src="https://github.com/user-attachments/assets/ba905346-bfb9-4235-8d7e-b98e9534dbcc" />


## 4. Future change scenarios: coupling, cohesion, and design decisions

<!-- Repeat the subsection below for each pattenr instance -->

### 4.1. Scenario 1 — Add a new Trending Page (Iteration 1)

> **Clarification (iteration 2):** this scenario is the iteration 1 analysis and is kept as written. The backlog story for the page, US-076 ([#173](https://github.com/MESW-LES-2627/les-project-group-9/issues/173)), now defines Trending for the MVP as an **editorial selection managed in Shopify** (with its default order set in the admin), not best-selling or newest products; behavioural tracking and automatic popularity scoring are out of its scope. The decision below to keep Trending separate from the recommendation engine still applies. Implemented in US-076 as the `/trending` page over the Shopify `trending` collection, with no dependency on the recommendation engine (see [architecture.md → Trending page](architecture.md#trending-page-us-076)).

#### Change scenario and design context

As analyzed for jewerly store, the plans is to introduce a dedicated Trending Page where customers can explore the most produts, the news, and most recent/popular products in Jeweliette.

The page will be on the nav bar and will display the best-selling products (from Shopify), allowing customer to discover popular items without relying on personalized recommendations.

The proposed change would extend this existing functionality by making trending products accessible through a dedicated page.

**Affected Components**

Storefront UI - Add a new page (already on the nav bar)

Server Routes (API) - New route to obtain the most selling products and the newest ones

Shopify Platform - Give the products data and all information to identify trends

Recoomendation Engine - It wont be changed, is not the same thing as recommendation page

#### Coupling and cohesion analysis

**Coupling Analysis**

We have already the Recommendation Engine that acts very similar as the future Trending Page - however, it will have differnts responsabilities.

Recommendation Engine: Focuses on generating personalized recommendations based on customer preferences

Trending Page: Focuses on displaying pupular products based on sales data in genereal

Making the Trending Page depend directly on the Recommendation Engine would create unnecessary coupling between two distinct functionalities. If we use Recommendation Engine for the Tranding Page, changes in the recommendation logic could also affect the Tranding Page. Creating a separate Trending Products module would make them more independent, even though both use products from the same Shopify catalog.

**Cohesion Analysis**

Creating a separate Trending Products module would give each module a own purpose. The Recommendation Engine would be responsible for personalized recommendations, while Trending Products would show the most popular products. This makes the code more organized and easier to understand and maintain.

#### Alternatives, decision, and consequences

We will decide to create a separate module instead of adding to Recommendation engines because both functionalities have different purposes and should work independently. Both modules will still use the Shopify product catalog. This approach keeps the code more organized and makes it easier to maintain and update each feature.



### 4.2. Scenario 2 — Move product ratings and reviews to an external review service (Iteration 2)

**Written:** 2026-12-12

#### Change scenario and design context

On the previous US (58 and 60), we defined that the customers can rate the products of a delivered order and leave a comment on that rating. As a result, the page shows the average rating, the number of ratings and the published comments. Based on the Shopify usage we had so far, all of this is stored inside Shopify as metaobjects and the logic for approving the comments will be dealt through the Shopify Admin.

- A rating is created once, is never changed and is public at once. A comment is saved as a draft (`in_review`), is published by the team in the Shopify admin, and goes back to review whenever the customer edits it.

The planned change is to replace the storage and moderation of ratings and reviews with an external review service. However, we do not plan to change the rules for only comments on products delivered and our own storefront UI.

This change would be implemented because the current storage only covers the basics. As the store grows, keep the comments under admin sounds too "old" and heavy - not a good innovation. So the team will likely need features that a review service already offers - even implementations like a moderation dashboard, review request emails after delivery, reviews with photos, spam protection and checking the content for the review.

As some researches, the reviews services are a common, low-cost choice and not complicated for implementation (like Judge.me and Yotpo).

**Affected Components**

- The existing ratings and comments would have to be migrated.
- The service's model is different from ours: a review usually holds the stars and the text together, the whole review is moderated, and it can be pending, published, rejected or marked as spam. In our model the rating and the comment are separate, and only the comment is moderated.

The change affects the following domain concepts: `Customer`, `Order`, `Product`, `Rating` and `Comment`

Rating storage - the [`RatingStore`](../app/lib/ratings/rating-store.server.ts) and [`CommentStore`](../app/lib/ratings/comment-store.server.ts) interfaces, their Shopify implementations `ShopifyRatingStore` and `ShopifyCommentStore`, and the factories `createRatingStore` / `createCommentStore`. The interfaces live in the same files as the Shopify implementations, and `comment-store.server.ts` reuses metaobject helpers from `rating-store.server.ts`.

Public reviews - [`product-reviews.server.ts`](../app/lib/ratings/product-reviews.server.ts), loaded by the product page route (`products.$handle.tsx`). It does not go through the store interfaces: it creates the Admin API client and a `ShopifyCommentStore` itself, calls `listProductRatingValues`, and builds its cache key from the Admin API domain.

Ratings service - [`ratings.server.ts`](../app/lib/ratings/ratings.server.ts) applies the rules through the store interfaces, but it catches `RatingStoreError`, a class defined in the Admin API client, and it defines the error codes and views (`RatingErrorCode`, `OrderRatingsView`) used by the UI.

Domain rules - `delivery.ts` (delivered order) and `reviews.ts` (average and count) stay the same, but `rating.ts` also builds the Shopify metaobject handles, and `comment.ts` defines the comment status only as `in_review` or `published`.

Server Routes (API) - `api.order-ratings`, `api.rating-comments` and `account.orders.$id`, which call the two factories in five places.

Storefront UI - `OrderRatings`, `RatingComment` and `ProductReviews`, which import their types from the storage modules (`StoredComment`, `PublicComment`) and from the routes (`RatingActionData`, `CommentActionData`).

Shopify Admin API client - [`admin-client.server.ts`](../app/lib/ratings/admin-client.server.ts) and `admin-token.server.ts` live inside the ratings package; the token provider is also used by the blog and care scripts (`scripts/admin-script.ts`).

Configuration and tests - the service would need its own credentials (`env.d.ts`, `.env.example`), and the store tests (`tests/unit/ratings-store`, `comments-store`, `product-reviews`) and the staging check (`tests/staging/rating-storage.staging.ts`) would change.


#### Coupling and cohesion analysis

We analysed each dependency that the change would touch along the three dimensions of coupling: **strength** (how much knowledge is shared: intrusive, functional, model or contract coupling), **distance** (how far apart the two sides are: same module, same package, different layer, different deployable or external system) and **volatility** (how likely the provider side is to change). A dependency is balanced when high strength comes with low distance, or high distance with low strength; high volatility makes any imbalance more costly.

The current design isolates the write path well: the rules and the ratings service depend on interfaces, so a new store could be added behind the factories. The weak points are the public reviews path, which has no interface; the types that the UI takes from the storage modules and the routes; and the infrastructure placed inside the ratings package. The change would also add new costs: a dependency on an external system with its own credentials, a data migration, and the translation between the service's review model and ours.

In this scenario, the volatile part is the storage and moderation of reviews (it is exactly what would be replaced, and an external service changes with its own API versions, prices and features). The domain rules (only products of a delivered order can be rated, a rating is 1 to 5, the average and count of ratings) have low volatility.

| Dependency | Strength | Distance | Volatility | Assessment |
| --- | --- | --- | --- | --- |
| Ratings service ([`ratings.server.ts`](../app/lib/ratings/ratings.server.ts)) → `RatingStore` / `CommentStore` interfaces | Model: the interfaces mirror the Shopify metaobject model (a rating created once, a comment saved again on each edit, `in_review` / `published`) | Low (same package) | High | Manageable thanks to the low distance, but the interfaces themselves would have to change, because the service's model is different (one review with stars and text, more moderation states). |
| Ratings service → `RatingStoreError` (defined in the Admin API client) | Functional: the service depends on an error class of the infrastructure | Low | High | Unbalanced in direction: the domain service depends on infrastructure, so every new store would have to throw an Admin API error. |
| Public reviews ([`product-reviews.server.ts`](../app/lib/ratings/product-reviews.server.ts)) → `createAdminClient`, `ShopifyCommentStore`, `listProductRatingValues`, `readAdminConfig` | Intrusive: concrete Shopify classes, a function outside the interfaces and the Admin API configuration | Low | High | Main hotspot: there is no point where the implementation can be swapped, so this file would have to be rewritten. |
| Server routes → `createRatingStore` / `createCommentStore` | Model: the factories receive the Admin API environment (`RatingStoreEnv`) | Medium (routes → lib) | High | Acceptable: the change is concentrated in the two factories, but they are called in five places in three routes, and the environment type would change with the new credentials. |
| Storefront UI → `StoredComment`, `PublicComment` (storage modules) and `RatingActionData`, `CommentActionData` (routes) | Model: the UI knows the storage and route response shapes | Moderate (different layer, same application) | High | Unbalanced: a new review model (for example a `rejected` or `spam` status) would ripple from the storage to the UI and the translations. |
| `comment-store.server.ts` → metaobject helpers in `rating-store.server.ts` | Intrusive: shared metaobject internals | Low (same package) | High | Acceptable today, since both adapters would be replaced together. |
| Blog and care scripts → `admin-token.server.ts` | Contract: one small function and its credentials type | High (different deployable and features) | Low (stable OAuth flow) | Balanced as coupling, but badly placed: the token provider lives inside the ratings package, so removing the Shopify storage of ratings could break unrelated scripts. |
| Storefront → external review service (new) | Should be contract only | Maximum (external system) | High (vendor API, pricing, lock-in) | To stay balanced, the strength must be kept low: the service's model must be translated into our own codes and views in one place (an anti-corruption layer), so it does not spread through the code. |

**Cohesion**

The `ratings` package groups three responsibilities that change for different reasons:

- Domain rules - `delivery.ts`, the validation in `rating.ts` and `comment.ts`, and `reviews.ts`. These change only if the business rules change, which this scenario does not do.
- Shopify storage - the two stores, the metaobject helpers and the metaobject handles built in `rating.ts`. These change exactly with this scenario.
- Generic Admin API infrastructure - `admin-client.server.ts` and `admin-token.server.ts`, which change with the Shopify API and are also used outside ratings. The client also carries ratings-specific details (it throws `RatingStoreError` and logs with a `[ratings]` prefix).

Because these three parts share a package, and in some cases a file (`rating.ts` mixes validation with storage handles), the package has low cohesion along the axis of change: replacing the storage forces changes in files that also hold stable rules or shared infrastructure.


#### Alternatives, decision, and consequences

We considered five options.

**A. Keep the current design.** Nothing changes now. If the change happens, a new store for the external service would be written behind the existing `RatingStore` / `CommentStore` interfaces and the two factories would return it; the public reviews path (`product-reviews.server.ts`), the UI types and the error class would be adapted at that time.
- Benefits: no cost or risk now; the write path is already behind interfaces.
- Drawbacks: the weak points found in the analysis stay in place, so the change, if it happens, would cost more (the public reviews path would be rewritten and the new model would ripple to the UI).

**B. Prepare the design for the change (refactor now).** Keep the interfaces and the factories, but:
- move the types used by the UI and the routes (`PublicComment`, `ProductReviewsView`, `RatingErrorCode`, the views and the route responses) into a neutral `app/lib/ratings/contracts.ts`;
- add an interface for the public reviews (for example `ReviewsReader`, with the summary and the published comments), created by a factory and used by `product-reviews.server.ts`, with a cache key that does not depend on the Admin API;
- separate the errors: an `AdminApiError` thrown by the Admin API client, and a store error in the contracts that the Shopify stores translate into;
- move the Admin API client and token provider out of `ratings/` (for example to `app/lib/admin/`), and move the metaobject handles and helpers into the Shopify stores.
- Benefits: the change would be limited to one new store, the factories and the configuration; the UI would no longer depend on storage modules; the scripts would no longer depend on the ratings package.
- Drawbacks: more modules and one more level of indirection, written before the change is certain (YAGNI). It would also not remove the data migration or the work of translating the service's model.

**C. Embed the review service's widget directly in the product page.** The service would render its own reviews and form.
- Benefits: the lowest effort; moderation, emails and photos come with the service.
- Drawbacks: the widget's texts do not go through our translation layer, accessibility and touch targets are outside our control, it adds third-party JavaScript (performance and Content Security Policy), it is not rendered on the server, and our rules (only delivered orders, one rating per customer, order and product) would depend on the service.

**D. Read the review summary from Shopify's standard metafields.** Many review services write the standard product metafields `reviews.rating` and `reviews.rating_count`. The product page could read them through the Storefront API in the existing product query, while new reviews would be sent to the service.
- Benefits: the public path no longer needs the Admin API, and the product query stays the only source of product data.
- Drawbacks: it only covers the summary (average and count); the comments would still come from the service, and it depends on the chosen service writing these metafields.

**E. Hybrid: keep our storage as the source of truth and sync it to the service.**
- Benefits: lower risk, since our rules and data stay with us.
- Drawbacks: the data is duplicated and kept in sync in two places, and moderation would happen in two systems.

**Decision**

We decided to **keep the current design (option A)**. Replacing the review storage is a plausible future change, but it is not planned in the next sprints, so preparing the code for it now (option B) would add modules and indirection for a change that may never happen. The current design already protects the most important part: the business rules and the ratings service depend on interfaces, and the rules that do not change (delivered orders, rating values, average and count) are separate pure functions covered by unit tests.

**Consequences**

- No change to the code now, and no new modules or dependencies.
- The weak points stay documented in this analysis: the public reviews path without an interface, the UI types taken from the storage modules and the routes, the `RatingStoreError` defined in the Admin API client, and the Admin API infrastructure placed inside the ratings package.
- If the change becomes likely, we would first apply option B as a refactoring without changing behaviour (the existing unit tests for the stores, the public reviews and the rules would verify it), and only then add the new store. Option D could then also be used to show the summary on the product page without the Admin API.
- Some of option B is useful even without the change (for example, the UI no longer importing types from storage modules); if we work on the ratings code again, we will consider doing that part.

## 5. Existing design pattern instances

### 5.1. Keeping rating storage out of the rating rules — Repository with a Simple Factory

#### Problem in context

Customers can rate the products of a delivered order and leave a comment on each rating (US-058 to US-060). The rules are the same wherever the data lives: only products of a fully delivered order can be rated, a rating is 1 to 5 and is never changed, and a comment goes back to review every time it is edited. The data, however, is stored as Shopify metaobjects through the Admin API, which means GraphQL queries, metaobject handles, field lists, OAuth tokens and Admin API errors.

If the ratings service talked to the Admin API directly, every rule would be mixed with GraphQL and metaobject details. The rules would be hard to read and to test, and any change of storage (see Scenario 2, section 4.2) would mean rewriting the service. The storefront must also keep working when the Admin API is not configured (for example in CI, which runs against `mock.shop`), so somewhere the code has to decide whether rating storage is available at all.

#### The pattern: selection and implementation

**Pattern and rationale.** We use the **Repository** pattern (Fowler, *Patterns of Enterprise Application Architecture*): a collection-like interface that mediates between the domain and the data source. The ratings service asks for "the ratings for these keys" or "save this comment" and never sees how or where they are stored. The objects are created by two **factory functions**, `createRatingStore` and `createCommentStore`. This is the *Simple Factory* idiom, not the GoF Factory Method: there is no Creator class whose subclasses override a factory method. The factories hide the concrete Shopify classes, put together the Admin API client and its token provider, and return `null` when the Admin API is not configured, which the callers turn into a "ratings unavailable" state.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Repository (interface) | [`RatingStore`](../app/lib/ratings/rating-store.server.ts#L45): `findRatings(keys)`, `createRating(key, rating)` | Ratings are create-only: `createRating` returns `status: 'exists'` instead of overwriting. |
| Repository (interface) | [`CommentStore`](../app/lib/ratings/comment-store.server.ts#L46): `findComments(keys)`, `saveComment(key, rating, text)`, `listPublished(productId, limit)` | `saveComment` creates or replaces the comment and always saves it as a draft. |
| Concrete repository | [`ShopifyRatingStore`](../app/lib/ratings/rating-store.server.ts#L109), [`ShopifyCommentStore`](../app/lib/ratings/comment-store.server.ts#L73) | Implement the interfaces with Admin API metaobjects. They map metaobjects to domain values (`toStoredRating`, `toStoredComment`) and receive the `AdminClient` through the constructor. |
| Identity | [`RatingKey`](../app/lib/ratings/rating.ts#L108) `{customerId, orderId, productId}` | The key that both repositories use; [`ratingHandle`](../app/lib/ratings/rating.ts#L122) and [`commentHandle`](../app/lib/ratings/rating.ts#L130) turn it into a metaobject handle. |
| Data source (gateway) | [`AdminClient`](../app/lib/ratings/admin-client.server.ts#L71) / `ShopifyAdminClient` | Sends the GraphQL requests, manages the token, timeouts and errors. |
| Factory (Simple Factory) | [`createRatingStore`](../app/lib/ratings/rating-store.server.ts#L56), [`createCommentStore`](../app/lib/ratings/comment-store.server.ts#L59) | Read the environment through [`createAdminClient`](../app/lib/ratings/admin-client.server.ts#L80) and return the Shopify store, or `null` when it is not configured. Optional `fetchImpl` and `tokenCache` parameters let tests inject a fake transport. |
| Client (service) | [`loadOrderRatings`](../app/lib/ratings/ratings.server.ts#L50), [`submitRating`](../app/lib/ratings/ratings.server.ts#L141), [`submitComment`](../app/lib/ratings/ratings.server.ts#L206) | Apply the rating rules and depend only on the `RatingStore` and `CommentStore` types. |
| Client (composition root) | [`account.orders.$id`](../app/routes/account.orders.$id.tsx#L127), [`api.order-ratings`](../app/routes/api.order-ratings.tsx#L45), [`api.rating-comments`](../app/routes/api.rating-comments.tsx#L49) | The routes call the factories and pass the stores to the service. |

**Illustration:** UML class diagram of the Repository and its factories. `StoreFactories` and `RatingsService` group module-level functions, not classes. `find*` methods return one result per key, `null` when nothing is stored.

#### Consequences and alternatives

**Benefits.**
- The rating rules in `ratings.server.ts` depend only on the two interfaces (dependency inversion): they contain no GraphQL, handles or tokens, and never name a Shopify class.
- The decision "is rating storage available?" is made in one place, the factories; the routes only check for `null`.
- The factories accept a `fetch` implementation and a token cache, so the unit tests use the real stores against a fake Admin API ([`fakeAdminApi`](../tests/unit/support/ratings-fakes.ts#L239)) without network access. The tests do not use in-memory stores, but the interfaces would allow it.
- A different storage could be added behind the same interfaces and returned by the factories (option A of Scenario 2).

**Liabilities.**
- The interfaces follow the Shopify metaobject model: ratings are create-only and comments always go back to draft because that is how metaobjects and their publish status work. A different storage would have to imitate this behaviour.
- The error the service catches, `RatingStoreError`, is defined in the Admin API client ([`admin-client.server.ts`](../app/lib/ratings/admin-client.server.ts#L16)), so the contract depends on an infrastructure class.
- The pattern is bypassed on the product page: [`product-reviews.server.ts`](../app/lib/ratings/product-reviews.server.ts#L39) creates the Admin client and a `ShopifyCommentStore` itself and calls [`listProductRatingValues`](../app/lib/ratings/rating-store.server.ts#L236), a function that is not part of `RatingStore`.
- The comment store reuses metaobject helpers exported by the rating store (`readByHandles`, `fieldsMatchKey`), and each factory call builds its own Admin client, even when a route needs both stores.

**Alternatives.**
- *Call the Admin API directly in the service (Transaction Script).* Less code and no indirection, but the rules would be mixed with GraphQL and much harder to test and to change.
- *Active Record* (`rating.save()`). A poor fit: the records are remote, create-only metaobjects, and the domain values would carry persistence code.
- *Abstract Factory.* A single `createRatingsStores(env)` returning both stores from one shared Admin client. This is the GoF pattern that would fit a family of related stores; it would avoid creating two clients and give the product page a proper entry point. We did not need it with only one implementation.
- *A dependency injection container.* Too much for the size of the project; the routes already act as the place where the stores are created and passed to the service.



## 6. Existing code smells and possible refactorings

<!-- Repeat the subsection below for each pattern instance -->

### 6.1. [Code smell name]

**Location and evidence.**

**Design consequences.** 

**Possible refactoring.** 

**Implementation status (if applicable).** 
