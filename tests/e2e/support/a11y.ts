import {AxeBuilder} from '@axe-core/playwright';
import type {Page} from '@playwright/test';

/** WCAG 2.2 AA rule tags used for the axe scans. */
export const WCAG_AA_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22aa',
];

/**
 * Critical and serious axe violations inside the given selectors, as short
 * strings (rule id, impact and the first offending targets) for readable
 * failures. Scope scans to the areas a change owns, so unrelated known issues
 * elsewhere on the page do not hide or cause regressions.
 */
export async function seriousViolations(page: Page, include: string[]) {
  let builder = new AxeBuilder({page}).withTags(WCAG_AA_TAGS);
  for (const selector of include) builder = builder.include(selector);
  const {violations} = await builder.analyze();
  return violations
    .filter(
      (violation) =>
        violation.impact === 'critical' || violation.impact === 'serious',
    )
    .map(
      (violation) =>
        `${violation.impact} ${violation.id}: ${violation.nodes
          .slice(0, 3)
          .map((node) => node.target.join(' '))
          .join(' | ')}`,
    );
}
