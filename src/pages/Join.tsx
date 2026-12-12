import { ArrowRight, CalendarCheck, HandHeart, HandsPraying } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { SERVICES } from '../../shared/people';
import { api, currentRoute } from '../api';

/** Where a shared invite lands: who invited them (first name only), when TWB meets, and one clear next step. */
export function JoinPage() {
  const ref = currentRoute().params.get('ref') ?? '';
  const [inviter, setInviter] = useState<string | null>(null);

  useEffect(() => {
    if (!ref) return;
    sessionStorage.setItem('connection.ref', ref);
    api<{ firstName: string | null }>('/api/invite/open', { method: 'POST', body: { ref } })
      .then(r => {
        setInviter(r.firstName);
        if (r.firstName) sessionStorage.setItem('connection.inviter', r.firstName);
      })
      .catch(() => undefined);
  }, [ref]);

  return (
    <div className="public member-landing">
      <header className="topbar">
        <a className="wordmark" href="#/">
          <HandHeart size={26} weight="duotone" />
          TWB
        </a>
      </header>
      <main id="main-content" tabIndex={-1} className="enter join">
        <p className="eyebrow">{inviter ? `${inviter} invited you` : "You're invited"}</p>
        <h1>There is a place for you at The WaterBrook Church.</h1>
        <p className="lede">
          A church family in Ikoyi, Lagos, building people who carry the love of Christ into every part of life. Come as you
          are.
        </p>
        <div className="services">
          <div className="m-card">
            <CalendarCheck size={24} weight="duotone" color="var(--accent)" />
            <h2 style={{ marginTop: '0.5rem' }}>{SERVICES.sunday}</h2>
          </div>
          <div className="m-card">
            <HandsPraying size={24} weight="duotone" color="var(--accent)" />
            <h2 style={{ marginTop: '0.5rem' }}>{SERVICES.midweek}</h2>
          </div>
        </div>
        <a className="btn primary big block" href="#/app">
          Join the TWB app <ArrowRight size={18} weight="bold" aria-hidden="true" />
        </a>
        <a className="btn quiet block" href="#/communities">
          See the ministries first
        </a>
      </main>
    </div>
  );
}
