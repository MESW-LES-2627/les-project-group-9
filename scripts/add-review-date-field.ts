/**
 * US-061: adds the optional `submitted_at` date field to the
 * `product_review_comment` definition (docs/demo-reviews.md). A separate step:
 * the seed never runs it.
 *
 *   npm run demo-reviews:field                                     dry run (default)
 *   npm run demo-reviews:field -- --write --store=<domain>         adds the field
 *   npm run demo-reviews:field -- --undo                           dry run of the undo
 *   npm run demo-reviews:field -- --undo --write --store=<domain>  deletes the field
 *
 * Only that field is sent to Shopify, and everything else in the definition is
 * compared before and after. The undo stops while any comment holds a date.
 *
 * Environment: PUBLIC_STORE_DOMAIN and the ratings app credentials, which need
 * `write_metaobject_definitions` for a write.
 */
import {pathToFileURL} from 'node:url';
import {
  ADMIN_REVIEW_DATES_QUERY,
  ADMIN_REVIEW_DEFINITION_UPDATE_MUTATION,
} from '../app/graphql/admin/DemoReviews.ts';
import {COMMENT_METAOBJECT_TYPE, SUBMITTED_AT_FIELD} from '../app/lib/ratings/review-model.ts';
import {checkScopes, logUserErrors, runScript, StopError, type AdminGraphql, type UserError} from './admin-script.ts';
import {
  openDemoSession,
  readReviewDefinition,
  runFromCommandLine,
  type DemoScriptDeps,
  type ReviewDefinition,
} from './demo-review-script.ts';

const SCOPES = ['read_metaobject_definitions', 'read_metaobjects', 'write_metaobject_definitions'];
const FIELD_TYPE = 'date_time';

/** The whole change: one optional field. */
export const SUBMITTED_AT_DEFINITION = {
  key: SUBMITTED_AT_FIELD,
  name: 'Submitted at',
  description: 'When the review was written. Empty on real reviews, which use the last edit.',
  type: FIELD_TYPE,
  required: false,
};

const fieldOf = (definition: ReviewDefinition) =>
  definition.fieldDefinitions.find((field) => field.key === SUBMITTED_AT_FIELD);

/** Everything but the date field, to compare before and after. */
const restOf = (definition: ReviewDefinition) =>
  JSON.stringify({
    ...definition,
    fieldDefinitions: definition.fieldDefinitions.filter((field) => field.key !== SUBMITTED_AT_FIELD),
  });

async function countDates(adminGraphql: AdminGraphql): Promise<number> {
  type Page = {
    metaobjects: {
      nodes: Array<{submittedAt: {value: string | null} | null}>;
      pageInfo: {hasNextPage: boolean; endCursor: string | null};
    };
  };
  let count = 0;
  let after: string | null = null;
  do {
    const data: Page = await adminGraphql<Page>(ADMIN_REVIEW_DATES_QUERY, {type: COMMENT_METAOBJECT_TYPE, after});
    count += data.metaobjects.nodes.filter((node) => node.submittedAt?.value).length;
    after = data.metaobjects.pageInfo.hasNextPage ? data.metaobjects.pageInfo.endCursor : null;
  } while (after);
  return count;
}

/** Runs the schema step and returns the process exit code. */
export function changeReviewDateField(deps: DemoScriptDeps): Promise<number> {
  const {log} = deps;
  return runScript(log, async () => {
    const {adminGraphql, scopes, write, undo, store} = await openDemoSession(deps, true);
    checkScopes(scopes, SCOPES, write, log);
    const before = await readReviewDefinition(adminGraphql, COMMENT_METAOBJECT_TYPE);
    if (!before) throw new StopError(`The store has no ${COMMENT_METAOBJECT_TYPE} definition.`);
    log(`Fields of ${COMMENT_METAOBJECT_TYPE}: ${before.fieldDefinitions.map((field) => `${field.key} (${field.type.name})`).join(', ')}`);

    const field = fieldOf(before);
    if (field && field.type.name !== FIELD_TYPE) {
      throw new StopError(`${SUBMITTED_AT_FIELD} exists as ${field.type.name}, not ${FIELD_TYPE}; nothing was changed.`);
    }
    if (Boolean(field) !== undo) {
      log(undo ? 'Nothing to undo: the field does not exist.' : 'Nothing to do: the field exists.');
      return 0;
    }
    if (undo) {
      const dates = await countDates(adminGraphql);
      if (dates > 0) {
        throw new StopError(`${dates} comment(s) hold a review date. Remove the demo reviews first; nothing was changed.`);
      }
    }
    const operation = undo ? {delete: {key: SUBMITTED_AT_FIELD}} : {create: SUBMITTED_AT_DEFINITION};
    const definition = {fieldDefinitions: [operation]};
    log(`Plan for ${store}: metaobjectDefinitionUpdate on ${before.id} with`);
    log(`  ${JSON.stringify(definition)}`);
    if (!write) {
      log('Dry run: nothing was changed.');
      return 0;
    }

    const data = await adminGraphql<{metaobjectDefinitionUpdate: {userErrors: UserError[]} | null}>(
      ADMIN_REVIEW_DEFINITION_UPDATE_MUTATION,
      {id: before.id, definition},
    );
    const errors = data.metaobjectDefinitionUpdate?.userErrors ?? [];
    if (!data.metaobjectDefinitionUpdate || errors.length > 0) {
      logUserErrors(errors, log);
      throw new StopError('Shopify rejected the change.');
    }
    const after = await readReviewDefinition(adminGraphql, COMMENT_METAOBJECT_TYPE);
    if (!after || Boolean(fieldOf(after)) === undo) {
      throw new StopError('Shopify accepted the change, but the definition does not show it.');
    }
    if (restOf(after) !== restOf(before)) {
      throw new StopError('The field was changed, but so was something else in the definition. Check it in the admin.');
    }
    log(`Done and read back: the field was ${undo ? 'deleted' : 'added'}; the rest of the definition is the same.`);
    return 0;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runFromCommandLine(changeReviewDateField);
}
