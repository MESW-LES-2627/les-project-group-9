export const MAX_QUESTION_LENGTH = 300;
export const MAX_SEARCH_TERMS = 12;

/**
 * Words that do not help find a product. Combined across EN, PT and FR so a
 * shopper can ask in any supported language. Avoid short words that are
 * meaningful in another language (for example French "or" = gold).
 */
const STOPWORDS = new Set([
  // English
  'what', 'which', 'where', 'who', 'when', 'why', 'how', 'much', 'many',
  'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being', 'do', 'does',
  'did', 'have', 'has', 'had', 'can', 'could', 'would', 'should', 'will',
  'shall', 'you', 'your', 'yours', 'i', 'me', 'my', 'mine', 'we', 'our',
  'us', 'they', 'them', 'their', 'it', 'its', 'this', 'that', 'these',
  'those', 'the', 'an', 'of', 'for', 'with', 'in', 'on', 'at', 'to',
  'from', 'by', 'about', 'and', 'but', 'if', 'then', 'than', 'so', 'some',
  'any', 'please', 'show', 'find', 'see', 'tell', 'give', 'looking', 'look',
  'need', 'want', 'know', 'there', 'here', 'product', 'products', 'piece',
  'pieces', 'item', 'items', 'got', 'sell', 'sells', 'available',
  'availability', 'price', 'cost', 'hello', 'hi', 'thanks', 'thank',
  // Portuguese
  'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'em', 'no',
  'na', 'nos', 'nas', 'por', 'pelo', 'pela', 'para', 'com', 'sem', 'sobre',
  'que', 'qual', 'quais', 'quem', 'onde', 'quando', 'como', 'quanto',
  'quanta', 'quantos', 'quantas', 'e', 'sao', 'estou', 'esta', 'tem',
  'tens', 'temos', 'tenho', 'ha', 'eu', 'tu', 'ele', 'ela', 'voces', 'mim',
  'meu', 'minha', 'meus', 'minhas', 'teu', 'tua', 'seu', 'sua', 'seus',
  'suas', 'isto', 'isso', 'este', 'esse', 'essa', 'procurar', 'procuro',
  'procure', 'quero', 'queria', 'gostaria', 'pode', 'podes', 'podia',
  'ver', 'mostrar', 'mostra', 'encontrar', 'encontra', 'dizer', 'diz', 'saber',
  'sei', 'favor', 'obrigado', 'obrigada', 'ola', 'produto', 'produtos',
  'peca', 'pecas', 'artigo', 'artigos', 'preco', 'custa', 'custo',
  'disponivel', 'disponiveis', 'vende', 'vendem', 'existe', 'existem',
  // French
  'le', 'la', 'les', 'une', 'des', 'du', 'au', 'aux', 'en', 'dans', 'sur',
  'sous',
  'avec', 'sans', 'pour', 'par', 'qui', 'quoi', 'quel', 'quelle', 'quels',
  'quelles', 'ou', 'quand', 'comment', 'combien', 'est', 'sont', 'etait',
  'etre', 'ai', 'as', 'avons', 'avez', 'ont', 'je', 'tu', 'il', 'elle',
  'on', 'nous', 'vous', 'ils', 'elles', 'te', 'se', 'moi', 'toi', 'mon',
  'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'notre', 'nos',
  'votre', 'vos', 'ce', 'cet', 'cette', 'ces', 'cela', 'ceci', 'ca',
  'cherche', 'cherchez', 'voudrais', 'veux', 'voulez', 'peux', 'pouvez',
  'pourriez', 'montrer', 'montre', 'montrez', 'trouver', 'trouve',
  'trouvez', 'dire', 'dites', 'sais', 'plait', 'svp', 'merci', 'bonjour',
  'produit', 'produits', 'piece', 'pieces', 'article', 'articles', 'prix',
  'cout', 'coute', 'couter', 'disponible', 'disponibles', 'vend', 'vendez',
  'vendre', 'existe', 'existent',
]);

/** Trims a shopper message and collapses whitespace; null when unusable. */
export function normalizeQuestion(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const question = value.replace(/\s+/g, ' ').trim();
  if (!question || question.length > MAX_QUESTION_LENGTH) return null;
  return question;
}

export type ChatIntent = 'best-selling' | 'product-search';

const BEST_SELLING_PHRASES = [
  // English
  'best selling',
  'bestselling',
  'best seller',
  'bestseller',
  'best sellers',
  'bestsellers',
  'top selling',
  'top seller',
  'top sellers',
  'most popular',
  'most loved',
  // Portuguese
  'mais vendido',
  'mais vendida',
  'mais vendidos',
  'mais vendidas',
  'melhor venda',
  'melhores vendas',
  'mais popular',
  'mais populares',
  'mais procurado',
  'mais procurada',
  // French
  'meilleure vente',
  'meilleures ventes',
  'plus vendu',
  'plus vendue',
  'plus vendus',
  'plus vendues',
  'plus populaire',
  'plus populaires',
] as const;

/**
 * Recognizes catalog questions that ask for ranking rather than a named
 * product (for example "what's the top selling item?"). Those retrieve the
 * store's best-selling products directly instead of running a product search.
 */
export function detectChatIntent(question: string): ChatIntent {
  const text = ` ${normalizeText(question)} `;
  return BEST_SELLING_PHRASES.some((phrase) =>
    text.includes(` ${phrase} `),
  )
    ? 'best-selling'
    : 'product-search';
}

/**
 * Lowercases, strips accents, spells out "œ"/"æ" (NFD keeps them whole) and
 * turns anything non-alphanumeric into spaces.
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Plural endings in EN, PT and FR, with the singular endings they may hide. */
const PLURAL_ENDINGS: ReadonlyArray<readonly [plural: string, singular: string]> = [
  ['s', ''], // rings, pulseiras, bagues
  ['es', ''], // brooches, colares
  ['ies', 'y'], // rubies
  ['ais', 'al'], // cristais
  ['eis', 'el'], // aneis
  ['oes', 'ao'], // coracoes
  ['ns', 'm'], // nuvens
  ['x', ''], // bijoux
  ['aux', 'al'], // cristaux
];

/** Below this length a final "s" or "x" is usually part of the word (gas). */
const MIN_PLURAL_LENGTH = 4;

/**
 * A normalized word and the singulars it may be the plural of. The language is
 * unknown, so some forms are not real words; compare forms with forms, never
 * show them.
 */
export function wordForms(word: string): string[] {
  if (word.length < MIN_PLURAL_LENGTH) return [word];
  return [
    word,
    ...PLURAL_ENDINGS.filter(([plural]) => word.endsWith(plural)).map(
      ([plural, singular]) => word.slice(0, -plural.length) + singular,
    ),
  ];
}

/** Significant search terms in the shopper's question, in order. */
export function extractSearchTerms(question: string): string[] {
  const terms: string[] = [];
  for (const token of normalizeText(question).split(' ')) {
    if (!token || token.length < 2 || STOPWORDS.has(token)) continue;
    if (terms.includes(token)) continue;
    terms.push(token);
    if (terms.length === MAX_SEARCH_TERMS) break;
  }
  return terms;
}
