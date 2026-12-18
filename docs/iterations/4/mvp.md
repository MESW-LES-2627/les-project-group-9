# MVP: Iteration 4

This page summarises the MVP by outcome. The full story list, with milestones and states, is in [backlog.md](./backlog.md). What Shopify provides and what the team built in code is in [increment.md](./increment.md). The test and staging evidence for each Iteration 4 story is in [verification.md](./verification.md).

Source: code on `main` at `7985a67` (2026-12-18) and GitHub issues read on 2026-12-18 (read-only).

## What a shopper can do

- Browse the catalog by collection, search with predictive results, filter and sort, and open an editorial Trending page.
- Open a product page that has:
  - scroll-following images, zoom (by hover, button or tap) and a compact purchase bar;
  - a 3D model that loads on demand, rotates and zooms with touch, and shows the selected metal tone;
  - care instructions;
  - reviews that can be sorted, filtered and paged.
- See a "3D" marker on product cards for pieces with a model.
- Try earrings and necklaces on with the front camera, alone or as a look built in the fitting room.
- Personalise eligible pieces with a gem colour and an engraving, and see the personalisation charge before adding to the bag.
- Save favorites and a preference profile (allergies, ring sizes, materials, colours, gemstones, undertone). The profile drives suggestions and allergen warnings and can be exported or deleted.
- Use the cart drawer and cart page, apply a discount code and check out through Shopify.
- Sign in, including with Google; manage name, addresses and orders; rate and comment on products from delivered orders.
- Read the Journal and the store policies.
- Ask the chatbot about products, shipping, returns, sizing and orders, and send a message to the team when the chatbot cannot help.
- Send feedback about the store from `/feedback`.
- Use all of this in English (US), Portuguese or French, on a phone or a computer.

## What the store admin can do (in the Shopify admin, without code changes)

- Mark customizable products and set their gem colours, engraving limits and charge.
- Create, approve and assign care profiles.
- Publish or keep back review comments.
- Publish Journal articles, which the scripts create unpublished.
- Curate the Trending collection and the homepage content.
- Read and triage store feedback and support messages (`store_feedback` and `support_message` entries).

## Known limits

- Allergen warnings depend on the allergen data in Shopify. No warning does not mean no allergen.
- Try-on covers earrings and necklaces with a prepared overlay only.
- Skin tone is stored but does not change suggestions or try-on.
- The 3D model shows a flat metal tone, and the GLB must be modelled in the metal of the colour option's first value ([product-page.md](../../product-page.md)).
- The chatbot answers from Gemini only when a key is set on the deployment. Otherwise it uses a deterministic product fallback ([chatbot.md](../../chatbot.md)).
- Staging verification is not recorded for the Iteration 4 stories ([verification.md](./verification.md)).

## Status by epic

Counts of user stories by milestone and GitHub state on 2026-12-18. A closed issue does not by itself show that every Definition of Done item was met (see [verification.md](./verification.md)).

| Epic | MVP closed | MVP open | Post-MVP closed | Post-MVP open |
| --- | --- | --- | --- | --- |
| E01: Catalog and navigation | 7 | 0 | 0 | 0 |
| E02: Product page | 6 | 0 | 0 | 0 |
| E03: 3D visualizer | 6 | 0 | 0 | 0 |
| E04: AR try-on | 3 | 0 | 0 | 0 |
| E05: Fitting room | 4 | 0 | 0 | 1 |
| E06: Make your own (restricted) | 4 | 0 | 0 | 1 |
| E07: Favorites and suggestions | 5 | 0 | 0 | 0 |
| E08: Cart and checkout | 4 | 0 | 0 | 0 |
| E09: Account | 5 | 0 | 0 | 0 |
| E10: Slideshow | 2 | 0 | 0 | 0 |
| E11: Content | 2 | 0 | 0 | 0 |
| E12: Language | 2 | 0 | 0 | 0 |
| E13: Non-functional | 2 | 0 | 0 | 0 |
| E14: Custom design builder | 0 | 0 | 0 | 8 |
| E15: Feedback and ratings | 5 | 0 | 0 | 1 |
| E16: Preferences profile | 8 | 0 | 0 | 0 |
| E17: Chatbot | 3 | 0 | 0 | 1 |
| **Total** | **68** | **0** | **0** | **12** |

The open MVP stories are US-048 (every page works on a phone, #69), US-049 (photos when 3D or AR is unavailable, #70) and US-063 (store feedback, #84). US-063 is implemented (PR #209), but its issue is still open because the PR has no `Closes` reference. Whether US-048 and US-049 were planned for Iteration 4 is not recorded: the Project's Iteration field could not be read.
