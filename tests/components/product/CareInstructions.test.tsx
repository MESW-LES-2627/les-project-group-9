import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {CareInstructions} from '~/components/product/CareInstructions';
import type {CareProfileView, ProductCare} from '~/lib/care/care';
import {
  LOCALES,
  LocaleContext,
  createTranslator,
  toAppLocale,
  type LocaleCode,
} from '~/lib/i18n';

const profile: CareProfileView = {
  handle: 'plated-steel-pearl',
  materials: ['Stainless steel', 'Gold-plated finish', 'Mother-of-pearl'],
  sections: [
    {key: 'usagePrecautions', paragraphs: ['Remove before swimming.']},
    {key: 'cleaning', paragraphs: ['Wipe with a soft, dry cloth.', 'Do not soak.']},
    {key: 'drying', paragraphs: ['Pat dry.']},
    {key: 'storage', paragraphs: ['Store in a dry pouch.']},
    {key: 'longTermMaintenance', paragraphs: ['Check the clasp.']},
  ],
  waterGuidance: null,
};

function renderCare(care: ProductCare, code: LocaleCode = 'en') {
  const locale = toAppLocale({language: LOCALES[code].language, country: 'US'});
  render(
    <LocaleContext.Provider value={locale}>
      <CareInstructions care={care} />
    </LocaleContext.Provider>,
  );
  return createTranslator(code);
}

/** The accordion's toggle (a native <summary>, focusable and operable by keyboard). */
function toggle(t: ReturnType<typeof createTranslator>) {
  return screen.getByText(t('product.care.title')).closest('summary') as HTMLElement;
}

describe('CareInstructions', () => {
  // jsdom does not activate <summary> with Enter/Space; tests/e2e/care.spec.ts
  // checks keyboard opening in a real browser.
  it('shows a labelled, closed section whose toggle is reachable by keyboard', async () => {
    const user = userEvent.setup();
    const t = renderCare({status: 'profile', profile});
    const summary = toggle(t);
    const details = summary.closest('details') as HTMLDetailsElement;

    expect(details.open).toBe(false);
    await user.tab();
    expect(summary).toHaveFocus();
    await user.click(summary);
    expect(details.open).toBe(true);
  });

  it('shows every topic of an approved multi-material profile and what it covers', () => {
    const t = renderCare({status: 'profile', profile});
    const terms = screen.getAllByRole('term').map((term) => term.textContent);
    expect(terms).toEqual([
      t('product.care.section.usagePrecautions'),
      t('product.care.section.cleaning'),
      t('product.care.section.drying'),
      t('product.care.section.storage'),
      t('product.care.section.longTermMaintenance'),
    ]);
    expect(
      screen.getByText(
        t('product.care.appliesTo', {
          materials: 'Stainless steel, Gold-plated finish, and Mother-of-pearl',
        }),
      ),
    ).toBeInTheDocument();
    // Paragraphs stay plain text in one node, separated by a blank line.
    const cleaning = screen.getAllByRole('definition')[1];
    expect(cleaning.textContent).toBe('Wipe with a soft, dry cloth.\n\nDo not soak.');
    expect(screen.queryByText(t('product.care.waterGuidance'))).toBeNull();
    expect(screen.queryByText(t('product.care.contact'))).toBeNull();
  });

  it('shows watch water guidance only when the profile carries it', () => {
    const t = renderCare({
      status: 'profile',
      profile: {...profile, waterGuidance: ['No rating confirmed; keep it dry.']},
    });
    const term = screen.getByText(t('product.care.waterGuidance'));
    expect(term.tagName).toBe('DT');
    expect(screen.getByText('No rating confirmed; keep it dry.')).toBeInTheDocument();
  });

  it('introduces a general fallback without listing materials', () => {
    const t = renderCare({status: 'fallback', profile: {...profile, materials: ['Ignored']}});
    expect(screen.getByText(t('product.care.fallbackIntro'))).toBeInTheDocument();
    expect(screen.queryByText(/Ignored/)).toBeNull();
    expect(screen.getAllByRole('term')).toHaveLength(5);
  });

  it('asks the shopper to contact the store and gives no advice when nothing is approved', () => {
    const t = renderCare({status: 'contact'});
    expect(screen.getByText(t('product.care.contact'))).toBeInTheDocument();
    expect(screen.queryAllByRole('term')).toHaveLength(0);
  });

  it('renders Shopify text as plain text, never as markup', () => {
    const {container} = render(
      <LocaleContext.Provider value={toAppLocale({language: 'EN', country: 'US'})}>
        <CareInstructions
          care={{
            status: 'profile',
            profile: {
              ...profile,
              materials: ['<em>Steel</em>'],
              sections: [{key: 'cleaning', paragraphs: ['<img src=x onerror=alert(1)>Rinse.']}],
            },
          }}
        />
      </LocaleContext.Provider>,
    );
    expect(container.querySelector('img, em')).toBeNull();
    expect(screen.getByRole('definition')).toHaveTextContent('<img src=x onerror=alert(1)>Rinse.');
    expect(screen.getByText(/<em>Steel<\/em>/)).toBeInTheDocument();
  });

  it.each([
    ['pt', 'Stainless steel, Gold-plated finish e Mother-of-pearl'],
    ['fr', 'Stainless steel, Gold-plated finish et Mother-of-pearl'],
  ] as const)('lists the materials the way %s writes lists', (code, materials) => {
    const t = renderCare({status: 'profile', profile}, code);
    // Testing Library collapses the French non-breaking space before ":" in the DOM text.
    const sentence = t('product.care.appliesTo', {materials}).replace(/\s+/g, ' ');
    expect(screen.getByText(sentence)).toBeInTheDocument();
  });

  it.each(['pt', 'fr'] as const)('asks the shopper to contact the store in %s', (code) => {
    const t = renderCare({status: 'contact'}, code);
    expect(screen.getByText(t('product.care.contact'))).toBeInTheDocument();
    expect(t('product.care.contact')).not.toBe(createTranslator('en')('product.care.contact'));
  });

  it.each(['pt', 'fr'] as const)('translates the labels in %s and leaves Shopify text as is', (code) => {
    const t = renderCare({status: 'profile', profile}, code);
    const english = createTranslator('en');
    expect(toggle(t)).toHaveTextContent(t('product.care.title'));
    expect(t('product.care.title')).not.toBe(english('product.care.title'));
    const topic = screen.getByText(t('product.care.section.cleaning')).parentElement as HTMLElement;
    expect(within(topic).getByRole('definition')).toHaveTextContent('Wipe with a soft, dry cloth.');
  });
});
