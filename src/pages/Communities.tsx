import { ArrowLeft, CalendarCheck, HandHeart, HandsPraying } from '@phosphor-icons/react';
import { GROUPS, SERVICES } from '../../shared/people';

const KIND = {
  newcomers: 'First step',
  fellowship: 'Fellowship',
  ministry: 'Ministry',
  prayer: 'Prayer',
  neighbourhood: 'Neighbourhood circle (proposed)',
};

/** Public: what TWB is, when it meets, and the ministries a first-timer can explore (PRD module 3). */
export function CommunitiesPage() {
  const official = GROUPS.filter(g => g.official);
  const circles = GROUPS.filter(g => !g.official);
  return (
    <div className="public">
      <header className="topbar">
        <a className="wordmark" href="#/">
          <HandHeart size={26} weight="duotone" />
          Connection
        </a>
        <a className="btn quiet" href="#/">
          <ArrowLeft size={18} />
          Home
        </a>
      </header>
      <main id="main-content" tabIndex={-1} className="enter" style={{ paddingBottom: '4rem' }}>
        <h1 style={{ marginTop: '1.5rem' }}>Find your place at The WaterBrook Church</h1>
        <p className="muted" style={{ marginTop: '0.75rem', maxWidth: '44rem' }}>
          An expression of the House of Freedom, with a vision of building a generation of kingdom-minded influencers across
          every area of our community, and bringing the love of Christ through personal transformation in Lagos and beyond.
        </p>

        <div className="services">
          <div className="panel">
            <CalendarCheck size={24} weight="duotone" color="var(--accent)" />
            <h2 style={{ marginTop: '0.5rem' }}>{SERVICES.sunday}</h2>
          </div>
          <div className="panel">
            <HandsPraying size={24} weight="duotone" color="var(--accent)" />
            <h2 style={{ marginTop: '0.5rem' }}>{SERVICES.midweek}</h2>
          </div>
        </div>

        <h2>Ministries and communities</h2>
        <p className="muted small" style={{ marginTop: '0.4rem' }}>
          Join as many as you like. The Red Carpet team can introduce you to the people who lead them.
        </p>
        <div className="communities" style={{ marginTop: '1rem' }}>
          {official.map(g => (
            <article className="group" key={g.id}>
              <div className="spread">
                <h3>{g.name}</h3>
                <span className="pill accent">{KIND[g.kind]}</span>
              </div>
              <p className="muted">{g.description}</p>
              <p className="small">{g.meets}</p>
            </article>
          ))}
        </div>

        <h2 style={{ marginTop: '2.5rem' }}>Neighbourhood circles</h2>
        <p className="muted small" style={{ marginTop: '0.4rem' }}>
          Proposed: members who live near each other, for rides, meals and support. Only the neighbourhood is ever shared, never
          a home address.
        </p>
        <div className="chips" style={{ marginTop: '1rem' }}>
          {circles.map(g => (
            <span key={g.id} className="pill">
              {g.area}
            </span>
          ))}
        </div>

        <h2 style={{ marginTop: '2.5rem' }}>Follow along</h2>
        <p className="muted" style={{ marginTop: '0.5rem' }}>
          Facebook @TheWaterbrook. Instagram and X @TWB_media. YouTube: The Waterbrook.
        </p>
      </main>
      <footer className="footer">
        <span>The WaterBrook Church, Ikoyi</span>
        <a href="#/privacy">How we use your details</a>
      </footer>
    </div>
  );
}
