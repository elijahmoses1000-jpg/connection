import { useEffect, useState } from 'react';

// v1.8: one circle around every first-timer. The people in TWB's follow-up move in, and the
// connections between them draw one by one. Tap or focus a person to see their part.
// Reduced motion (or calm mode) shows the finished circle with no movement.

interface Person {
  role: string;
  part: string;
  colour: string;
}

const PEOPLE: Person[] = [
  { role: 'First-timer', part: 'Fills the card in a minute, and hears from a person within 36 hours.', colour: '#ffc914' },
  { role: 'Red Carpet', part: 'Welcomes them in the lounge and approves the first message.', colour: '#3fe0c5' },
  { role: 'Pastor', part: 'Prays with them in the lounge, and sees care needs early.', colour: '#a99bff' },
  { role: 'Mon–Tue caller', part: 'Calls before the midweek service and leaves a note.', colour: '#f2ebdd' },
  { role: 'Sat–Sun caller', part: 'Picks up that note and invites them back on Sunday.', colour: '#3fe0c5' },
  { role: 'Group leader', part: 'Takes attendance and spots who has gone quiet.', colour: '#ffc914' },
  { role: 'Neighbours', part: 'Members who live nearby, starting with the Ikeja circle.', colour: '#a99bff' },
  { role: 'A friend', part: 'A best friend at church keeps people coming back.', colour: '#f2ebdd' },
  { role: 'Ministry', part: 'A place to serve and belong.', colour: '#3fe0c5' },
  { role: 'Leaders', part: 'See counts, never notes, in the command centre.', colour: '#a99bff' },
];

// Who connects with whom, in the order the lines draw.
const LINKS: [number, number][] = [
  [0, 1], [1, 2], [1, 3], [3, 4], [4, 0], [4, 5], [5, 8], [0, 6], [6, 7], [7, 0], [8, 0], [9, 1], [9, 5],
];

const SIZE = 600;
const C = SIZE / 2;
const R = 214;

function point(i: number, r = R) {
  const a = (i / PEOPLE.length) * Math.PI * 2 - Math.PI / 2;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}

export function CircleOfPeople({ className = '' }: { className?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const read = () => setStill(q.matches || document.documentElement.dataset.calm === 'on');
    read();
    q.addEventListener('change', read);
    return () => q.removeEventListener('change', read);
  }, []);

  // When nobody is pointing at the circle, it walks through each person in turn.
  const [auto, setAuto] = useState(0);
  useEffect(() => {
    if (still || active !== null) return;
    const id = window.setInterval(() => setAuto(n => (n + 1) % PEOPLE.length), 2600);
    return () => window.clearInterval(id);
  }, [still, active]);

  const focus = active ?? (still ? null : auto);
  const lit = (a: number, b: number) => focus !== null && (a === focus || b === focus);
  const shown = focus ?? 0;

  return (
    <figure className={`circle-people${still ? ' still' : ''} ${className}`.trim()}>
      <svg viewBox={`-24 -16 ${SIZE + 48} ${SIZE + 40}`} role="group" aria-label="The people around every first-timer at TWB">
        <circle className="cp-ring" cx={C} cy={C} r={R} />
        <g className="cp-links">
          {LINKS.map(([a, b], i) => {
            const p = point(a);
            const q = point(b);
            const mid = { x: (p.x + q.x) / 2 + (C - (p.x + q.x) / 2) * 0.35, y: (p.y + q.y) / 2 + (C - (p.y + q.y) / 2) * 0.35 };
            return (
              <path
                key={`${a}-${b}`}
                className={`cp-link${lit(a, b) ? ' on' : ''}${active !== null && !lit(a, b) ? ' dim' : ''}`}
                d={`M${p.x} ${p.y} Q${mid.x} ${mid.y} ${q.x} ${q.y}`}
                pathLength={1}
                style={{ animationDelay: `${0.6 + i * 0.32}s` }}
              />
            );
          })}
          {PEOPLE.map((_, i) => {
            const p = point(i, R - 36);
            return <line key={`s${i}`} className="cp-spoke" x1={C} y1={C} x2={p.x} y2={p.y} style={{ animationDelay: `${i * 0.08}s` }} />;
          })}
        </g>
        <g className="cp-centre">
          <circle cx={C} cy={C} r={58} />
          <text x={C} y={C + 2} textAnchor="middle" dominantBaseline="middle">
            TWB
          </text>
        </g>
        {PEOPLE.map((p, i) => {
          const at = point(i);
          const from = point(i, R + 70);
          return (
            <g
              key={p.role}
              className={`cp-person${focus === i ? ' on' : ''}`}
              style={{ ['--dx' as string]: `${from.x - at.x}px`, ['--dy' as string]: `${from.y - at.y}px`, animationDelay: `${i * 0.06}s` }}
              transform={`translate(${at.x} ${at.y})`}
              tabIndex={0}
              role="button"
              aria-label={`${p.role}: ${p.part}`}
              aria-pressed={active === i}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(active === i ? null : i)}
            >
              <g className="cp-body">
                <circle r={34} fill={p.colour} />
                <circle cy={-9} r={9.5} className="cp-glyph" />
                <path d="M-17 17 a17 15 0 0 1 34 0 z" className="cp-glyph" />
                <text className="cp-name" y={54} textAnchor="middle">
                  {p.role}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
      <figcaption aria-live="polite">
        <b>{PEOPLE[shown].role}</b>
        <span>{PEOPLE[shown].part}</span>
      </figcaption>
    </figure>
  );
}
