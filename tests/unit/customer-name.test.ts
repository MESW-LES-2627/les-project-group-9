import {describe, expect, it} from 'vitest';
import {validateCustomerName} from '../../app/lib/profile/customer-name';

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

describe('validateCustomerName', () => {
  it('accepts and trims both names', () => {
    expect(
      validateCustomerName(form({firstName: ' Ana ', lastName: 'Silva  '})),
    ).toEqual({ok: true, value: {firstName: 'Ana', lastName: 'Silva'}});
  });

  it('accepts one-character names', () => {
    expect(validateCustomerName(form({firstName: 'A', lastName: 'B'}))).toEqual({
      ok: true,
      value: {firstName: 'A', lastName: 'B'},
    });
  });

  it.each([
    ['first name empty', {firstName: '', lastName: 'Silva'}, {firstName: 'required'}],
    ['last name empty', {firstName: 'Ana', lastName: ''}, {lastName: 'required'}],
    ['last name only spaces', {firstName: 'Ana', lastName: ' \t\n'}, {lastName: 'required'}],
    ['last name missing', {firstName: 'Ana'}, {lastName: 'required'}],
    ['both missing', {}, {firstName: 'required', lastName: 'required'}],
  ])('rejects %s', (_label, fields, errors) => {
    expect(validateCustomerName(form(fields))).toEqual({ok: false, errors});
  });

  it('rejects a non-string value such as a file', () => {
    const data = form({lastName: 'Silva'});
    data.append('firstName', new Blob(['Ana']), 'name.txt');

    expect(validateCustomerName(data)).toEqual({
      ok: false,
      errors: {firstName: 'required'},
    });
  });
});
