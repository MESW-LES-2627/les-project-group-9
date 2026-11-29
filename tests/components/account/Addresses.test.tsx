import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Outlet, createRoutesStub, data} from 'react-router';
import {describe, expect, it} from 'vitest';
import Addresses from '~/routes/account.addresses';
import {createTranslator} from '~/lib/i18n';

const t = createTranslator('en');
const HOME = 'gid://shopify/CustomerAddress/1';
const WORK = 'gid://shopify/CustomerAddress/2';

function address(id: string, city: string) {
  return {
    id,
    firstName: 'Ana',
    lastName: 'Silva',
    company: null,
    address1: 'Rua 1',
    address2: null,
    city,
    zoneCode: 'PT-13',
    zip: '4000-001',
    territoryCode: 'PT',
    phoneNumber: null,
  };
}

function renderAddresses(
  nodes: Array<ReturnType<typeof address>>,
  reply: (form: FormData, method: string) => unknown = () => ({error: null}),
) {
  const customer = {
    defaultAddress: nodes[0] ?? null,
    addresses: {nodes},
  };
  const Stub = createRoutesStub([
    {
      path: '/account',
      Component: () => <Outlet context={{customer}} />,
      children: [
        {
          path: 'addresses',
          Component: Addresses,
          action: async ({request}) => reply(await request.formData(), request.method),
        },
      ],
    },
  ]);
  render(<Stub initialEntries={['/account/addresses']} />);
}

describe('Addresses page', () => {
  it('shows the create form and an empty state', async () => {
    renderAddresses([]);

    expect(await screen.findByRole('heading', {name: t('account.addresses')})).toBeInTheDocument();
    expect(screen.getByText(t('address.none'))).toBeInTheDocument();
    expect(screen.getByRole('button', {name: t('address.createButton')})).toBeEnabled();
    expect(screen.getByRole('checkbox', {name: t('address.default')})).not.toBeChecked();
  });

  it('lists existing addresses and pre-checks the default one', async () => {
    renderAddresses([address(HOME, 'Porto'), address(WORK, 'Lisboa')]);

    expect(await screen.findByText(t('address.existing'))).toBeInTheDocument();
    expect(screen.getAllByRole('button', {name: t('address.save')})).toHaveLength(2);
    expect(screen.getAllByRole('button', {name: t('address.delete')})).toHaveLength(2);

    const home = document.getElementById(HOME) as HTMLFormElement;
    const work = document.getElementById(WORK) as HTMLFormElement;
    expect(within(home).getByRole('checkbox')).toBeChecked();
    expect(within(work).getByRole('checkbox')).not.toBeChecked();
    expect(within(work).getByDisplayValue('Lisboa')).toBeInTheDocument();
  });

  it('shows the error the action returns for that address only', async () => {
    const user = userEvent.setup();
    renderAddresses([address(HOME, 'Porto'), address(WORK, 'Lisboa')], (form, method) => {
      expect(method).toBe('DELETE');
      return data({error: {[String(form.get('addressId'))]: 'Cannot delete'}}, {status: 400});
    });

    await screen.findByText(t('address.existing'));
    const work = document.getElementById(WORK) as HTMLFormElement;
    await user.click(within(work).getByRole('button', {name: t('address.delete')}));

    expect(await within(work).findByText('Cannot delete')).toBeInTheDocument();
    const home = document.getElementById(HOME) as HTMLFormElement;
    expect(within(home).queryByText('Cannot delete')).not.toBeInTheDocument();
  });
});
