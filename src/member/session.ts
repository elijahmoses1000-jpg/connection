import { api } from '../api';
import { words } from '../../shared/member';

const KEY = 'connection.member';
const PREFS = 'connection.memberPrefs';

export interface MemberLink {
  memberId: string;
  token: string;
}

/** The member's own link, kept on their phone so the app opens straight away next time. */
export const memberLink = {
  get(): MemberLink | null {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      return v && typeof v.memberId === 'string' && typeof v.token === 'string' ? v : null;
    } catch {
      return null;
    }
  },
  set: (link: MemberLink) => localStorage.setItem(KEY, JSON.stringify(link)),
  clear: () => localStorage.removeItem(KEY),
};

/** Comfort settings stay on the device: they are about the reader, not the church's records. */
export interface Prefs {
  text: 'md' | 'lg' | 'xl';
  contrast: boolean;
  calm: boolean;
  lang: string;
}

export const prefs = {
  get(): Prefs {
    try {
      return { text: 'md', contrast: false, calm: false, lang: 'en', ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') };
    } catch {
      return { text: 'md', contrast: false, calm: false, lang: 'en' };
    }
  },
  set(p: Partial<Prefs>) {
    const next = { ...prefs.get(), ...p };
    localStorage.setItem(PREFS, JSON.stringify(next));
    applyPrefs(next);
    window.dispatchEvent(new Event('member-prefs'));
    return next;
  },
};

export function applyPrefs(p: Prefs = prefs.get()) {
  const root = document.documentElement;
  root.dataset.text = p.text;
  root.dataset.contrast = p.contrast ? 'more' : '';
  root.dataset.calm = p.calm ? 'on' : '';
  root.lang = p.lang === 'pcm' ? 'en-NG' : p.lang;
}

export const t = () => words(prefs.get().lang);

/** Member routes carry the link in the body, like the desk's access code. */
export function mapi<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  const link = memberLink.get();
  return api<T>(path, { method: 'POST', body: { ...body, memberId: link?.memberId, token: link?.token } });
}

/** Opens the member app with a link from the welcome card or a WhatsApp message (#/app?m=...&k=...). */
export function captureLinkFromHash(params: URLSearchParams): boolean {
  const m = params.get('m');
  const k = params.get('k');
  if (!m || !k) return false;
  memberLink.set({ memberId: m, token: k });
  history.replaceState(null, '', `${location.pathname}#/app`);
  return true;
}
