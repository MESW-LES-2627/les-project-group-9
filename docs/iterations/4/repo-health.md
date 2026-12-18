# Repository health: Iteration 4

Range: tag `iter-3` (`ddafee1`, 2026-12-03 16:13 UTC) to `7985a67` (2026-12-18), the last code change before `iter-4`. Facts were read from git and GitHub (read-only) on 2026-12-18. Each figure says how it was computed.

## Board and stories as issues

| Practice | Evidence |
| --- | --- |
| Every story is an issue | 80 issues labelled `type:user-story` (US-001 to US-080), created from the user story template (`.github/ISSUE_TEMPLATE/user-story.yml`) with Acceptance Criteria and Definition of Done sections |
| Epics group the stories | 17 issues labelled `epic`; stories are their sub-issues |
| Tasks and bugs are tracked | Issue types: 8 Task and 26 Bug (templates `task.yml`, `bug.yml`); tasks are sub-issues of their story |
| Hierarchy | 102 issues have a parent issue; 30 have sub-issues |
| Release scope | Milestones `MVP` (all 68 stories closed) and `Post-MVP` (12 stories open). Eight stories moved from Post-MVP to MVP and were delivered in this iteration ([backlog.md](./backlog.md)) |
| Planning board | GitHub Project 19 with an `Iteration` field; the stories of this increment are linked from [CLAIM.md](./CLAIM.md). End-of-iteration board: [retrospective.md](./retrospective.md#board) |
| PRs linked to stories | 10 of the 11 merged PRs close their story with `Closes #`. #205, a follow-up fix to US-072, does not |

Commands: `gh issue list --state all -L 500 --json number,labels,milestone,state`; GraphQL `issues { issueType, subIssues, parent }`; `gh api repos/.../milestones?state=all`; `closingIssuesReferences` per PR.

## Pull request review

**Review coverage: 9 of 11 merged PRs (82%) had an approving review by another member before merge.** Computed from `reviews(states: APPROVED)` submitted before `mergedAt` by someone other than the author. PRs #205 (US-072 follow-up fix) and #209 (US-063) have no recorded approval.

| PR | Story | Author | Approved by (before merge) | Merged by |
| --- | --- | --- | --- | --- |
| #198 | US-079 | tiagoanoliveira | beoziel | tiagoanoliveira |
| #199 | US-015 | peucastro | matilde-sousa | peucastro |
| #200 | US-014 | peucastro | matilde-sousa | peucastro |
| #202 | US-061 | tiagoanoliveira | matilde-sousa, beoziel | tiagoanoliveira |
| #203 | US-072 | matilde-sousa | beoziel | beoziel |
| #204 | US-012 | peucastro | matilde-sousa, beoziel | tiagoanoliveira |
| #205 | US-072 fix | beoziel | none | beoziel |
| #206 | US-073, US-074 | beoziel | tiagoanoliveira, matilde-sousa | tiagoanoliveira |
| #207 | US-080 | matilde-sousa | beoziel, tiagoanoliveira | tiagoanoliveira |
| #208 | US-016 | matilde-sousa | tiagoanoliveira, beoziel | tiagoanoliveira |
| #209 | US-063 | tiagoanoliveira | none | tiagoanoliveira |

| Measure | Value | How it was computed |
| --- | --- | --- |
| PRs merged | 11 | merge commit in `iter-3..7985a67` |
| PRs with two approving reviewers | 5 (#202, #204, #206, #207, #208) | as above |
| Green CI on the last commit | 11 of 11 (`test` and `e2e` jobs) | `gh pr view <n> --json statusCheckRollup` |
| PRs with written review discussion | 4 (#202, #203, #204, #207) | Review bodies (the review summary); no inline threads were used (`reviewThreads.totalCount` = 0) |

### What makes the reviews effective

- **Reviewers test the change.** In #202, #203, #204 and #207 the reviewer ran the tests, added the missing ones and fixed the bugs they found. Each review summary lists the changes (for example "I reviewed the tests on this PR and added the missing ones").
- **CI runs on every PR.** Lint, typecheck, Vitest with the 85% coverage gate and Playwright run before review, and the coverage report is posted on the PR ([cicd.md](./cicd.md)).
- **The PR template** asks for a summary, the linked story and notes for reviewers (`.github/pull_request_template.md`).
- **Documentation in the same PR.** All 11 PRs changed files in `docs/`.

## Review policy

**Practice followed:**
- work on a `type/short-name` branch and open a PR with the template;
- CI runs on the PR;
- one approval by another member before merge, as stated in the README ("PRs need review by at least one member").

`main` has no branch protection rule. The course organisation's rulesets block force-pushes and deletion (`gh api repos/.../rules/branches/main`).

**Proposed, for the team to adopt** (retrospective action 3):
1. An approving review by another member before every merge, including follow-up fixes and documentation.
2. Every change to `main` goes through a PR.
3. A reviewer who pushes code to a PR describes the change in the review summary, as is already done.

## Next steps

- Apply the review policy above.
- Earlier in the iteration, 28 commits reached `main` without a PR: the first US-079 attempt and its revert (24 commits, re-applied through PR #198), three `docs/design.md` updates and the Iteration 4 AI log draft (`git log --first-parent --no-merges iter-3..7985a67`).
- Tick the DoD boxes in the story issues with the evidence in [verification.md](./verification.md).
