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
  | {kind: 'unknown'};

/** Raw JSON shape requested from the model. */
export type LlmAnswer = {
  answer: string;
  productHandles: string[];
  insufficient: boolean;
};
