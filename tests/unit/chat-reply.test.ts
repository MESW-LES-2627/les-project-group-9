import {describe, expect, it} from 'vitest';
import {isChatReply} from '../../app/lib/chat/reply';

const STORE_INFO = {
  kind: 'store-info',
  topic: 'returns',
  heading: null,
  paragraphs: ['14 days.'],
  path: '/policies/refund-policy',
};

describe('isChatReply', () => {
  it.each([
    [{kind: 'unknown'}],
    [{kind: 'handoff'}],
    [{kind: 'orders', loggedIn: false}],
    [STORE_INFO],
    [{...STORE_INFO, topic: 'sizing', path: '/pages/size-guide'}],
    [{kind: 'answer', text: null, products: []}],
  ])('accepts %j', (reply) => {
    expect(isChatReply(reply)).toBe(true);
  });

  it.each([
    [null],
    ['unknown'],
    [{kind: 'other'}],
    [{kind: 'orders'}],
    [{...STORE_INFO, topic: 'privacy'}],
    [{...STORE_INFO, paragraphs: [1]}],
    [{...STORE_INFO, path: 'https://evil.example/policies/x'}],
    [{...STORE_INFO, path: '//evil.example/policies/x'}],
  ])('rejects %j', (reply) => {
    expect(isChatReply(reply)).toBe(false);
  });
});
