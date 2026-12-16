import {useEffect} from 'react';

type SelectedOptions = ReadonlyArray<{name: string; value: string}>;

/**
 * Keeps the selected options in the product page URL, so it can be shared.
 *
 * Replaces Hydrogen's `useSelectedOptionInUrlParam`, which does the same but
 * also empties `history.state`. React Router keeps the entry's scroll key there:
 * without it, Back to a product page always scrolled to the top (US-061).
 */
export function useSelectedOptionsInUrl(selectedOptions: SelectedOptions): void {
  const options = new URLSearchParams(
    selectedOptions.map(({name, value}) => [name, value]),
  ).toString();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    new URLSearchParams(options).forEach((value, name) => params.set(name, value));
    if (params.size === 0) return;
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${params.toString()}`,
    );
  }, [options]);
}
