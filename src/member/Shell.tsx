import { GameController, House, MapPin, UserCircle, UsersThree } from '@phosphor-icons/react';
import { useEffect, useState, type ReactNode } from 'react';
import { Tour, MEMBER_TOUR } from '../Tour';
import { Logo } from '../ui';
import { InstallApp } from '../InstallApp';
import { MemberGate } from './Gate';
import { applyPrefs, memberLink, t } from './session';

const TABS = [
  { key: 'app', icon: House, label: () => t().home },
  { key: 'app/hubs', icon: UsersThree, label: () => t().hubs },
  { key: 'app/play', icon: GameController, label: () => t().play },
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

  const isCurrent = (key: string) => current === key || (key === 'app/hubs' && current === 'app/hub');

  return (
    <div className="member-app">
      <aside className="member-side" aria-label="Member app">
        <a className="wordmark" href="#/app">
          <Logo label="TWB" sub="Connection" />
        </a>
        <nav>
          {TABS.map(tab => (
            <a key={tab.key} href={`#/${tab.key}`} data-tour={`side-${tab.key}`} aria-current={isCurrent(tab.key) ? 'page' : undefined}>
              <tab.icon size={20} weight={isCurrent(tab.key) ? 'fill' : 'regular'} aria-hidden="true" />
              {tab.label()}
            </a>
          ))}
        </nav>
        <InstallApp className="btn quiet small side-install" label="Install the app" />
        <p className="side-foot">
          The WaterBrook Church, Ikoyi
          <br />
          Sundays 10:00am, Wednesdays 6:30pm
        </p>
      </aside>
      <div className="member-body">
        <header className="member-top">
          <a className="wordmark" href="#/app">
            <Logo label="TWB" />
          </a>
          <InstallApp className="btn quiet small" label="Install" />
        </header>
        <main id="main-content" tabIndex={-1} className="member-main" key={current}>
          {children}
        </main>
      </div>
      <Tour id="member" steps={MEMBER_TOUR} />
      <nav className="tabbar" aria-label="Member app">
        {TABS.map(tab => (
          <a key={tab.key} href={`#/${tab.key}`} data-tour={`tab-${tab.key}`} aria-current={isCurrent(tab.key) ? 'page' : undefined}>
            <tab.icon size={22} weight={isCurrent(tab.key) ? 'fill' : 'regular'} aria-hidden="true" />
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
