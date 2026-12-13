import { TeamPage } from './desk/Team';
import { GroupPage } from './desk/Group';
import { lazy, Suspense, useEffect, useState, type ReactElement } from 'react';
import { currentRoute } from './api';
import { DemoPage } from './desk/Demo';
import { EventsPage } from './desk/Events';
import { GroupsPage } from './desk/Groups';
import { LoungePage } from './desk/Lounge';
import { RotationPage } from './desk/Rotation';
import { PeoplePage } from './desk/People';
import { PersonPage } from './desk/Person';
import { DeskShell } from './desk/Shell';
import { WeekPage } from './desk/Week';
import { LeadersPage } from './desk/Leaders';
import { BroadcastsPage } from './desk/Broadcasts';
import { RecordsPage, RetentionPage } from './desk/Records';
import { DataPage } from './desk/Data';
import { CrmPage } from './desk/Crm';
import { AuditPage } from './desk/Audit';
import { MemberHome } from './member/Home';
import { MemberHub } from './member/Hub';
import { MemberHubs } from './member/Hubs';
import { MemberMe } from './member/Me';
import { MemberPlay } from './member/Play';
import { MemberShell } from './member/Shell';
import { captureLinkFromHash } from './member/session';
import { Skeleton } from './ui';
import { CommunitiesPage } from './pages/Communities';
import { JoinPage } from './pages/Join';

// The map loads Leaflet only when a member opens it.
const MemberNear = lazy(() => import('./member/Near'));

const MEMBER: Record<string, () => ReactElement> = {
  app: () => <MemberHome />,
  'app/hubs': () => <MemberHubs />,
  'app/hub': () => <MemberHub />,
  'app/near': () => (
    <Suspense fallback={<Skeleton lines={8} />}>
      <MemberNear />
    </Suspense>
  ),
  'app/me': () => <MemberMe />,
  'app/play': () => <MemberPlay />,
};
import { ConnectPage } from './pages/Connect';
import { HomePage } from './pages/Home';
import { PrivacyPage } from './pages/Privacy';
import { ScanPage } from './pages/Scan';

const DESK: Record<string, () => ReactElement> = {
  desk: () => <WeekPage />,
  rotation: () => <RotationPage />,
  lounge: () => <LoungePage />,
  people: () => <PeoplePage />,
  person: () => <PersonPage />,
  groups: () => <GroupsPage />,
  events: () => <EventsPage />,
  scan: () => <ScanPage />,
  demo: () => <DemoPage />,
  leaders: () => <LeadersPage />,
  broadcasts: () => <BroadcastsPage />,
  records: () => <RecordsPage />,
  data: () => <DataPage />,
  retention: () => <RetentionPage />,
  crm: () => <CrmPage />,
  audit: () => <AuditPage />,
  team: () => <TeamPage />,
  group: () => <GroupPage />,
};

function route(path: string) {
  if (path === 'connect') return <ConnectPage />;
  if (path === 'privacy') return <PrivacyPage />;
  if (path === 'communities') return <CommunitiesPage />;
  if (path === 'join') return <JoinPage />;
  if (MEMBER[path]) return <MemberShell current={path}>{MEMBER[path]()}</MemberShell>;
  const key = path === 'admin' ? 'desk' : path;
  const page = DESK[key];
  if (page) return <DeskShell current={key === 'person' ? 'people' : key === 'group' ? 'groups' : key}>{page()}</DeskShell>;
  return <HomePage />;
}

export function App() {
  const [current, setCurrent] = useState(() => {
    const first = currentRoute();
    return first.path === 'app' && captureLinkFromHash(first.params) ? currentRoute() : first;
  });

  useEffect(() => {
    const onChange = () => {
      const next = currentRoute();
      if (next.path === 'app') captureLinkFromHash(next.params);
      setCurrent(currentRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={e => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Skip to main content
      </a>
      <div key={`${current.path}?${current.params.toString()}`}>{route(current.path)}</div>
    </>
  );
}
