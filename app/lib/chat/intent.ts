import {normalizeText} from './question';

/** Store topics answered from a policy or the size guide (US-073). */
export const STORE_TOPICS = ['shipping', 'returns', 'sizing'] as const;
export type StoreTopic = (typeof STORE_TOPICS)[number];

export type ChatIntent =
  | 'best-selling'
  | 'product-search'
  | 'handoff'
  | 'orders'
  | StoreTopic;

/**
 * Words and phrases that reveal what a question is about, in EN, PT and FR,
 * written as `normalizeText()` returns them (lower case, no accents).
 */
const HANDOFF_PHRASES = [
  'talk to a person', 'talk to someone', 'talk to a human', 'talk to the team',
  'speak to', 'speak with', 'real person', 'human', 'customer service',
  'customer support', 'contact you', 'contact us', 'contact the team',
  'contact someone',
  'falar com', 'pessoa real', 'humano', 'apoio ao cliente', 'contactar',
  'parler a', 'parler avec', 'vraie personne', 'humain', 'conseiller',
  'service client', 'contacter',
];

const RETURNS_PHRASES = [
  'return', 'returns', 'returning', 'returned', 'refund', 'refunds',
  'refunded', 'exchange', 'exchanges', 'send back', 'send it back', 'cancel',
  'cancellation',
  'devolver', 'devolucao', 'devolucoes', 'reembolso', 'reembolsos', 'troca',
  'trocas', 'trocar', 'cancelar', 'cancelamento',
  'retour', 'retours', 'retourner', 'renvoyer', 'rembourser', 'rembourse',
  'remboursement', 'echange', 'echanger', 'annuler', 'annulation',
];

/** The shopper's own order: wins over shipping ("where is my order?"). */
const OWN_ORDER_PHRASES = [
  'my order', 'my orders', 'order status', 'order number', 'track',
  'tracking', 'my package', 'my parcel',
  'minha encomenda', 'minhas encomendas', 'meu pedido', 'meus pedidos',
  'estado da encomenda', 'numero da encomenda', 'rastrear', 'rastreio',
  'ma commande', 'mes commandes', 'statut de la commande',
  'numero de commande', 'suivi', 'suivre', 'mon colis',
];

const SHIPPING_PHRASES = [
  'shipping', 'ship', 'ships', 'shipped', 'delivery', 'deliver', 'delivers',
  'delivered', 'postage',
  'envio', 'envios', 'enviam', 'entrega', 'entregas', 'entregam', 'portes',
  'livraison', 'livraisons', 'livrer', 'livrez', 'expedition', 'expediez',
  'frais de port',
];

/**
 * Asks how to choose a size. A size next to a piece ("the Aura ring in size
 * 7") is a product question, so "size" alone is not enough.
 */
const SIZING_PHRASES = [
  'size guide', 'size chart', 'sizing', 'ring size', 'ring sizes',
  'what size', 'which size', 'my size', 'right size', 'correct size',
  'measure my',
  'guia de tamanhos', 'guia de medidas', 'tabela de tamanhos', 'que tamanho',
  'qual tamanho', 'qual o tamanho', 'qual e o tamanho', 'meu tamanho',
  'tamanho certo', 'tamanho do anel', 'tamanho de anel', 'medir',
  'guide des tailles', 'quelle taille', 'ma taille', 'bonne taille',
  'taille de bague', 'tour de doigt', 'mesurer',
];

/** Any other mention of an order; checked last ("shipping on orders over…"). */
const ORDER_PHRASES = [
  'order', 'orders', 'encomenda', 'encomendas', 'pedido', 'pedidos',
  'commande', 'commandes',
];

const BEST_SELLING_PHRASES = [
  'best selling', 'bestselling', 'best seller', 'bestseller', 'best sellers',
  'bestsellers', 'top selling', 'top seller', 'top sellers', 'most popular',
  'most loved',
  'mais vendido', 'mais vendida', 'mais vendidos', 'mais vendidas',
  'melhor venda', 'melhores vendas', 'mais popular', 'mais populares',
  'mais procurado', 'mais procurada',
  'meilleure vente', 'meilleures ventes', 'plus vendu', 'plus vendue',
  'plus vendus', 'plus vendues', 'plus populaire', 'plus populaires',
];

/** The first rule with a phrase in the question wins. */
const RULES: ReadonlyArray<readonly [ChatIntent, readonly string[]]> = [
  ['handoff', HANDOFF_PHRASES],
  ['returns', RETURNS_PHRASES],
  ['orders', OWN_ORDER_PHRASES],
  ['shipping', SHIPPING_PHRASES],
  ['sizing', SIZING_PHRASES],
  ['best-selling', BEST_SELLING_PHRASES],
  ['orders', ORDER_PHRASES],
];

/**
 * What a question asks for, so it is answered from the right source. Anything
 * without a known phrase is a product search.
 */
export function detectChatIntent(question: string): ChatIntent {
  const text = ` ${normalizeText(question)} `;
  const rule = RULES.find(([, phrases]) =>
    phrases.some((phrase) => text.includes(` ${phrase} `)),
  );
  return rule?.[0] ?? 'product-search';
}

export function isStoreTopic(intent: ChatIntent): intent is StoreTopic {
  return (STORE_TOPICS as readonly string[]).includes(intent);
}
