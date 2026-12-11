import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {ProductInfoPanel} from '~/components/product/ProductInfoPanel';
import {ProductAbout} from '~/components/product/ProductAbout';
import {ProductDisclosure} from '~/components/product/ProductDisclosure';
import {
  createTranslator,
  LocaleContext,
  toAppLocale,
  type LocaleCode,
} from '~/lib/i18n';
import {parseSafeHtml} from '~/lib/safe-html';

const en = createTranslator('en');
const contact = {status: 'contact'} as const;

function section(label: string) {
  return screen.getByText(label).closest('details') as HTMLDetailsElement;
}

describe('ProductDisclosure', () => {
  it('is a closed native disclosure with a bold heading, an icon and a 52px toggle', async () => {
    const user = userEvent.setup();
    render(
      <ProductDisclosure icon="details" label="Details">
        <p>Inside</p>
      </ProductDisclosure>,
    );

    const details = section('Details');
    const summary = details.querySelector('summary') as HTMLElement;
    expect(details.open).toBe(false);
    expect(summary.className).toContain('min-h-[52px]');
    expect(within(summary).getByText('Details')).toHaveClass('font-semibold');
    expect(summary.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);

    await user.click(summary);
    expect(details.open).toBe(true);
    expect(screen.getByText('Inside')).toBeVisible();
  });
});

describe('ProductInfoPanel', () => {
  it('shows the key facts, materials, care and shipping in this order', () => {
    render(
      <ProductInfoPanel
        facts={[
          {label: en('product.detail.type'), value: 'Rings'},
          {label: en('product.detail.gemstone'), value: 'Zirconia'},
        ]}
        materials={['Gold-plated', 'Stainless steel']}
        care={contact}
      />,
    );

    const headings = [...document.querySelectorAll('summary')].map(
      (summary) => summary.textContent,
    );
    expect(headings).toEqual([
      en('product.details'),
      en('product.materials'),
      en('product.care.title'),
      en('product.shipping'),
    ]);

    const details = section(en('product.details'));
    expect(
      within(details)
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual([en('product.detail.type'), en('product.detail.gemstone')]);
    expect(
      within(details)
        .getAllByRole('definition')
        .map((value) => value.textContent),
    ).toEqual(['Rings', 'Zirconia']);
    expect(
      within(section(en('product.materials'))).getAllByRole('listitem'),
    ).toHaveLength(2);
    expect(
      within(section(en('product.shipping'))).getByText(
        en('product.shippingText'),
      ),
    ).toBeInTheDocument();
  });

  it('leaves out Details and Materials without data, and always keeps Care and Shipping', () => {
    render(<ProductInfoPanel facts={[]} materials={[]} care={contact} />);

    expect(screen.queryByText(en('product.details'))).not.toBeInTheDocument();
    expect(screen.queryByText(en('product.materials'))).not.toBeInTheDocument();
    expect(section(en('product.care.title'))).toHaveAttribute(
      'data-care-status',
      'contact',
    );
    expect(screen.getByText(en('product.care.contact'))).toBeInTheDocument();
    expect(screen.getByText(en('product.shipping'))).toBeInTheDocument();
  });

  it('makes no shipping, return or guarantee promise beyond the existing copy', () => {
    render(<ProductInfoPanel facts={[]} materials={[]} care={contact} />);
    const shipping = section(en('product.shipping'));
    expect(shipping.querySelector('div')?.textContent).toBe(
      en('product.shippingText'),
    );
  });
});

describe('ProductAbout', () => {
  it('shows the sanitized description with the first paragraph as a lead', () => {
    render(
      <ProductAbout
        description={parseSafeHtml('<p>Lead sentence.</p><p>More detail.</p>')}
      />,
    );

    const region = screen.getByRole('region', {name: en('product.about')});
    const body = region.querySelector('[data-description]') as HTMLElement;
    expect(body.firstElementChild).toHaveTextContent('Lead sentence.');
    expect(body.className).toContain('[&>p:first-child]:font-display');
    expect(within(region).getByText('More detail.')).toBeInTheDocument();
  });

  it('keeps lists from the description as lists', () => {
    render(
      <ProductAbout
        description={parseSafeHtml(
          '<ul><li>Gold-plated</li><li>Zirconia</li></ul>',
        )}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('shows nothing without a description', () => {
    const {container} = render(<ProductAbout description={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ['en', 'About this piece'],
    ['pt', 'Sobre esta peça'],
    ['fr', 'À propos de cette pièce'],
  ] as Array<[LocaleCode, string]>)('%s: titles the section', (code, title) => {
    const language = {en: 'EN', pt: 'PT_PT', fr: 'FR'} as const;
    render(
      <LocaleContext.Provider
        value={toAppLocale({language: language[code], country: 'US'})}
      >
        <ProductAbout description={parseSafeHtml('<p>Text.</p>')} />
      </LocaleContext.Provider>,
    );
    expect(screen.getByRole('heading', {name: title})).toBeInTheDocument();
  });
});
