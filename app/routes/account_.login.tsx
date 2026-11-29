import {redirect} from 'react-router';
import type {Route} from './+types/account_.login';
import {resolveLoginReturnTo} from '~/lib/redirect';

export async function loader({request, context}: Route.LoaderArgs) {
  const url = new URL(request.url);

  // Hydrogen falls back to an unchecked Referer when return_to is missing or
  // invalid, so always hand it a validated same-origin path (US-078).
  const returnTo = resolveLoginReturnTo(request);
  if (url.searchParams.get('return_to') !== returnTo) {
    url.searchParams.set('return_to', returnTo);
    url.searchParams.delete('redirect');
    return redirect(`${url.pathname}${url.search}`);
  }

  const acrValues = url.searchParams.get('acr_values') || undefined;
  const loginHint = url.searchParams.get('login_hint') || undefined;
  const loginHintMode = url.searchParams.get('login_hint_mode') || undefined;
  const locale = url.searchParams.get('locale') || undefined;

  return context.customerAccount.login({
    countryCode: context.storefront.i18n.country,
    acrValues,
    loginHint,
    loginHintMode,
    locale,
  });
}
