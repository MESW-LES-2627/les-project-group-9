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



## 5. Existing design pattern instances

<!-- Repeat the subsection below for each pattern instance -->

### 5.1. [Name the design challenge] — [Pattern name]

#### Problem in context

#### The pattern: selection and implementation

**Pattern and rationale.** 

**Mapping to the implementation.** 

| Pattern role | Concrete implementation | Explanation |
| --- | --- | --- |
| [Pattern element] | [Relevant class, interface, and method names, linked to the relevant code] | [An explanation of the roles and implementation, when needed] |

**Illustration:** 

#### Consequences and alternatives



## 6. Existing code smells and possible refactorings

<!-- Repeat the subsection below for each pattern instance -->

### 6.1. [Code smell name]

**Location and evidence.**

**Design consequences.** 

**Possible refactoring.** 

**Implementation status (if applicable).** 
