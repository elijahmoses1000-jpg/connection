import { useEffect, useState } from 'react';
import { api } from '../api';
import { Skeleton } from '../ui';
import { deskError } from './Shell';

interface GroupRow {
  id: string;
  name: string;
  kind: 'newcomers' | 'fellowship' | 'ministry' | 'prayer' | 'neighbourhood';
  official: boolean;
  area: string | null;
  meets: string;
  leader: string;
  description: string;
  members: number;
  quiet: number;
  joining: number;
}

const KIND = {
  newcomers: 'First step',
  fellowship: 'Fellowship',
  ministry: 'Ministry',
  prayer: 'Prayer',
  neighbourhood: 'Neighbourhood circle',
};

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
          <h1>Ministries and communities</h1>
          <p>
            TWB's ministries, the prayer community and proposed neighbourhood circles. Suggestions are matched against this list,
            and only this list. Descriptions are drafts to confirm with TWB.
          </p>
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
                <span className={g.official ? 'pill accent' : 'pill warn'}>
                  {KIND[g.kind]}
                  {g.official ? '' : ', proposed'}
                </span>
              </div>
              <p className="muted">
                {g.meets}. {g.leader ? `Led by ${g.leader}.` : 'Leader to confirm with TWB.'}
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
