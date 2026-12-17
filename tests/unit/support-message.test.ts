import {describe, expect, it} from 'vitest';
import {
  MAX_EMAIL_LENGTH,
  MAX_SUPPORT_MESSAGE_LENGTH,
  parseSupportMessage,
} from '../../app/lib/support/message';

const VALID = {email: 'ana@example.com', message: 'Can you help me?'};

describe('parseSupportMessage', () => {
  it('trims the fields and ignores anything else in the body', () => {
    expect(
      parseSupportMessage({
        email: ' ana@example.com ',
        message: ' Hello\r\nthere\u0000 ',
        admin: true,
      }),
    ).toEqual({submission: {email: 'ana@example.com', message: 'Hello\nthere'}});
  });

  it.each(['ana+shop@mail.example.com', 'joão@exemplo.pt'])(
    'accepts the email "%s"',
    (email) => {
      expect(parseSupportMessage({...VALID, email})).toHaveProperty('submission');
    },
  );

  it.each([
    '',
    'ana',
    'ana@example',
    'ana@@example.com',
    'ana@example..com',
    'ana b@example.com',
    'ana@example.com,eve@example.com',
    `${'a'.repeat(MAX_EMAIL_LENGTH)}@example.com`,
  ])('rejects the email "%s"', (email) => {
    expect(parseSupportMessage({...VALID, email})).toEqual({
      error: 'invalid_email',
    });
  });

  it('requires a message of at most the maximum length', () => {
    expect(parseSupportMessage({...VALID, message: ' \n '})).toEqual({
      error: 'empty_message',
    });
    const longest = '💍'.repeat(MAX_SUPPORT_MESSAGE_LENGTH);
    expect(parseSupportMessage({...VALID, message: longest})).toHaveProperty(
      'submission',
    );
    expect(parseSupportMessage({...VALID, message: `${longest}x`})).toEqual({
      error: 'message_too_long',
    });
  });

  it.each([
    [null],
    ['text'],
    [[]],
    [{}],
    [{...VALID, email: 1}],
    [{...VALID, message: null}],
  ])('rejects the payload %j', (body) => {
    expect(parseSupportMessage(body)).toEqual({error: 'invalid_payload'});
  });
});
