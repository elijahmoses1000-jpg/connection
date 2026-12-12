import { X } from '@phosphor-icons/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface TourStep {
  /** A [data-tour] name to point at, or null for a centred card. */
  target: string | null;
  title: string;
  text: string;
}

export const MEMBER_TOUR: TourStep[] = [
  { target: null, title: 'Welcome to your TWB app', text: 'A quick look around. It takes 30 seconds, and you can skip it any time.' },
  { target: 'dose', title: 'Your Daily Dose', text: 'Each morning, a short word written for you. Tell it how you feel today and it meets you there.' },
  { target: 'share', title: 'Pass it on', text: 'Share your Daily Dose as a picture, or invite a friend to TWB, on WhatsApp, Instagram or anywhere.' },
  { target: 'tab-app/hubs', title: 'Hubs', text: 'Find your people: fellowships, ways to serve, prayer and neighbours. CareX answers questions in every hub.' },
  { target: 'tab-app/near', title: 'Near me', text: 'See how many people from TWB live around you. Only neighbourhoods show, never homes.' },
  { target: 'tab-app/me', title: 'Me', text: 'Your language, text size, notifications and PIN. You can replay this tour from here.' },
];

export const DESK_TOUR: TourStep[] = [
  { target: null, title: 'The Red Carpet desk', text: 'Everything the welcome team needs, in the order you use it on a Sunday and through the week.' },
  { target: 'nav-desk', title: 'This week', text: 'Start here: who to welcome, who is due a call, who has gone quiet, and who asked for prayer.' },
  { target: 'nav-rotation', title: 'Rotation', text: 'Mon-Tue and Sat-Sun waves. Claim a person for 15 minutes, call, and leave a handoff note.' },
  { target: 'nav-lounge', title: 'Lounge assist', text: 'Register a first-timer in the lounge in 30 seconds and send their WhatsApp welcome.' },
  { target: 'nav-people', title: 'People', text: 'Everyone from first visit to integrated. Pin people you are walking with, or export the list.' },
  { target: 'nav-leaders', title: 'Insights', text: "For leaders: the numbers that matter, and a growth report you can share as PowerPoint, Word or PDF." },
  { target: 'nav-demo', title: 'Sunday demo', text: 'Load sample visitors and members to show the whole journey. Replay this tour from here.' },
];

const seenKey = (id: string) => `connection.tour.${id}`;

export function startTour(id: string) {
  window.dispatchEvent(new CustomEvent('tour-start', { detail: id }));
}

/** A light coach-mark tour: one highlighted spot and one card at a time. Shown once, replayable. */
export function Tour({ id, steps }: { id: string; steps: TourStep[] }) {
  const [i, setI] = useState<number | null>(() => (localStorage.getItem(seenKey(id)) ? null : 0));
  const [box, setBox] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    localStorage.setItem(seenKey(id), '1');
    setI(null);
  }, [id]);

  useEffect(() => {
    const start = (e: Event) => (e as CustomEvent).detail === id && setI(0);
    window.addEventListener('tour-start', start);
    return () => window.removeEventListener('tour-start', start);
  }, [id]);

  useLayoutEffect(() => {
    if (i === null) return;
    const step = steps[i];
    // Member tab steps point at the bottom tabs on phones and at the sidebar on laptops, whichever is showing.
    const find = (name: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].find(e => e.offsetParent !== null);
    const el = step.target ? (find(step.target) ?? (step.target.startsWith('tab-') ? find(step.target.replace('tab-', 'side-')) : undefined) ?? null) : null;
    const visible = el && el.offsetParent !== null;
    if (visible) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const measure = () => setBox(visible ? el.getBoundingClientRect() : null);
    const t = setTimeout(measure, visible ? 280 : 0);
    window.addEventListener('resize', measure);
    card.current?.focus();
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', measure);
    };
  }, [i, steps]);

  useEffect(() => {
    if (i === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') setI(n => (n !== null && n < steps.length - 1 ? n + 1 : n));
      if (e.key === 'ArrowLeft') setI(n => (n ? n - 1 : n));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [i, close, steps.length]);

  if (i === null) return null;
  const step = steps[i];
  const last = i === steps.length - 1;
  const below = box ? box.top < window.innerHeight / 2 : false;
  const style = box
    ? below
      ? { top: Math.min(box.bottom + 14, window.innerHeight - 220) }
      : { bottom: Math.min(window.innerHeight - box.top + 14, window.innerHeight - 220) }
    : { top: '50%', transform: 'translateY(-50%)' };

  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="tour-shade" onClick={close} />
      {box && <div className="tour-ring" style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12 }} />}
      <div className="tour-card" ref={card} tabIndex={-1} style={style}>
        <button type="button" className="tour-x" onClick={close} aria-label="Close the tour">
          <X size={18} />
        </button>
        <p className="eyebrow">
          {i + 1} of {steps.length}
        </p>
        <h2 id="tour-title">{step.title}</h2>
        <p>{step.text}</p>
        <div className="row" style={{ marginTop: '0.9rem' }}>
          {i > 0 && (
            <button type="button" className="btn quiet" onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          <button type="button" className="btn primary" onClick={() => (last ? close() : setI(i + 1))}>
            {last ? "Let's go" : 'Next'}
          </button>
          {!last && (
            <button type="button" className="btn quiet" onClick={close}>
              Skip
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
