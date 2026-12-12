import { useEffect, useState, type ReactElement } from 'react';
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
import { CommunitiesPage } from './pages/Communities';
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
};

function route(path: string) {
  if (path === 'connect') return <ConnectPage />;
  if (path === 'privacy') return <PrivacyPage />;
  if (path === 'communities') return <CommunitiesPage />;
  const key = path === 'admin' ? 'desk' : path;
  const page = DESK[key];
  if (page) return <DeskShell current={key === 'person' ? 'people' : key}>{page()}</DeskShell>;
  return <HomePage />;
}

export function App() {
  const [current, setCurrent] = useState(() => currentRoute());

  useEffect(() => {
    const onChange = () => {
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
