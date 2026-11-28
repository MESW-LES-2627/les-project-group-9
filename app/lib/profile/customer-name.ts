export type CustomerNameField = 'firstName' | 'lastName';
export type CustomerNameError = 'required';
export type CustomerNameErrors = Partial<
  Record<CustomerNameField, CustomerNameError>
>;

export type CustomerNameResult =
  | {ok: true; value: Record<CustomerNameField, string>}
  | {ok: false; errors: CustomerNameErrors};

const FIELDS: readonly CustomerNameField[] = ['firstName', 'lastName'];


export function validateCustomerName(form: {
  get(name: string): unknown;
}): CustomerNameResult {
  const value = {firstName: '', lastName: ''};
  const errors: CustomerNameErrors = {};

  for (const field of FIELDS) {
    const raw = form.get(field);
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed) value[field] = trimmed;
    else errors[field] = 'required';
  }

  return Object.keys(errors).length ? {ok: false, errors} : {ok: true, value};
}
