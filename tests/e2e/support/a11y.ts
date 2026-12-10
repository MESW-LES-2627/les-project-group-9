import {AxeBuilder} from '@axe-core/playwright';
import {expect, type Page} from '@playwright/test';

/**
 * The approved automated accessibility scope (US-079): WCAG 2.0, 2.1 and 2.2
 * level A and AA rules only. Best-practice and AAA rules are not run.
 * Automation cannot prove keyboard, focus, touch, reduced-motion or
 * sticky-content behaviour; those stay manual (docs/product-story.md).
 */
export const WCAG_A_AA_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22a',
  'wcag22aa',
];

/** Runs axe on the page (or `include` selector) and fails with a readable list. */
export async function expectNoWcagViolations(page: Page, include?: string) {
  let builder = new AxeBuilder({page}).withTags(WCAG_A_AA_TAGS);
  if (include) builder = builder.include(include);
  const {violations} = await builder.analyze();
  const summary = violations.map(
    (violation) =>
      `${violation.id} (${violation.impact ?? 'n/a'}): ${violation.help} — ${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join(' | ')}`,
  );
  expect(summary).toEqual([]);
}
