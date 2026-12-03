# Retrospective - Iteration 3

## Did Well

- **US Division**: User Stories were well distributed across all members, so no one carried a disproportionate share of the sprint.
- **Estimation**: Estimates were accurate, and the team was able to complete all stories in the iteration.
- **Documentation review before closing**: The team reviewed code and documentation before closing stories, which helped ensure that all information was complete and accurate.

In general, there was a significant progress in the quality of the work done in this iteration, especially the sharing of feedback and the review of work done by other team members, which is a great achievement.

- **Reusable storefront components**: The Trending implementation reused the collection listing, product cards and pagination instead of maintaining a separate catalogue interface. This kept the new editorial page consistent with the existing shopping experience.
- **Shopify-managed editorial content**: The Journal and care instructions introduced content managed outside the application code. The Journal includes article layouts and image slots, while reusable care profiles can be assigned to products and approved in Shopify.
- **Controlled content writes**: The Journal and care scripts used dry runs before real writes. New Journal articles were created unpublished and care profiles were created unapproved, allowing the store admin to review content before displaying it.
- **Regression coverage from real integration failures**: The Journal image upload failure exposed a GraphQL query that the test fake had accepted but Shopify rejected. The fix added regression tests and schema checks rather than only retrying the failed operation.

## Do Differently

- **Board Screenshot**: Include a screenshot of the board at the start of the iteration as well as at the end. Without a starting snapshot it is hard to show how much scope changed during the sprint.
- **Automatization of Shopify content**: The build up of a blog through one personalized APP allowed us to get to know the Shopify API and its limitations. However, the process of creating content is still very manual and time-consuming. We should explore ways to automate this process in future iterations, including the processes involving products, collections, and other content types.
- **3D visual fidelity**: Improve how the 3D viewer represents the currently displayed product image. A functioning viewer is not enough on its own: its visual result should also be reviewed against the product imagery so that shoppers see a coherent representation. The precise rendering changes should be established through a visual review rather than assumed here.
- **Earlier checks against the real Shopify API**: Validate new Admin API queries against the schema and exercise the complete upload or content-assignment flow earlier. The image upload bug showed that passing tests with a permissive fake did not guarantee a valid request to Shopify.
- **Content completion alongside implementation**: Track image generation, expected filenames, image uploads and translations alongside the feature work. The Journal supported image slots before all expected images were available, so working code did not mean every article was visually complete.
- **Keep documentation current within feature reviews**: The later documentation audit corrected stale story states, feature descriptions, test inventories and CI wording. Updating these alongside each feature would reduce the final reconciliation work.
- **Coordinate manual edits and verification**: Avoid editing Shopify content while verification scripts are reading it. During the care-profile checks, manual approval and fallback edits changed the observed state; repeating the checks after editing had stopped made the result clear.

## Puzzles

- **Feedback**: Assess the feedback from Iteration 0 and improve our work.
- **3D review criteria**: Which visual criteria should define an acceptable representation of the current product image in the 3D viewer, and which representative products should be used for that review?
- **Test environment reliability**: How can the recurring product-page timeouts in the 3D viewer, fitting-room and try-on E2E tests be diagnosed and reduced without weakening the assertions? The care implementation report recorded the same failures on its branch and on unmodified main.
- **Content ownership**: Who should own the final checks for article images, translations and care-profile approval, and how should that completion be recorded alongside the technical Definition of Done?

## Lessons learned

- Automated tests, schema validation and checks against a real Shopify store provide different evidence. The Journal upload failure showed why they should complement one another.
- Editorial approval needs a clear distinction from technical availability. Care profiles could exist and be readable through the API without being approved for display on the product page.
- Product-specific care and general fallback content must remain distinct. A material-specific profile marked as a general fallback can show unsuitable guidance on unrelated products.
- Visual validation remains necessary for media-heavy features. The 3D viewer and the Journal image layouts need checks of the rendered result, not only checks that components load and links work.

## Proposed actions for the next iteration

These actions are proposals for team review; owners and targets have not been agreed.

| Proposed action | Rationale | Owner | Target |
| --- | --- | --- | --- |
| Review the 3D viewer against the currently displayed product image and agree on concrete visual acceptance criteria | Improve the coherence and usefulness of the product representation | To be agreed | To be agreed |
| Add an early schema check and a real-store smoke check for new Shopify integration flows | Catch API differences that test fakes may miss | To be agreed | To be agreed |
| Use a content-completion checklist for images, translations and editorial approval | Separate functional implementation from finished storefront content | To be agreed | To be agreed |
| Check documentation and Shopify configuration as part of feature review | Reduce stale descriptions and configuration-related navigation failures | To be agreed | To be agreed |
| Investigate the recurring product-page E2E timeouts against a reproducible baseline | Make failures easier to attribute and verification more reliable | To be agreed | To be agreed |

## Board at the end of Sprint 3

![board](./board.png)