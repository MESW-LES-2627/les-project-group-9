# Repository health: Iteration 4

Facts read from GitHub (CLI, read-only) and git on 2026-12-18. Range: tag `iter-3` (`9f55790`) to `7985a67`. Commands are given so each figure can be reproduced.

## Pull requests and reviews

PRs merged after the `iter-3` commit (`gh pr list --state all`, reviews from the GitHub API):

| PR | Change | Author | Approving reviews before merge | Merged by | Opened → first approval | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| #194 | US-076 | tiagoanoliveira | beoziel | author | 1 h 7 min | |
| #195 | US-077 | tiagoanoliveira | beoziel | author | 19 min | |
| #196 | Iteration 3 docs | tiagoanoliveira | **none** | author | none | Documentation only |
| #198 | US-079 | tiagoanoliveira | beoziel | author | 20.5 h | Approved on the last commit |
| #199 | US-015 | peucastro | matilde-sousa | author | 28.5 h | |
| #200 | US-014 | peucastro | matilde-sousa | author | 28.5 h | Stacked on #199 |
| #202 | US-061 | tiagoanoliveira | matilde-sousa, beoziel | author | 2 h | The second reviewer added tests; a merge from `main` followed the last approval |
| #203 | US-072 | matilde-sousa | beoziel | reviewer | 7 h | The reviewer pushed test changes and bug fixes, then approved and merged |
| #204 | US-012 | peucastro | matilde-sousa, beoziel | tiagoanoliveira | 15.5 h | The second reviewer moved code and added tests; a merge from `main` followed the last approval |
| #205 | US-072 fix | beoziel | **none** | author | none | Merged 4 min after opening |
| #206 | US-073, US-074 | beoziel | tiagoanoliveira, matilde-sousa | tiagoanoliveira | 3 min | 2,321 added lines; first approval 3 min after opening |
| #207 | US-080 | matilde-sousa | beoziel, tiagoanoliveira | tiagoanoliveira | 1 h | One reviewer pushed a fix before approving; a merge from `main` followed the approvals |
| #208 | US-016 | matilde-sousa | tiagoanoliveira, beoziel | tiagoanoliveira | 31 min | Approved again after a merge from `main` |
| #209 | US-063 | tiagoanoliveira | **none** | author | none | No `Closes` reference; issue #84 still open |

Also opened: #197 (US-079, first approach), closed without merging on 2026-12-11.

| Measure | Value | How it was computed |
| --- | --- | --- |
| PRs merged | 14 | as above |
| With an approving review by another member before merge | 11 (79%) | `reviews(states: APPROVED)` submitted before `mergedAt` |
| Without an approving review | 3: #196, #205, #209. Reason: no approval recorded | as above |
| Green CI on the last commit | 14 of 14 (`test` and `e2e` jobs) | `gh pr view <n> --json statusCheckRollup` |
| Inline review comments | 0 | `reviewThreads.totalCount` for every PR from #194 on |
| Reviews with a written body | 4 (beoziel on #202, #203, #204, #207, describing added tests and fixed bugs) | review `body` |
| Other PR comments | Only the coverage report bot | `issues/<n>/comments` |
| Merged by their author | 9 of 14 (#194, #195, #196, #198, #199, #200, #202, #205, #209). Six had another member's approval before merge; #196, #205 and #209 did not | `mergedBy` compared with `author` |

## Commits outside pull requests

`main` has **no branch protection** (`gh api repos/.../branches/main/protection` → 404). The only rules are the course organisation's rulesets: no force-push and no deletion (`gh api repos/.../rules/branches/main`).

Non-merge commits on the first-parent history of `main` between `iter-3` and `7985a67` were pushed directly, without a PR: **29** (`git log --first-parent --no-merges iter-3..7985a67`).

| Commits | Date | Author | What |
| --- | --- | --- | --- |
| 12 | 2026-12-11 | tiagoanoliveira | US-079 commits pushed to `main` |
| 12 | 2026-12-11 | tiagoanoliveira | Reverts of those 12 commits, pushed to `main` the same night |
| 3 | 2026-12-12 | Beatriz Oziel de Lima | `docs/design.md` updates |
| 1 | 2026-12-18 | Beatriz Oziel de Lima | `docs/iterations/4/ai-log.md` draft |
| 1 | 2026-12-03 | Pedro Castro | Iteration 3 board screenshot |

The US-079 work then came back through PR #198 as "Revert "Revert …"" commits. Why the commits were pushed to `main` and reverted, and whether they reached production, is not recorded. Git shows the pushes; the Oxygen workflow deploys every push of `main` ([cicd.md](./cicd.md)), but the deployment of those commits was not checked.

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
| Milestones | `MVP` (80 issues: 75 closed, 5 open) and `Post-MVP` (14 open). Since Iteration 3, eight stories moved from Post-MVP to MVP ([backlog.md](./backlog.md)) |
| Labels | Two: `epic` and `type:user-story` |
| Board | GitHub Project 19 of the organisation, with an `Iteration` field (link in [CLAIM.md](./CLAIM.md)). It could not be read for this update (the CLI token lacks `read:project`), so per-story iteration values are not recorded here. End-of-iteration screenshot: [retrospective.md](./retrospective.md#board) |
| DoD boxes in the issues | Unticked in all 11 Iteration 4 story issues; acceptance criteria boxes ticked only in US-061. Evidence for ticking them is in [verification.md](./verification.md) |
| PR ↔ issue links | 11 of the 14 PRs close an issue with `Closes #`; #196 (docs), #205 (US-072 fix) and #209 (US-063) do not | `closingIssuesReferences` |

Commands: `gh issue list --state all -L 500 --json number,labels,milestone,state`; GraphQL `issues { issueType, subIssues, parent }`; `gh api repos/.../milestones?state=all`.
