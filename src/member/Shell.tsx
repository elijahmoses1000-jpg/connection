import { HandHeart, House, MapPin, UserCircle, UsersThree } from '@phosphor-icons/react';
import { useEffect, useState, type ReactNode } from 'react';
import { Tour, MEMBER_TOUR } from '../Tour';
import { MemberGate } from './Gate';
import { applyPrefs, memberLink, t } from './session';

const TABS = [
  { key: 'app', icon: House, label: () => t().home },
  { key: 'app/hubs', icon: UsersThree, label: () => t().hubs },
  { key: 'app/near', icon: MapPin, label: () => t().map },
  { key: 'app/me', icon: UserCircle, label: () => t().me },
];

export function MemberShell({ current, children }: { current: string; children: ReactNode }) {
  const [linked, setLinked] = useState(Boolean(memberLink.get()));
  const [, rerender] = useState(0);

  useEffect(() => {
    applyPrefs();
    document.body.classList.add('member');
    const again = () => rerender(n => n + 1);
    const lost = () => setLinked(false);
    window.addEventListener('member-prefs', again);
    window.addEventListener('member-lost', lost);
    return () => {
      document.body.classList.remove('member');
      window.removeEventListener('member-prefs', again);
      window.removeEventListener('member-lost', lost);
    };
  }, []);

  if (!linked) return <MemberGate onReady={() => setLinked(true)} invitedBy={sessionStorage.getItem('connection.inviter')} />;

  return (
    <div className="member-app">
      <header className="member-top">
        <a className="wordmark" href="#/app">
          <HandHeart size={24} weight="duotone" />
          TWB
        </a>
      </header>
      <main id="main-content" tabIndex={-1} className="member-main" key={current}>
        {children}
      </main>
      <Tour id="member" steps={MEMBER_TOUR} />
      <nav className="tabbar" aria-label="Member app">
        {TABS.map(tab => (
          <a key={tab.key} href={`#/${tab.key}`} data-tour={`tab-${tab.key}`} aria-current={current === tab.key || (tab.key === 'app/hubs' && current === 'app/hub') ? 'page' : undefined}>
            <tab.icon size={24} weight={current === tab.key ? 'fill' : 'regular'} aria-hidden="true" />
            <span>{tab.label()}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}

/** Member pages call this when the server says the link is no longer valid. */
export function memberError(e: unknown): string {
  const status = (e as { status?: number }).status;
  if (status === 401) {
    memberLink.clear();
    window.dispatchEvent(new Event('member-lost'));
  }
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}
