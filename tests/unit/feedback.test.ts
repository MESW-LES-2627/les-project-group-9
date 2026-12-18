import {describe, expect, it} from 'vitest';
import {
  FEEDBACK_SENDS_PER_WINDOW,
  FEEDBACK_WINDOW_MS,
  feedbackErrorField,
  feedbackLength,
  isFeedbackLimitReached,
  isHoneypotFilled,
  MAX_EMAIL_LENGTH,
  MAX_FEEDBACK_LENGTH,
  newFeedbackHandle,
  parseFeedback,
  recentFeedbackSends,
} from '../../app/lib/feedback/feedback';

describe('parseFeedback', () => {
  it('normalises the message and keeps no email when none is given', () => {
    expect(parseFeedback({message: ' Lovely\r\nshop\u0000 '})).toEqual({
      submission: {message: 'Lovely\nshop', email: null},
    });
    expect(parseFeedback({message: 'Hi', email: '   '})).toEqual({
      submission: {message: 'Hi', email: null},
    });
  });

  it('keeps a trimmed email for a reply', () => {
    expect(parseFeedback({message: 'Hi', email: ' ana@example.com '})).toEqual({
      submission: {message: 'Hi', email: 'ana@example.com'},
    });
  });

  it.each(['', ' ', '\n\t \r\n', '\u0000\u0007'])(
    'treats %j as an empty message',
    (message) => {
      expect(parseFeedback({message})).toEqual({error: 'empty_message'});
    },
  );

  it('accepts exactly the maximum length, counting an emoji as one', () => {
    const longest = '💍'.repeat(MAX_FEEDBACK_LENGTH);
    expect(parseFeedback({message: longest})).toHaveProperty('submission');
    expect(parseFeedback({message: `${longest}x`})).toEqual({
      error: 'message_too_long',
    });
    expect(feedbackLength(` ${longest} `)).toBe(MAX_FEEDBACK_LENGTH);
  });

  it.each(['ana', 'ana@example', `${'a'.repeat(MAX_EMAIL_LENGTH)}@example.com`])(
    'rejects the email %j',
    (email) => {
      expect(parseFeedback({message: 'Hi', email})).toEqual({
        error: 'invalid_email',
      });
    },
  );

  it('reports the message before the email', () => {
    expect(parseFeedback({message: ' ', email: 'ana'})).toEqual({
      error: 'empty_message',
    });
  });

  it.each([
    [{message: undefined}],
    [{message: 42}],
    [{message: ['Hi']}],
    [{message: 'Hi', email: 42}],
  ])('rejects a malformed value %j', (input) => {
    expect(parseFeedback(input)).toEqual({error: 'invalid_payload'});
  });
});

describe('feedbackErrorField', () => {
  it('links each error to the field to fix', () => {
    expect(feedbackErrorField('empty_message')).toBe('message');
    expect(feedbackErrorField('message_too_long')).toBe('message');
    expect(feedbackErrorField('invalid_email')).toBe('email');
    expect(feedbackErrorField('unavailable')).toBeNull();
    expect(feedbackErrorField('too_many_requests')).toBeNull();
  });
});

describe('isHoneypotFilled', () => {
  it('is only true for text', () => {
    expect(isHoneypotFilled('https://spam.example')).toBe(true);
    expect(isHoneypotFilled('')).toBe(false);
    expect(isHoneypotFilled('  ')).toBe(false);
    expect(isHoneypotFilled(null)).toBe(false);
  });
});

describe('feedback cooldown', () => {
  const now = 10 * FEEDBACK_WINDOW_MS;

  it('keeps only valid sends within the window, oldest first', () => {
    expect(
      recentFeedbackSends(
        [now - 1000, now - FEEDBACK_WINDOW_MS, 'x', now + 5000, NaN, now - 10],
        now,
      ),
    ).toEqual([now - 1000, now - 10]);
  });

  it('ignores anything that is not a list', () => {
    expect(recentFeedbackSends('5', now)).toEqual([]);
    expect(recentFeedbackSends(undefined, now)).toEqual([]);
  });

  it(`is reached after ${FEEDBACK_SENDS_PER_WINDOW} sends`, () => {
    const sends = Array.from({length: FEEDBACK_SENDS_PER_WINDOW}, (_, i) => now - i);
    expect(isFeedbackLimitReached(recentFeedbackSends(sends.slice(1), now))).toBe(false);
    expect(isFeedbackLimitReached(recentFeedbackSends(sends, now))).toBe(true);
    // A long list from a tampered cookie still counts as the limit, not more.
    expect(recentFeedbackSends([...sends, ...sends], now)).toHaveLength(
      FEEDBACK_SENDS_PER_WINDOW,
    );
  });
});

describe('newFeedbackHandle', () => {
  const HANDLE = /^feedback-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

  it('is the prefix and a random UUID: URL-safe and short', () => {
    const handle = newFeedbackHandle();
    expect(handle).toMatch(HANDLE);
    expect(encodeURIComponent(handle)).toBe(handle);
    expect(handle.length).toBe(45);
  });

  it('is different on every call', () => {
    const handles = new Set(Array.from({length: 500}, () => newFeedbackHandle()));
    expect(handles.size).toBe(500);
  });

  it('takes nothing from the feedback, only the random identifier', () => {
    expect(newFeedbackHandle(() => '0F8FAD5B-D9CB-469F-A165-70867728950E')).toBe(
      'feedback-0f8fad5b-d9cb-469f-a165-70867728950e',
    );
  });

  it('refuses an identifier that is not a UUID', () => {
    expect(() => newFeedbackHandle(() => 'Lovely shop')).toThrow('UUID');
    expect(() => newFeedbackHandle(() => '')).toThrow('UUID');
  });
});
