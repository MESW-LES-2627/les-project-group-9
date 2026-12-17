import {describe, expect, it} from 'vitest';
import {
  detectChatIntent,
  isStoreTopic,
  type ChatIntent,
} from '../../app/lib/chat/intent';

const QUESTIONS: Record<ChatIntent, string[]> = {
  'best-selling': [
    "what's the top selling item?",
    'What is your best-selling product?',
    'Show me your bestsellers',
    'most popular pieces',
    'Qual é o artigo mais vendido?',
    'melhores vendas',
    'Quelle est la meilleure vente ?',
    'votre produit le plus vendu',
    'Best-seller',
  ],
  shipping: [
    'How long does shipping take?',
    'Do you deliver to Portugal?',
    'Is shipping free on orders over €100?',
    'Quanto custa o envio?',
    'Fazem entregas em França?',
    'Quels sont les frais de livraison ?',
  ],
  returns: [
    'What is your return policy?',
    'Can I return my order?',
    'How do I get a refund?',
    'Can I cancel my order?',
    'Posso devolver um anel?',
    'Como funcionam as devoluções?',
    'Puis-je échanger une bague ?',
    'Quel est le délai de remboursement ?',
  ],
  sizing: [
    'Do you have a size guide?',
    'How do I know my ring size?',
    'What size should I buy?',
    'Qual é o meu tamanho?',
    'Como posso medir o dedo?',
    'Quelle taille choisir ?',
  ],
  orders: [
    'Where is my order?',
    'Has my order shipped?',
    'I want to track my package',
    'I have a question about an order',
    'Onde está a minha encomenda?',
    'Quero ver os meus pedidos',
    'Où est ma commande ?',
  ],
  handoff: [
    'I want to talk to a person',
    'Can I speak to someone about my order?',
    'customer service',
    'Quero falar com uma pessoa',
    'Je veux parler à un conseiller',
  ],
  'product-search': [
    'Do you have a gold bracelet?',
    'Is the Aura bracelet gold?',
    'Is the Aura ring available in size 7?',
    'A gift for a special person',
    'Têm pulseiras de ouro?',
    'Avez-vous un bracelet en or ?',
    'what is this?',
    '',
  ],
};

describe('detectChatIntent', () => {
  it.each(
    Object.entries(QUESTIONS).flatMap(([intent, questions]) =>
      questions.map((question) => [intent, question]),
    ),
  )('%s: "%s"', (intent, question) => {
    expect(detectChatIntent(question)).toBe(intent);
  });
});

describe('isStoreTopic', () => {
  it('is true only for topics with a policy or guide', () => {
    expect((Object.keys(QUESTIONS) as ChatIntent[]).filter(isStoreTopic)).toEqual(
      ['shipping', 'returns', 'sizing'],
    );
  });
});
