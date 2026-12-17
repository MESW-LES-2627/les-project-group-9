import {STORE_TOPICS} from './intent';
import type {ChatProduct, ChatReply} from './types';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return !!value && typeof value === 'object';
}

function isChatProduct(value: unknown): value is ChatProduct {
  if (!isRecord(value)) return false;
  const {price, image} = value;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.handle === 'string' &&
    typeof value.availableForSale === 'boolean' &&
    isRecord(price) &&
    typeof price.amount === 'string' &&
    typeof price.currencyCode === 'string' &&
    (image === null || (isRecord(image) && typeof image.url === 'string'))
  );
}

function isStoreInfo(reply: UnknownRecord): boolean {
  return (
    (STORE_TOPICS as readonly unknown[]).includes(reply.topic) &&
    (reply.heading === null || typeof reply.heading === 'string') &&
    Array.isArray(reply.paragraphs) &&
    reply.paragraphs.every((paragraph) => typeof paragraph === 'string') &&
    typeof reply.path === 'string' &&
    /^\/(?:policies|pages)\//.test(reply.path)
  );
}

/** Checks the body of `POST /api/chat` before the chat window renders it. */
export function isChatReply(value: unknown): value is ChatReply {
  if (!isRecord(value)) return false;
  switch (value.kind) {
    case 'unknown':
    case 'handoff':
      return true;
    case 'orders':
      return typeof value.loggedIn === 'boolean';
    case 'store-info':
      return isStoreInfo(value);
    case 'answer':
      return (
        (value.text === null || typeof value.text === 'string') &&
        Array.isArray(value.products) &&
        value.products.every(isChatProduct)
      );
    default:
      return false;
  }
}
