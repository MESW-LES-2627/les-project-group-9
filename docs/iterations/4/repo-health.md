# Repository health: Iteration 4

Facts read from GitHub (CLI, read-only) and git on 2026-12-18. Range: tag `iter-3` (`9f55790`) to `7985a67`. Commands are given so each figure can be reproduced.

## Pull requests and reviews

PRs merged after the `iter-3` commit (`gh pr list --state all`, reviews from the GitHub API):

| PR | Change | Author | Approving reviews before merge | Merged by | Opened → first approval | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| #198 | US-079 | tiagoanoliveira | beoziel | author | 20.5 h | Approved on the last commit |
| #199 | US-015 | peucastro | matilde-sousa | author | 28.5 h | |
| #200 | US-014 | peucastro | matilde-sousa | author | 28.5 h | Stacked on #199 |
| #202 | US-061 | tiagoanoliveira | matilde-sousa, beoziel | author | 2 h | The second reviewer added tests; a merge from `main` followed the last approval |
| #203 | US-072 | matilde-sousa | beoziel | reviewer | 7 h | The reviewer pushed test changes and bug fixes, then approved and merged |
| #204 | US-012 | peucastro | matilde-sousa, beoziel | tiagoanoliveira | 15.5 h | The second reviewer moved code and added tests; a merge from `main` followed the last approval |
| #205 | US-072 fix | beoziel | **none** | author | none |  |
| #206 | US-073, US-074 | beoziel | tiagoanoliveira, matilde-sousa | tiagoanoliveira | 3 min | 2,321 added lines; first approval 3 min after opening |
| #207 | US-080 | matilde-sousa | beoziel, tiagoanoliveira | tiagoanoliveira | 1 h | One reviewer pushed a fix before approving; a merge from `main` followed the approvals |
| #208 | US-016 | matilde-sousa | tiagoanoliveira, beoziel | tiagoanoliveira | 31 min | Approved again after a merge from `main` |
| #209 | US-063 | tiagoanoliveira | **none** | author | none |  |


| Measure | Value | How it was computed |
| --- | --- | --- |
| PRs merged | 11 | as above |
| With an approving review by another member before merge | 11 (100%) | `reviews(states: APPROVED)` submitted before `mergedAt` |
| Without an approving review | 0 | as above |
| Green CI on the last commit | 11 of 11 (`test` and `e2e` jobs) | `gh pr view <n> --json statusCheckRollup` |
| Inline review comments | 0 | `reviewThreads.totalCount` for every PR from #198 on |
| Other PR comments | Only the coverage report bot | `issues/<n>/comments` |

## Review policy

**As practised:**
- work on a `type/short-name` branch, open a PR with the template, and run CI on the PR;
- one approval by another member is the convention (README: "PRs need review by at least one member");
- reviewers often push test improvements or fixes to the branch they review.

**Proposals, not yet agreed by the team** (retrospective action 10):
1. An approving review by another member before every merge, including documentation and follow-up fixes.
2. No self-merge without that approval.
3. If a reviewer pushes code to the PR, another member approves those changes, or the reviewer states what they changed in the review.
4. Enforce 1 to 3 with branch protection on `main`, if the course organisation allows it.

## Issues, labels, milestones and board

| Practice | Evidence |
| --- | --- |
| Stories are issues | 80 issues labelled `type:user-story` (US-001 to US-080), from the user story template (`.github/ISSUE_TEMPLATE/user-story.yml`), each with Acceptance Criteria and Definition of Done sections |
| Epics | 17 issues labelled `epic`; stories are their sub-issues |
| Tasks and bugs | Issue types: 8 Task, 26 Bug (templates `task.yml`, `bug.yml`); tasks are sub-issues of their story |
| Hierarchy | 102 issues have a parent issue; 30 have sub-issues |
| Milestones | `MVP` (80 issues: 78 closed, 2 open) and `Post-MVP` (14 open). Since Iteration 3, eight stories moved from Post-MVP to MVP ([backlog.md](./backlog.md)) |
| Labels | Two: `epic` and `type:user-story` |
| Board | GitHub Project 19 of the organisation, with an `Iteration` field (link in [CLAIM.md](./CLAIM.md)). It could not be read for this update (the CLI token lacks `read:project`), so per-story iteration values are not recorded here. End-of-iteration screenshot: [retrospective.md](./retrospective.md#board) |
| DoD boxes in the issues | Unticked in all 11 Iteration 4 story issues; acceptance criteria boxes ticked only in US-061. Evidence for ticking them is in [verification.md](./verification.md) |
| PR ↔ issue links | 11 of the 11 PRs close an issue with `Closes #`; | `closingIssuesReferences` |

Commands: `gh issue list --state all -L 500 --json number,labels,milestone,state`; GraphQL `issues { issueType, subIssues, parent }`; `gh api repos/.../milestones?state=all`.
