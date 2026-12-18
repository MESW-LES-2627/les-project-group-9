# CI/CD: how changes are tested and deployed

Every pull request is checked automatically, and every pushed branch is deployed to Shopify Oxygen. Facts come from `.github/workflows/` and the GitHub Actions runs (read on 2026-12-18).

## Flow

```mermaid
flowchart LR
  B[Feature branch] -->|push| O[(Team repository)]
  O -->|pull request| T[Tests: lint, typecheck,<br/>Vitest + 85% coverage,<br/>Playwright E2E]
  T --> R[Review and approval]
  R -->|merge| M[main]
  M --> T2[Tests on main]
  O -->|sync.yml on every push| C[(Deployment clone)]
  C -->|Oxygen workflow on every push| X[Shopify Oxygen]
  X --> P[Production]
  X --> S[Staging]
  X --> V[Preview deployment per branch]
```

## Continuous integration

The "Tests" workflow (`test.yml`) runs on every pull request and on every push to `main`.

| Job | Steps |
| --- | --- |
| `test` | `npm ci`, `npm run lint` (including the rule that rejects untranslated UI text), `npm run typecheck`, `npm run test:coverage` (Vitest unit and component tests; fails below 85% statements, branches, functions or lines). A coverage report is then posted on the PR |
| `e2e` | Installs Playwright Chromium, builds and serves the production bundle (`npm run preview`), and runs the Playwright tests against [mock.shop](https://mock.shop), Shopify's public demo store, so CI needs no store secrets. CI retries a failing test twice |

Results in the last run on `main` (50260302876, `7985a67`):
- 2,388 Vitest tests passed, with coverage of 92.97% statements, 88.46% branches, 91.88% functions and 94.30% lines.
- In Playwright, 179 tests passed and 2 passed on retry.
- The 27 tests that need store data mock.shop does not have (3D models, try-on overlays) were skipped. These run against the real store as an opt-in local run, with `.env` pointing to the store ([testing.md](../../testing.md)).

All 11 PRs merged in Iteration 4 had green `test` and `e2e` jobs on their last commit.

## Deployment

The storefront is a Shopify Hydrogen app hosted on Oxygen.

- **A clone for the Hydrogen connection.** The Hydrogen connection runs on a private clone of the repository (`FEUP-tiago-repositories/lesw`). The course organisation's settings do not allow Shopify's Hydrogen app to connect to the team repository.
- **The sync.** `sync.yml` runs in the team repository on every push and on every branch creation. It force-pushes all branches to the clone with a personal access token (`PERSONAL_PAT`), so every branch in the clone is kept current with the team repository.
- **The deployment.** In the clone, the Oxygen workflow (`oxygen-deployment-1000184067.yml`) runs on every push. It installs the dependencies and runs `npx shopify hydrogen deploy` with the Oxygen token.
- **Deployments per push.** Every pushed branch gets a deployment. The production and staging environments are configured in the Shopify admin. In the runs read on 2026-12-18, every synced push of `main` was followed by a successful deployment.

| Environment | URL |
| --- | --- |
| Production | <https://jeweliette.tiagoanoliveira.pt/> |
| Staging | <https://01ma4hjdb2tyagbtpqkanfy1jb-40b7bbb96c8b22547cd9.myshopify.dev/> |
| Previews | One per branch, created by Oxygen |

All environments use one Shopify store, so catalog and content data (for example the demo reviews seeded on 2026-12-16) are shared ([demo-reviews.md](../../demo-reviews.md)).

Secrets (`PERSONAL_PAT`, the Oxygen token, the Gemini key and the Admin API credentials) are stored as GitHub or Oxygen secrets, never in the code.

## Content operations

Store content that is not code is written by local scripts, each with one command (`npm run blog:sync`, `care:sync`, `demo-reviews:seed` and others; see the README). Every script:
- runs as a dry run by default;
- writes to Shopify only with `--write` and the team's explicit approval;
- creates content unpublished, unapproved or labelled as demo, so the store admin decides what is shown.

## Next steps

- The Oxygen workflow deploys each push in parallel with the tests; make it wait for "Tests" (for example with `workflow_run`).
- Add branch protection on `main` (PR, one approval, green "Tests"), if the course organisation allows it. Today the review and green-CI rules are team practice.
- Exclude `origin/HEAD` from the sync refspec: it creates a `HEAD` branch in the clone whose deployment fails on every sync. Remove stale branches from the clone; the sync never deletes them (for example `dev`).
- Run the store-dependent E2E tests (3D, try-on) on a schedule against staging and keep the results.
- Add `npm run build` to "Tests"; set `PUBLIC_STORE_DOMAIN` in the E2E step so the try-on gate test also runs in CI ([architecture.md](../../architecture.md#known-issues), issue 18).
- Consider a separate store for staging.
