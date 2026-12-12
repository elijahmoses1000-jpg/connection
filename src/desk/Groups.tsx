import { useEffect, useState } from 'react';
import { api } from '../api';
import { Skeleton } from '../ui';
import { deskError } from './Shell';

interface GroupRow {
  id: string;
  name: string;
  kind: 'small_group' | 'serving_team' | 'newcomers';
  area: string | null;
  meets: string;
  leader: string;
  description: string;
  members: number;
  quiet: number;
  joining: number;
}

const KIND = { small_group: 'Small group', serving_team: 'Serving team', newcomers: 'First step' };

export function GroupsPage() {
  const [groups, setGroups] = useState<GroupRow[] | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    api<{ groups: GroupRow[] }>('/api/admin/groups', { admin: true })
      .then(r => setGroups(r.groups))
      .catch(e => setError(deskError(e)));
  }, []);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Groups and serving teams</h1>
          <p>Where people find belonging. Suggestions are matched against this list, and only this list.</p>
        </div>
      </header>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {!groups ? (
        <Skeleton lines={6} />
      ) : (
        <div className="groups">
          {groups.map(g => (
            <article className="group" key={g.id}>
              <div className="spread">
                <h2>{g.name}</h2>
                <span className={g.kind === 'newcomers' ? 'pill warn' : 'pill accent'}>{KIND[g.kind]}</span>
              </div>
              <p className="muted">
                {g.meets}. Led by {g.leader}.
              </p>
              <p>{g.description}</p>
              <p className="numbers">
                <span>
                  <strong>{g.members}</strong> members
                </span>
                <span>
                  <strong>{g.joining}</strong> newcomers pointed here
                </span>
                {g.quiet > 0 && (
                  <span>
                    <strong>{g.quiet}</strong> gone quiet
                  </span>
                )}
              </p>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
