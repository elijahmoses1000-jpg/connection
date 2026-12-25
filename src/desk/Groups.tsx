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
  leader: string | null;
  description: string;
  members: number;
  capacity: number | null;
  spaces: number | null;
  open: boolean;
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

export const KIND_LABEL = KIND;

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
                <h2>
                  <a href={`#/group?id=${encodeURIComponent(g.id)}`}>{g.name}</a>
                </h2>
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
                  <strong>{g.members}</strong> {g.members === 1 ? 'member' : 'members'}
                </span>
                <span>
                  <strong>{g.joining}</strong> {g.joining === 1 ? 'newcomer' : 'newcomers'} pointed here
                </span>
                {g.quiet > 0 && (
                  <span>
                    <strong>{g.quiet}</strong> gone quiet
                  </span>
                )}
                {g.capacity !== null && (
                  <span>
                    <strong>{g.spaces}</strong> of {g.capacity} places free
                  </span>
                )}
                {!g.open && <span className="pill warn">Not taking members</span>}
              </p>
              <a className="btn small" href={`#/group?id=${encodeURIComponent(g.id)}`}>
                Roster and attendance
              </a>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
