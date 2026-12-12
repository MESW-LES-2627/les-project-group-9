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

#### Iterations 2 and 3

No changes in iteration 3.

<img width="1269" height="671" alt="Jeweliette - Domain Model - Iteration 2" src="https://github.com/user-attachments/assets/b8bb2516-1ccb-4701-84dd-104fcabf3a56" />


**Main Domain Classes**

- `Customer`
- `Product`
- `ProductVariant`
- `Collection`
- `ProductTraits`
- `CareProfile`
- `CustomizationOptions`
- `Order`
- `OrderLine`
- `Personalization`
- `Rating`
- `Comment`
- `PreferenceProfile`
- `FittingRoom`
- `Recommendation`
- `RecommendationReason`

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

#### Iterations 2 and 3

No changes in iteration 3.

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

I have already the Recommendation Engine that acts very similar as the future Trending Page - however, it will have differnts responsabilities.

Recommendation Engine: Focuses on generating personalized recommendations based on customer preferences

Trending Page: Focuses on displaying pupular products based on sales data in genereal

Making the Trending Page depend directly on the Recommendation Engine would create unnecessary coupling between two distinct functionalities. If I use Recommendation Engine for the Tranding Page, changes in the recommendation logic could also affect the Tranding Page. Creating a separate Trending Products module would make them more independent, even though both use products from the same Shopify catalog.

**Cohesion Analysis**

Creating a separate Trending Products module would give each module a own purpose. The Recommendation Engine would be responsible for personalized recommendations, while Trending Products would show the most popular products. This makes the code more organized and easier to understand and maintain.

#### Alternatives, decision, and consequences

I will decide to create a separate module instead of adding to Recommendation engines because both functionalities have different purposes and should work independently. Both modules will still use the Shopify product catalog. This approach keeps the code more organized and makes it easier to maintain and update each feature.



### 4.2. Scenario 2 — Move product ratings and reviews to an external review service (Iteration 2)

**Written:** 2026-12-12

#### Change scenario and design context

On the previous US (58 and 60), I defined that the customers can rate the products of a delivered order and leave a comment on that rating. As a result, the page shows the average rating, the number of ratings and the published comments. Based on the Shopify usage I had so far, all of this is stored inside Shopify as metaobjects and the logic for approving the comments will be dealt through the Shopify Admin.

- A rating is created once, is never changed and is public at once. A comment is saved as a draft (`in_review`), is published by the team in the Shopify admin, and goes back to review whenever the customer edits it.

The planned change is to replace the storage and moderation of ratings and reviews with an external review service. However, I do not plan to change the rules for only comments on products delivered and my own storefront UI.

This change would be implemented because the current storage only covers the basics. As the store grows, keep the comments under admin sounds too "old" and heavy - not a good innovation. So the team will likely need features that a review service already offers - even implementations like a moderation dashboard, review request emails after delivery, reviews with photos, spam protection and checking the content for the review.

As some researches, the reviews services are a common, low-cost choice and not complicated for implementation (like Judge.me and Yotpo).

**Affected Components**

- The existing ratings and comments would have to be migrated.
- The service's model is different from mine: a review usually holds the stars and the text together, the whole review is moderated, and it can be pending, published, rejected or marked as spam. In my model the rating and the comment are separate, and only the comment is moderated.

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

I analysed each dependency that the change would touch along the three dimensions of coupling: **strength** (how much knowledge is shared: intrusive, functional, model or contract coupling), **distance** (how far apart the two sides are: same module, same package, different layer, different deployable or external system) and **volatility** (how likely the provider side is to change). A dependency is balanced when high strength comes with low distance, or high distance with low strength; high volatility makes any imbalance more costly.

The current design isolates the write path well: the rules and the ratings service depend on interfaces, so a new store could be added behind the factories. The weak points are the public reviews path, which has no interface; the types that the UI takes from the storage modules and the routes; and the infrastructure placed inside the ratings package. The change would also add new costs: a dependency on an external system with its own credentials, a data migration, and the translation between the service's review model and mine.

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
| Storefront → external review service (new) | Should be contract only | Maximum (external system) | High (vendor API, pricing, lock-in) | To stay balanced, the strength must be kept low: the service's model must be translated into my own codes and views in one place (an anti-corruption layer), so it does not spread through the code. |

**Cohesion**

The `ratings` package groups three responsibilities that change for different reasons:

- Domain rules - `delivery.ts`, the validation in `rating.ts` and `comment.ts`, and `reviews.ts`. These change only if the business rules change, which this scenario does not do.
- Shopify storage - the two stores, the metaobject helpers and the metaobject handles built in `rating.ts`. These change exactly with this scenario.
- Generic Admin API infrastructure - `admin-client.server.ts` and `admin-token.server.ts`, which change with the Shopify API and are also used outside ratings. The client also carries ratings-specific details (it throws `RatingStoreError` and logs with a `[ratings]` prefix).

Because these three parts share a package, and in some cases a file (`rating.ts` mixes validation with storage handles), the package has low cohesion along the axis of change: replacing the storage forces changes in files that also hold stable rules or shared infrastructure.


#### Alternatives, decision, and consequences

I considered five options.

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
- Drawbacks: the widget's texts do not go through my translation layer, accessibility and touch targets are outside my control, it adds third-party JavaScript (performance and Content Security Policy), it is not rendered on the server, and my rules (only delivered orders, one rating per customer, order and product) would depend on the service.

**D. Read the review summary from Shopify's standard metafields.** Many review services write the standard product metafields `reviews.rating` and `reviews.rating_count`. The product page could read them through the Storefront API in the existing product query, while new reviews would be sent to the service.
- Benefits: the public path no longer needs the Admin API, and the product query stays the only source of product data.
- Drawbacks: it only covers the summary (average and count); the comments would still come from the service, and it depends on the chosen service writing these metafields.

**E. Hybrid: keep my storage as the source of truth and sync it to the service.**
- Benefits: lower risk, since my rules and data stay under my control.
- Drawbacks: the data is duplicated and kept in sync in two places, and moderation would happen in two systems.

**Decision**

I decided to **keep the current design (option A)**. Replacing the review storage is a plausible future change, but it is not planned in the next sprints, so preparing the code for it now (option B) would add modules and indirection for a change that may never happen. The current design already protects the most important part: the business rules and the ratings service depend on interfaces, and the rules that do not change (delivered orders, rating values, average and count) are separate pure functions covered by unit tests.

**Consequences**

- No change to the code now, and no new modules or dependencies.
- The weak points stay documented in this analysis: the public reviews path without an interface, the UI types taken from the storage modules and the routes, the `RatingStoreError` defined in the Admin API client, and the Admin API infrastructure placed inside the ratings package.
- If the change becomes likely, I would first apply option B as a refactoring without changing behaviour (the existing unit tests for the stores, the public reviews and the rules would verify it), and only then add the new store. Option D could then also be used to show the summary on the product page without the Admin API.
- Some of option B is useful even without the change (for example, the UI no longer importing types from storage modules); if I work on the ratings code again, I will consider doing that part.

## 5. Existing design pattern instances

### 5.1. Separating the rating rules from Shopify storage — Repository

#### Problem in context

Customers can rate the products of a delivered order and leave a comment on the rating (US-058 to US-060). The ratings and comments are saved in Shopify as metaobjects, through the Admin API. The ratings service has several rules (only delivered orders, one rating per product and order, a rating cannot be changed), and I did not want these rules mixed with GraphQL queries, metaobject handles and access tokens. That would make the rules hard to read and to test, and hard to change if I stop using metaobjects (see Scenario 2).

#### The pattern: selection and implementation

**Pattern and rationale.** I used the Repository pattern from Domain-Driven Design. A repository gives access to domain objects as if they were a collection and hides how they are stored. In my case, the service asks the store to "find the ratings for these keys" or "create this rating", and only the Shopify implementation knows about the Admin API. The stores are created by two small functions that return `null` when the Admin API is not configured (for example in CI), so the routes can show that ratings are unavailable.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Repository | [`RatingStore`](../app/lib/ratings/rating-store.server.ts#L45), [`CommentStore`](../app/lib/ratings/comment-store.server.ts#L46) | Interfaces used by the service. |
| Repository implementation | [`ShopifyRatingStore`](../app/lib/ratings/rating-store.server.ts#L109), [`ShopifyCommentStore`](../app/lib/ratings/comment-store.server.ts#L73) | Read and save metaobjects through the Admin API client. |
| Client | [`ratings.server.ts`](../app/lib/ratings/ratings.server.ts#L141) (`submitRating`, `submitComment`, `loadOrderRatings`) | Applies the rules and only knows the interfaces. |
| Creation | [`createRatingStore`](../app/lib/ratings/rating-store.server.ts#L56), [`createCommentStore`](../app/lib/ratings/comment-store.server.ts#L59) | Called by the routes; return the Shopify store or `null`. |

**Illustration:**

<img width="889" height="715" alt="Jeweliette - Repository - Class diagram" src="https://github.com/user-attachments/assets/d1ea04d8-33cc-4601-909e-f13c1d5eb05e" />


#### Consequences and alternatives

The rules no longer depend on Shopify, so they are easier to read, and a different storage could be added behind the same interfaces. The unit tests use the real stores with a fake Admin API, so they run without network access.

The cost is one more layer between the service and the API. Also, the interfaces still follow how metaobjects work (a rating can only be created, a comment goes back to draft when edited), and the product page does not use them: [`product-reviews.server.ts`](../app/lib/ratings/product-reviews.server.ts#L39) creates a `ShopifyCommentStore` directly.

The alternative was to call the Admin API directly in the service. It would be less code, but the rules and the storage would be mixed, and every test would need to know the GraphQL format.

### 5.2. Keeping the try-on independent of the face detection library — Adapter

#### Problem in context

The virtual try-on (US-033) uses the front camera or a photo to place jewellery on the customer's face. To find the face, I use MediaPipe's `FaceLandmarker`, a large external library. Its interface is different from what my components need: it has one method for video and another for images, it needs a "running mode" change before switching between them, and it returns the points in a nested format. If the components used it directly, all of them would depend on MediaPipe, and the tests would need to load it.

#### The pattern: selection and implementation

**Pattern and rationale.** I used the Adapter pattern (GoF), which converts the interface of a class into the interface the clients expect. I defined a small interface, `FaceDetector`, with only what the try-on needs. The components call the adapter, and the adapter calls `FaceLandmarker` and converts the result. The adapter is an object returned by `createFaceDetector`, not a class, which is common in TypeScript.

**Mapping to the implementation.**

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| Target | [`FaceDetector`](../app/lib/try-on/face-landmarker.ts#L12): `detectVideo`, `detectImage`, `close` | The interface the components use. Returns the face points, or `null` when there is no face. |
| Adaptee | `FaceLandmarker` from `@mediapipe/tasks-vision` | External class with `detectForVideo`, `detect` and `setOptions`. |
| Adapter | object returned by [`createFaceDetector`](../app/lib/try-on/face-landmarker.ts#L67) | Calls the MediaPipe methods, changes the running mode when needed and converts the result with [`toPoints`](../app/lib/try-on/face-landmarker.ts#L136). |
| Client | [`CameraStage`](../app/components/try-on/CameraStage.tsx#L158), [`PhotoFallback`](../app/components/try-on/PhotoFallback.tsx#L135) | Only call `detectVideo` and `detectImage`. |

**Illustration:** `MediaPipeFaceDetector` is only a name for the object created by `createFaceDetector`.

<img width="585" height="444" alt="Jeweliette - Adapter - Class diagram" src="https://github.com/user-attachments/assets/30c3c24f-c27c-4c7c-8c5c-430e5b213ad9" />


#### Consequences and alternatives

Only one file knows about MediaPipe, so the components stay simple and the library is only loaded when the try-on is opened. In the component tests, the detector is replaced by a simple fake. If I change the library, only `createFaceDetector` has to change.

On the other hand, the points still follow MediaPipe's face numbering, so another library would also need its points converted. The conversion inside the adapter is also not covered by tests yet.

The alternative was to call MediaPipe directly in the components. It would be simpler at first, but the library would spread through the UI. A class adapter (extending `FaceLandmarker`) was not possible, because the class is loaded on demand and created by an asynchronous method.


## 6. Existing code smells and possible refactorings

<!-- Repeat the subsection below for each code smell -->

### 6.1. Duplicated Code — checks at the start of the API routes

**Location and evidence.** The routes that save customer data start with the same steps: check the HTTP method, check that the request comes from my site, check that the customer is logged in, and read the JSON body. [`api.order-ratings.tsx`](../app/routes/api.order-ratings.tsx#L37) and [`api.rating-comments.tsx`](../app/routes/api.rating-comments.tsx#L41) are almost the same code, and [`api.profile.preferences.tsx`](../app/routes/api.profile.preferences.tsx#L15) repeats the steps again in a slightly different way.

**Design consequences.** When I add a new endpoint, I copy these steps by hand, and it is easy to forget one. This already happened: the ratings routes check the origin of the request, but the profile routes (favorites, fitting room and preferences) do not.

**Possible refactoring.** Use *Extract Method* to move the common steps into one function in `app/lib`, called by every route, and *Move Method* so the shared constants (like `NO_STORE`) live in one place. The status codes and error messages returned today should stay the same; the existing route tests (`api-order-ratings`, `api-rating-comments`) would confirm this. Adding the origin check to the profile routes changes their behaviour, so it would need new tests.

**Implementation status (if applicable).** Not implemented. Only the favorites and fitting room routes already share these steps (`readListOperation`).

### 6.2. Large Class — TryOnDialog

**Location and evidence.** [`TryOnDialog.tsx`](../app/components/try-on/TryOnDialog.tsx#L56) has 435 lines, 9 `useState`, 6 `useRef` and an effect of about 130 lines. The same component starts the camera, loads the jewellery image and the face detector, controls the steps of the try-on, handles errors and renders the screen. The code that stops the camera and shows the photo option is written three times.

**Design consequences.** A small change, for example in the camera errors, means reading and editing the large effect, with the risk of breaking another step. If one of the three copies is changed and the others are not, the camera may stay on. The logic can only be tested by rendering the whole dialog.

**Possible refactoring.** First, *Extract Method* for the repeated "stop camera and show photo" code. Then *Extract Class* to move the state and the steps into a custom hook (for example `useTryOnSession`), so the component only renders. The current component tests for `TryOnDialog` should keep passing, since what the customer sees must not change. The camera start and stop are sensitive, so this should be done in small steps.

**Implementation status (if applicable).** Not implemented.
