# Vision: Jeweliette

## 1. Vision Statement

To support authentic self-expression with a personalised online destination for fashion jewelry and accessories, combining restricted product personalisation with a discovery experience shaped by each shopper's favorites and stated preferences.

## 2. Mission

Jeweliette brings some of the guidance of an in-store visit to online shopping. Shoppers can record their sizes, material sensitivities and style preferences. The store uses that information to suggest pieces, flag possible allergen matches and help shoppers picture pieces on themselves. Shoppers can also ask a chatbot or contact the team. Material and allergen information comes from the product data the merchant maintains in Shopify: the storefront warns and informs, but it does not certify that a piece is safe for a particular person.

## 3. Stakeholders

| Stakeholder | Interest | Where they meet the product |
| --- | --- | --- |
| Shoppers (guests and signed-in customers) | Find, try on, personalise and buy pieces; trust the information shown | Every storefront feature |
| Product owner | Scope, priorities and acceptance of the stories | GitHub issues and board. Holder: not recorded |
| Store admin | Catalog, content and approvals; triage of reviews, feedback and support messages | Shopify admin: metafields, metaobjects (care profiles, review comments, `store_feedback`, `support_message`), Journal articles. Holder: not recorded |
| Development team (4 members) | Build, test, review and document the storefront | GitHub repository, board, CI |
| Course staff and evaluators (LES, MESW) | Assess each iteration's increment and process | [CLAIM.md](./CLAIM.md), tags, `docs/` |
| Platforms the product depends on | Availability, API limits, terms of use | Shopify (Storefront, Customer Account and Admin APIs, checkout, metaobjects, Oxygen hosting); Google (sign-in through Shopify Customer Accounts, Gemini API for the chatbot); GitHub (repository, Actions, Projects); mock.shop (catalog used by CI) |

## 4. Product Pillars

Each pillar separates what the MVP delivers on `main` (2026-12-18, the code for tag `iter-4`) from the longer-term vision. [mvp.md](./mvp.md) summarises the MVP by outcome, [increment.md](./increment.md) separates what Shopify provides from what the team built, and [backlog.md](./backlog.md) lists every story.

### Personalisation within defined limits

**MVP delivered**
- Restricted customization: on products the merchant marks as customizable, the shopper picks a gem colour from a list set in Shopify and adds an engraving of up to 40 characters. Any personalisation adds a charge, which is shown before adding to the bag.
- Fitting room: try-on variants are kept together and opened as one look.
- Front-camera try-on for earrings and necklaces that have a prepared overlay image, with a photo fallback and a QR code on computers.
- 3D models: rotate and zoom (with touch on phones), loaded on demand, tinted with the selected metal tone, and marked "3D" on product cards.

**Longer-term vision**
- Custom design builder (E14: base, metal, chain, gems, charms).
- Gem colour shown on the 3D model (US-027).
- A fitting room kept across devices (US-023).
- Try-on for rings, bracelets and watches.

### Preference-aware discovery

**MVP delivered**
- Preference profile (allergies, skin tone and undertone, ring sizes, preferred materials, colours and gemstones), which shoppers can edit, export and delete.
- Suggestions from favorites and preferences, leaving out products that match a declared allergy.
- Allergen warnings based on the product's allergen data. A product without allergen data shows no warning.
- Browsing by collection, search, filters and an editorial Trending selection.

**Longer-term vision**
- Skin tone used in suggestions and try-on (it is stored but not used today).

### A boutique-style service online

**MVP delivered**
- A redesigned product page with scroll-following images, zoom, a compact purchase bar and care instructions.
- An interactive homepage hero.
- The Journal.
- Ratings and comments from verified buyers. Comments are published after review in the Shopify admin. Shoppers can sort and filter reviews.
- A chatbot that answers product, policy and order questions and can pass a message to the team.
- A store feedback form.
- Interface in English (US), European Portuguese and French.

**Longer-term vision**
- An admin flow to approve or hide reviews from the storefront side (US-062).
- Past chatbot conversations (US-075).

## 5. Product Principles

1. **Inform, do not overpromise:** personalisation, warnings and size help support the shopper's decision. They depend on the data the merchant maintains and never guarantee fit or the absence of an allergen.
2. **Experiment within supported options:** tools such as the fitting room and customization encourage combining and personalising pieces, within the options the merchant has prepared.
3. **Elegance that does not get in the way:** visual effects and motion stay optional. Buying, accessibility and reduced-motion preferences come first.

## 6. Value Proposition Summary

The outcomes are intended, not measured.

| Target audience need | Jeweliette response | Intended outcome |
| --- | --- | --- |
| Worry about metal allergies and ring sizing | Allergy profile with warnings based on product data, saved ring sizes and a size guide | Better-informed purchases and fewer avoidable returns |
| Hard to picture several pieces together | Fitting room and front-camera try-on for earrings and necklaces; 3D models | More confidence when combining pieces |
| Generic catalogue browsing | Suggestions from favorites and preferences; an editorial Trending selection; a product chatbot | Faster discovery of suitable pieces |

## 7. User stories

The full list of 80 user stories, with milestone and GitHub state, is in [backlog.md](./backlog.md).
