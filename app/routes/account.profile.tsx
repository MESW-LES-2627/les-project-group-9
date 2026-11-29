import type {CustomerFragment} from 'customer-accountapi.generated';
import type {CustomerUpdateInput} from '@shopify/hydrogen/customer-account-api-types';
import {CUSTOMER_UPDATE_MUTATION} from '~/graphql/customer-account/CustomerUpdateMutation';
import {
  data,
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
  useOutletContext,
} from 'react-router';
import type {Route} from './+types/account.profile';
import {PreferencesData} from '~/components/account/PreferencesData';
import {PreferencesForm} from '~/components/account/PreferencesForm';
import {RingSizeForm} from '~/components/account/RingSizeForm';
import {getPreferenceOptions} from '~/lib/profile/preference-options.server';
import {
  validateCustomerName,
  type CustomerNameErrors,
  type CustomerNameField,
} from '~/lib/profile/customer-name';
import {
  translatorFor,
  translatorFromMatches,
  useTranslation,
  type MessageKey,
} from '~/lib/i18n';

export type ActionResponse = {
  error: string | null;
  fieldErrors?: CustomerNameErrors;
  customer: CustomerFragment | null;
};

const REQUIRED_MESSAGE: Record<CustomerNameField, MessageKey> = {
  firstName: 'profile.error.firstNameRequired',
  lastName: 'profile.error.lastNameRequired',
};

export const meta: Route.MetaFunction = ({matches}) => {
  return [
    {
      title: `${translatorFromMatches(matches)('account.profile')} | Jeweliette`,
    },
  ];
};

export async function loader({context}: Route.LoaderArgs) {
  await context.customerAccount.handleAuthStatus();

  const preferenceOptions = await getPreferenceOptions(context);

  return {preferenceOptions};
}

export async function action({request, context}: Route.ActionArgs) {
  const {customerAccount} = context;
  // Our own messages are translated; Shopify validation messages are passed through.
  const t = translatorFor(customerAccount.i18n);

  if (request.method !== 'PUT') {
    return data({error: t('account.error.method')}, {status: 405});
  }

  const form = await request.formData();

  // Both names are required; blank input never reaches Shopify.
  const name = validateCustomerName(form);
  if (!name.ok) {
    return data(
      {error: null, fieldErrors: name.errors, customer: null},
      {status: 400},
    );
  }

  try {
    const customer: CustomerUpdateInput = name.value;

    const {data, errors} = await customerAccount.mutate(
      CUSTOMER_UPDATE_MUTATION,
      {
        variables: {
          customer,
          language: customerAccount.i18n.language,
        },
      },
    );

    if (errors?.length) {
      throw new Error(errors[0].message);
    }

    if (!data?.customerUpdate?.customer) {
      throw new Error(t('profile.error.update'));
    }

    return {
      error: null,
      customer: data?.customerUpdate?.customer,
    };
  } catch (error: any) {
    return data(
      {error: error.message, customer: null},
      {
        status: 400,
      },
    );
  }
}

/** Required name field with its translated error, linked for screen readers. */
function NameInput({
  field,
  label,
  autoComplete,
  defaultValue,
  error,
}: {
  field: CustomerNameField;
  label: string;
  autoComplete: string;
  defaultValue: string;
  error?: CustomerNameErrors[CustomerNameField];
}) {
  const t = useTranslation();
  const errorId = `${field}-error`;

  return (
    <div>
      <label className="block">
        <span className="text-[11px] uppercase tracking-[0.15em] text-primary">
          {label}
        </span>
        <input
          id={field}
          name={field}
          type="text"
          required
          autoComplete={autoComplete}
          placeholder={label}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          defaultValue={defaultValue}
          className="mt-1 w-full border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-ink aria-[invalid=true]:border-red-700"
        />
      </label>
      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-sm text-red-700">
          {t(REQUIRED_MESSAGE[field])}
        </p>
      ) : null}
    </div>
  );
}

export default function AccountProfile() {
  const {preferenceOptions} = useLoaderData<typeof loader>();
  const account = useOutletContext<{customer: CustomerFragment}>();
  const {state} = useNavigation();
  const action = useActionData<ActionResponse>();
  const customer = action?.customer ?? account?.customer;
  const t = useTranslation();

  return (
    <div className="grid gap-12 lg:grid-cols-2">
      <section>
        <h2 className="font-display text-2xl text-ink">
          {t('profile.personalInfo')}
        </h2>

        <Form method="PUT" className="mt-5 space-y-5">
          <fieldset className="space-y-4">
            <legend className="sr-only">{t('profile.personalInfo')}</legend>

            <NameInput
              field="firstName"
              label={t('address.firstName')}
              autoComplete="given-name"
              defaultValue={customer.firstName ?? ''}
              error={action?.fieldErrors?.firstName}
            />
            <NameInput
              field="lastName"
              label={t('address.lastName')}
              autoComplete="family-name"
              defaultValue={customer.lastName ?? ''}
              error={action?.fieldErrors?.lastName}
            />
          </fieldset>

          {action?.error ? (
            <p role="alert" className="text-sm text-red-700">
              {action.error}
            </p>
          ) : action?.customer && state === 'idle' ? (
            <p role="status" className="text-sm text-primary">
              {t('profile.updated')}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={state !== 'idle'}
            className="bg-primary px-6 py-3 text-[11px] uppercase tracking-widest text-white transition-colors hover:bg-bark disabled:opacity-60"
          >
            {state !== 'idle' ? t('profile.updating') : t('profile.update')}
          </button>
        </Form>
      </section>

      <PreferencesForm options={preferenceOptions} />
      <RingSizeForm />
      <PreferencesData />
    </div>
  );
}
