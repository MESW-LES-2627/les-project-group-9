# Definition of Done

A user story is done when every item below is met **and** its evidence is recorded in the story's issue. A box is ticked only when the evidence exists. If an item cannot be met, the box stays unticked and the reason is written next to it.

Tests follow the [testing policy](testing.md#testing-policy).

The six items are unchanged and match the user story template. The evidence column was added in Iteration 4. It is a **proposal, not yet agreed by the team**, and is applied in [verification.md](iterations/4/verification.md) to decide which boxes can honestly be ticked.

| Item | Evidence that allows the box to be ticked |
| --- | --- |
| Unit & integration tests written and passing | The PR adds or updates the tests for the changed `app/lib` code, routes and interactive components, and the "Tests" `test` job is green on the PR's last commit |
| End-to-End tests written and passing | Each acceptance criterion has an E2E test that runs in CI, or a recorded run (date, environment, result) when the test skips on mock.shop; the "Tests" `e2e` job is green |
| Documentation updated | The PR updates the affected files in `docs/`, `README.md` or `CLAUDE.md` |
| Code reviewed by at least one member and merged | An approving review by a member other than the author, given before the merge, and the PR merged into `main` |
| Feature deployed to staging and verified | The merge commit is deployed to staging, and a check of each acceptance criterion on staging is recorded (date, URL, who, result) |
| Ready for production deployment | All items above are met and the change is on `main` |

Acceptance criteria are written as Given/When/Then, with one observable behaviour per criterion. Component tests support a criterion but are not acceptance tests (see [testing.md → Test levels](testing.md#test-levels)).

The per-story evidence for Iteration 4 is in [iterations/4/verification.md](iterations/4/verification.md).
