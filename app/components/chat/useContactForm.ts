import {useState} from 'react';
import {
  parseSupportMessage,
  type SupportMessage,
  type SupportMessageError,
} from '~/lib/support/message';

/** Why a message was not sent; `failed` covers the network and the server. */
export type ContactError = SupportMessageError | 'failed';

const EMPTY_DRAFT: SupportMessage = {email: '', message: ''};

/**
 * State of the contact form (US-074). It lives outside the dialog content so
 * that closing the chat never loses a draft or the result of a sent message.
 */
export function useContactForm({onSent}: {onSent: () => void}) {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ContactError | null>(null);

  /** Opens the form; a message already being written is kept. */
  function open(suggestedMessage: string) {
    setDraft((current) => ({
      ...current,
      message: current.message || suggestedMessage,
    }));
    setIsOpen(true);
  }

  function cancel() {
    setIsOpen(false);
    setError(null);
  }

  function change(changes: Partial<SupportMessage>) {
    setDraft((current) => ({...current, ...changes}));
    setError(null);
  }

  async function send() {
    if (pending) return;
    // Same rules as the server, so mistakes show without a round trip.
    const parsed = parseSupportMessage(draft);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }

    setError(null);
    setPending(true);
    try {
      const response = await fetch('/api/support-messages', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(parsed.submission),
      });
      if (!response.ok) throw new Error('support-unavailable');
      setDraft((current) => ({...current, message: ''}));
      setIsOpen(false);
      onSent();
    } catch (cause) {
      console.error(
        '[support] Message request failed:',
        cause instanceof Error ? cause.name : 'unknown',
      );
      setError('failed');
    } finally {
      setPending(false);
    }
  }

  return {isOpen, draft, pending, error, open, cancel, change, send};
}
