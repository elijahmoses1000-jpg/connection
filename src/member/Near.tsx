import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Crosshair, ShieldCheck } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { CHURCH_PIN, nearestArea } from '../../shared/member';
import { Skeleton } from '../ui';
import { memberError } from './Shell';
import { mapi, t } from './session';

interface MapData {
  areas: { area: string; centre: [number, number]; people: number; shown: string[]; circleId: string | null }[];
  myArea: string | null;
  mapVisible: boolean;
  simulated: boolean;
}

/** Neighbourhood map: one dot per neighbourhood, sized by how many TWB people live there. No one's location. */
export default function MemberNear() {
  const [d, setD] = useState<MapData | null>(null);
  const [error, setError] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [found, setFound] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const w = t();

  const load = () => mapi<MapData>('/api/member/map').then(setD).catch(e => setError(memberError(e)));
  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!d || !box.current) return;
    if (!map.current) {
      map.current = L.map(box.current, { scrollWheelZoom: false, attributionControl: true }).setView([6.52, 3.4], 11);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 16,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map.current);
    }
    const m = map.current;
    const layer = L.layerGroup().addTo(m);
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue('--accent').trim() || '#1d5a46';
    const sun = css.getPropertyValue('--sun').trim() || '#a8540a';
    for (const a of d.areas) {
      if (!a.people && !a.shown.length) continue;
      const mine = a.area === d.myArea;
      const marker = L.circleMarker(a.centre, {
        radius: Math.min(34, 8 + Math.sqrt(a.people) * 3),
        color: mine ? sun : accent,
        weight: mine ? 3 : 1.5,
        fillColor: mine ? sun : accent,
        fillOpacity: 0.28,
      }).addTo(layer);
      const names = a.shown.length ? `<br>Saying hello: ${a.shown.map(n => n.replace(/[<>&"]/g, '')).join(', ')}` : '';
      const circle = a.circleId ? `<br><a href="#/app/hub?id=${a.circleId}">Open the ${a.area} circle</a>` : '';
      marker.bindPopup(`<strong>${a.area}</strong><br>${a.people} people from TWB live around here${names}${circle}`);
      marker.bindTooltip(`${a.area}: ${a.people}`, { direction: 'top' });
    }
    L.circleMarker(CHURCH_PIN, { radius: 7, color: sun, weight: 3, fillColor: '#fff', fillOpacity: 1 })
      .addTo(layer)
      .bindTooltip('The WaterBrook Church, Ikoyi', { permanent: false });
    setTimeout(() => m.invalidateSize(), 50);
    return () => {
      layer.remove();
    };
  }, [d]);

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
    },
    []
  );

  function locate() {
    if (!navigator.geolocation) {
      setError('This phone cannot share its location. Choose your neighbourhood in Me instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async pos => {
        // The coordinates stay on this phone. Only the neighbourhood name is saved.
        const near = nearestArea(pos.coords.latitude, pos.coords.longitude);
        setFound(near.km > 25 ? `You seem to be outside Lagos (${Math.round(near.km)} km from ${near.area}).` : `You are around ${near.area}.`);
        if (near.km <= 25) {
          await mapi('/api/member/prefs', { area: near.area }).catch(() => undefined);
          await load();
          map.current?.setView(d?.areas.find(a => a.area === near.area)?.centre ?? [6.52, 3.4], 12);
        }
        setLocating(false);
      },
      () => {
        setError('Location was not shared. That is fine: choose your neighbourhood in Me instead.');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  }

  async function toggleShow() {
    if (!d) return;
    await mapi('/api/member/prefs', { mapVisible: !d.mapVisible }).catch(e => setError(memberError(e)));
    await load();
  }

  return (
    <div className="stack" style={{ ['--gap' as string]: '1rem' }}>
      <header className="m-head">
        <h1>{w.mapTitle}</h1>
        <p>{w.mapIntro}</p>
      </header>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button type="button" className="btn primary" onClick={locate} disabled={locating}>
          <Crosshair size={18} aria-hidden="true" />
          {locating ? 'Finding' : w.useMyLocation}
        </button>
        {d && (
          <label className="check" style={{ margin: 0 }}>
            <input type="checkbox" checked={d.mapVisible} onChange={toggleShow} disabled={!d.myArea} />
            <span>
              {w.showMe}
              {!d.myArea && <span className="sub">Find or choose your neighbourhood first.</span>}
            </span>
          </label>
        )}
      </div>
      {found && (
        <p className="small" role="status">
          {found}
        </p>
      )}
      <div className="near-layout">
      <div className="stack" style={{ ['--gap' as string]: '0.75rem' }}>
      {!d ? <Skeleton lines={8} /> : <div ref={box} className="m-map" role="application" aria-label="Map of TWB neighbourhoods in Lagos" />}
      <p className="small muted">
        <ShieldCheck size={16} aria-hidden="true" /> Your exact location never leaves this phone. Dots sit at the centre of
        each neighbourhood. First names appear only for people who chose to show them.
        {d?.simulated ? ' Counts include the simulated demo members.' : ''}
      </p>
      </div>
      {d && (
        <ul className="m-list" style={{ marginTop: 0 }}>
          {d.areas
            .filter(a => a.people)
            .sort((a, b) => b.people - a.people)
            .slice(0, 8)
            .map(a => (
              <li key={a.area} className="m-hub-row">
                <span className="m-hub-link">
                  <strong>
                    {a.area}
                    {a.area === d.myArea ? ' (you)' : ''}
                  </strong>
                  <span className="small muted">
                    {a.people} people from TWB{a.shown.length ? `, saying hello: ${a.shown.join(', ')}` : ''}
                  </span>
                </span>
                {a.circleId && (
                  <a className="btn quiet" href={`#/app/hub?id=${a.circleId}`}>
                    Circle
                  </a>
                )}
              </li>
            ))}
        </ul>
      )}
      </div>
    </div>
  );
}
