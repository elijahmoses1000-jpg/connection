// Broadcast rules (v1.2), kept free of the SDK so they can be tested directly.

/** Reads the labelled-line draft. A cut-off answer (no END) or a missing field is refused, never half-used. */
export function parseBroadcastDraft(text: string): { title: string; body: string; alt: string } | null {
  if (!/\bEND\s*$/.test(text.trim())) return null;
  const line = (k: string) => text.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1]?.trim() ?? '';
  const title = line('TITLE').slice(0, 80);
  const body = line('BODY').slice(0, 500);
  const alt = line('ALT').slice(0, 200);
  return title.length >= 3 && body.length >= 10 ? { title, body, alt } : null;
}

/** Who a notice reaches: everyone, or the members of one hub. */
export function audienceOf<M extends { id: string; hubs: string[] }>(members: M[], audience: 'all' | 'hub', hubId: string | null): M[] {
  return audience === 'all' ? members : members.filter(m => hubId !== null && m.hubs.includes(hubId));
}
