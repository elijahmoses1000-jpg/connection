// Welcome cards that could not be sent (no signal in the hall) wait on the phone and go when it is back online.
// Only the card the visitor just filled in is kept, and it is removed as soon as it is sent or refused.
import { ApiError, api } from './api';

const KEY = 'connection.outbox';

type Card = Record<string, unknown>;

function read(): Card[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function queueCard(card: Card) {
  localStorage.setItem(KEY, JSON.stringify([...read(), card].slice(-5)));
}

export function waitingCards(): number {
  return read().length;
}

/** Sends waiting cards. Returns how many were sent. A refused card (4xx) is dropped, not retried forever. */
export async function flushOutbox(): Promise<number> {
  const cards = read();
  if (!cards.length) return 0;
  const left: Card[] = [];
  let sent = 0;
  for (const card of cards) {
    try {
      await api('/api/connect', { method: 'POST', body: card });
      sent++;
    } catch (e) {
      if ((e as ApiError).status === 0) left.push(card);
    }
  }
  if (left.length) localStorage.setItem(KEY, JSON.stringify(left));
  else localStorage.removeItem(KEY);
  return sent;
}
