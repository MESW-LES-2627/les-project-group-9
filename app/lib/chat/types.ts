import type {StoreTopic} from './intent';

export type ChatMoney = {amount: string; currencyCode: string};

export type ChatProductImage = {
  id?: string | null;
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
};

export type ChatProduct = {
  id: string;
  title: string;
  handle: string;
  image: ChatProductImage | null;
  price: ChatMoney;
  availableForSale: boolean;
};

export type ChatOption = {name: string; values: string[]};

/** A retrieved product with the extra facts the model may use as context. */
export type ChatCandidate = ChatProduct & {
  description: string;
  productType: string;
  vendor: string;
  tags: readonly string[];
  priceMax: ChatMoney;
  options: ChatOption[];
};

export type ChatReply =
  | {
      kind: 'answer';
      /** Model-written plain text, or null for the localized discovery line. */
      text: string | null;
      products: ChatProduct[];
    }
  | {
      /** An excerpt of a store policy or the size guide, word for word. */
      kind: 'store-info';
      topic: StoreTopic;
      heading: string | null;
      paragraphs: string[];
      /** Storefront path of the full policy or page. */
      path: string;
    }
  | {kind: 'orders'; loggedIn: boolean}
  /** The shopper asked for a person. */
  | {kind: 'handoff'}
  | {kind: 'unknown'};

/** Raw JSON shape requested from the model. */
export type LlmAnswer = {
  answer: string;
  productHandles: string[];
  insufficient: boolean;
};
