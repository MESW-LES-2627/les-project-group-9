# CI/CD: how changes are tested and deployed

This page describes the pipeline as it is configured in `.github/workflows/` and as the GitHub Actions runs show it (read on 2026-12-18). Facts the repository cannot show are marked "not recorded".

## Repositories

| Repository | Role |
| --- | --- |
| `MESW-LES-2627/les-project-group-9` (origin) | The team repository: branches, pull requests, issues, the "Tests" workflow |
| `FEUP-tiago-repositories/lesw` (clone, private) | A copy used for deployment. According to the team, the Hydrogen storefront is connected to this clone because the course organisation's settings do not allow the Hydrogen app to connect to the origin repository |

## Workflows

| Workflow | Active in | Trigger | What it does |
| --- | --- | --- | --- |
| `test.yml` ("Tests") | origin (also runs in the clone) | every pull request; every push to `main` | **Job `test`:** `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:coverage` (Vitest unit and component tests; fails below 85% statements, branches, functions or lines), then a coverage comment on the PR. **Job `e2e`:** installs Playwright Chromium (up to 3 attempts), writes a `.env` with `PUBLIC_STORE_DOMAIN=mock.shop`, runs `npm run test:e2e` against `npm run preview` (the production build served locally), with 2 retries in CI |
| `sync.yml` ("Sync All Branches to Personal Repo") | origin (disabled in the clone) | every push to any branch; branch creation | Force-pushes every `origin/*` ref to the clone (`git push personal '+refs/remotes/origin/*:refs/heads/*' --force`) using the `PERSONAL_PAT` secret. It never deletes branches |
| `oxygen-deployment-1000184067.yml` ("Storefront 1000184067") | clone only (disabled in origin) | every push to any branch | `npm ci`, then `npx shopify hydrogen deploy` with the `OXYGEN_DEPLOYMENT_TOKEN_1000184067` secret. It runs no tests and does not wait for "Tests" |
| `sync-issues.yml` | origin | issue and comment events | Mirrors issues and comments to the clone. Not part of delivery |

## Flow

```mermaid
flowchart LR
  B[Feature branch] -->|push| O[(origin)]
  O -->|pull request| T[Tests: lint, typecheck,<br/>Vitest + 85% coverage,<br/>Playwright on mock.shop]
  T --> R[Review and approval<br/>by a teammate]
  R -->|merge| M[main on origin]
  M -->|push| T2[Tests on main]
  O -->|sync.yml on every push:<br/>force-push of all branches| C[(clone)]
  C -->|Oxygen workflow on every push,<br/>not gated by Tests| X[Shopify Oxygen]
  X -->|production branch:<br/>not recorded| P[Production]
  X -->|staging branch: not recorded| S[Staging]
  X -->|other branches| V[Preview deployments]
  P --> D[(One Shopify store,<br/>shared data)]
  S --> D
  V --> D
```

## What happens on each event

| Event | Tests | Deployment |
| --- | --- | --- |
| Push to a feature branch | Not run by the push itself (`test.yml` runs on push only for `main`) | Synced to the clone, then deployed by Oxygen as a deployment of that branch |
| Pull request opened or updated | "Tests" runs on the PR | As above, from the push |
| Merge to `main` | "Tests" runs on `main` | Synced, then deployed by Oxygen. In the clone's runs read on 2026-12-18, every synced push of `main` was followed by a successful "Storefront" run |
| Direct push to `main` (no PR) | "Tests" runs on `main`, after the fact | Deployed as above, at the same time as the tests |

## Environments

| Environment | Branch | URL | Notes |
| --- | --- | --- | --- |
| Production | not recorded | not recorded | |
| Staging | not recorded | not recorded | The clone has a `dev` branch, last updated at `ddafee1` (2026-12-03), with one deployment run on 2026-12-11. Whether Staging is bound to it is not recorded |
| Previews | other branches | per deployment | Created by the Oxygen workflow on each branch push |

- **One Shopify store.** All deployments (production, staging, previews and local runs) use the same Shopify store ([demo-reviews.md](../../demo-reviews.md)), so data is shared. For example, the demo reviews seeded on 2026-12-16 appear in every environment, and anything written while testing on staging is also in production.
- **Who can deploy.** Anyone who can push to the origin repository triggers the sync and therefore a deployment. Admin access to the clone and to the Hydrogen storefront, and whether anyone deploys manually: not recorded.
- **Secrets** (`PERSONAL_PAT`, `OXYGEN_DEPLOYMENT_TOKEN_1000184067`, the Gemini key and the Admin API credentials on Oxygen) are stored as repository or Oxygen secrets and never in the code.

## Limits

These limits are present today. Each one is listed with how it is mitigated and what we propose (the proposals are also retrospective actions, see [retrospective.md](./retrospective.md)).

| Limit | Mitigation today | Proposal |
| --- | --- | --- |
| **Deployment is not gated by the tests.** The Oxygen workflow deploys every push, including a push whose tests later fail | Merges to `main` normally come through a PR whose "Tests" run is green: all 14 PRs merged in Iteration 4 had successful `test` and `e2e` jobs on their last commit. Feature branches go only to preview deployments | Make the Oxygen workflow wait for "Tests" (for example run it on `workflow_run` of "Tests" with success), or document the accepted risk |
| **`main` has no branch protection.** Only the organisation's rulesets apply (no force-push, no deletion) | Team convention: PR and one approval (README) | Require a PR, one approval and a green "Tests" check on `main`, if the course organisation allows it |
| **Direct pushes reached `main`.** 29 non-merge commits between `iter-3` and `7985a67` were pushed without a PR ([repo-health.md](./repo-health.md)), and each one was deployed | "Tests" still ran on `main` | As above |
| **3D tests skip in CI.** mock.shop has no 3D models or try-on overlays, so 27 of 208 E2E tests skip in CI, including the US-012, US-014 and US-015 tests and the "marker shown" test of US-016 | Unit and component tests cover the logic in CI; the E2E tests run when pointed at the real store (local `.env`). No such run is recorded for Iteration 4 | Run the store-dependent E2E tests on a schedule against a staging deployment or a fixture catalog, and record the result |
| **Flaky tests.** In the last run on `main` (50260302876), two chatbot tests that use the mock.shop catalog passed only on retry | CI retries twice and reports them as flaky | Apply the flaky-test rule in [testing.md](../../testing.md) and record the cause |
| **Real-store checks are manual or opt-in.** `tests/staging/` and `npm run test:staging:*` never run in CI | Documented per feature; writes need an explicit confirmation variable | Record each staging check in the story ([verification.md](./verification.md)) |
| **No separate build step in CI.** The E2E job builds through `npm run preview` without codegen | `npm run build` is part of the local checks before each commit | Add `npm run build` to the "Tests" workflow |
| **The `playwright-report` artifact is probably empty**, and the try-on gate test is skipped in CI because `PUBLIC_STORE_DOMAIN` is only written to `.env` ([architecture.md](../../architecture.md#known-issues), issue 18) | none | Set the variable in the step and use a reporter that writes the folder |
| **The `HEAD` deployment fails on every sync.** `sync.yml` also pushes `origin/HEAD` as a branch named `HEAD`, and its Oxygen deployment fails ("'HEAD' is not a valid branch name") | Harmless to the other deployments | Exclude `HEAD` from the refspec |
| **Stale branches in the clone.** The sync never deletes, so the clone keeps branches deleted in origin (for example `dev` and `feat/us-079-immersive-product`) | none | Prune the clone or decide which branches it must keep |
| **One store for all environments** | Scripts are dry runs by default; test entries are marked and deleted; E2E in CI never writes to a store | Decide whether staging needs its own store |
