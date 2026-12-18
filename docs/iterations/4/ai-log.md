# AI log - Iteration 4

> **Draft.** This lists AI usage that can be identified from the available evidence. It is
> not necessarily a complete record of every team member's usage; team members should add
> their own entries.

| Task | LLM / tool | Prompt summary |
| --- | --- | --- |
| Improved the tests | Opus 5.5 | The team member reviewed the existing tests, found which behaviours were missing checks, and gave the model specific instructions for each gap, naming the cases to add. They then reviewed the proposed tests, checked that they matched the expected behaviour, and confirmed that the full suite (unit, component and end-to-end) still passed before keeping the changes. |
| Drafted pull request review comments | Haiku | The team member gave the model the changes under review and the points they wanted to raise, and asked it to write clear and polite review comments. They read each draft, checked it against the code, and edited or removed comments that were wrong or unclear before posting them themselves. |

## Critical assessment

**What worked:**
- **Specific instructions gave better tests.** Naming the missing cases up front kept the new
  tests focused on real gaps instead of repeating checks that already existed.
- **A small model was enough for review comments.** Haiku was fast for wording comments, since
  the team member had already decided what to say.

**What needed caution:**
- **Generated tests still had to be checked.** A test that passes does not prove it checks the
  right behaviour, so each one was read against the expected behaviour before it was kept.
- **Review comments needed checking against the code.** The model only saw what it was given,
  so drafts were verified before posting and the team member stayed responsible for them.
