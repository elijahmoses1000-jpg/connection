import { Microphone, MicrophoneSlash } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type TextareaHTMLAttributes } from 'react';
import { CHURCH_WORDS, cleanSpoken } from '../../shared/dictation';
import { SPEECH_LANGS, noModelNote, speechLang } from '../../shared/speech-data';

// Speak a note instead of typing it, in the style of Handy (github.com/cjpais/handy):
// hold the button (or Ctrl+Space in the box) to talk and let go to stop, or tap once to
// start and again to stop. The browser turns speech into text ON THE DEVICE
// (processLocally), so care and prayer notes never go to a speech server. Where the
// browser cannot do that, the button does not appear and typing works as before.

type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable';
interface Rec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally: boolean;
  phrases?: unknown[];
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
interface RecClass {
  new (): Rec;
  prototype: object;
  available(o: { langs: string[]; processLocally: boolean }): Promise<Availability>;
  install(o: { langs: string[]; processLocally: boolean }): Promise<boolean>;
}

function onDeviceSpeech(): RecClass | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const SR = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as RecClass | undefined;
  if (!SR || typeof SR.available !== 'function' || typeof SR.install !== 'function') return null;
  return 'processLocally' in SR.prototype ? SR : null;
}

const HOLD_MS = 450;
const LANG_KEY = 'connection.voiceLang';
const savedLang = () => {
  try { return localStorage.getItem(LANG_KEY) ?? 'en'; } catch { return 'en'; }
};
type State = 'idle' | 'checking' | 'installing' | 'listening';

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string;
  onChange: (value: string) => void;
};

/** A note box with an on-device voice button. Drop-in for a controlled <textarea>. */
export function DictateArea({ value, onChange, maxLength, onKeyDown, onKeyUp, ...rest }: AreaProps) {
  const SR = useRef(onDeviceSpeech()).current;
  const box = useRef<HTMLTextAreaElement>(null);
  const rec = useRef<Rec | null>(null);
  const pressedAt = useRef(0);
  const stopWhenReady = useRef(false);
  const latest = useRef(value);
  latest.current = value;
  const [state, setState] = useState<State>('idle');
  const [heard, setHeard] = useState('');
  const [note, setNote] = useState('');
  const [voiceLang, setVoiceLang] = useState(savedLang);

  useEffect(() => () => rec.current?.stop(), []);

  if (!SR) return <textarea ref={box} value={value} onChange={e => onChange(e.target.value)} maxLength={maxLength} onKeyDown={onKeyDown} onKeyUp={onKeyUp} {...rest} />;

  const insert = (spoken: string) => {
    const text = cleanSpoken(spoken, CHURCH_WORDS);
    if (!text) return;
    const current = latest.current;
    const el = box.current;
    const at = el && document.activeElement === el ? el.selectionStart : current.length;
    const before = current.slice(0, at);
    const after = current.slice(at);
    const piece = (before && !/\s$/.test(before) ? ' ' : '') + text + (after && !/^\s/.test(after) ? ' ' : '');
    let next = before + piece + after;
    if (maxLength && next.length > maxLength) {
      next = next.slice(0, maxLength);
      setNote('The note is full, so the end of what you said was left out.');
    }
    latest.current = next;
    onChange(next);
    if (el && document.activeElement === el) {
      const caret = Math.min(before.length + piece.length, next.length);
      requestAnimationFrame(() => el.setSelectionRange(caret, caret));
    }
  };

  const stop = () => {
    stopWhenReady.current = true;
    rec.current?.stop();
  };

  const start = async () => {
    stopWhenReady.current = false;
    setNote('');
    setState('checking');
    try {
      const pick = speechLang(voiceLang);
      const langs = [...new Set(pick.id === 'en' ? [...pick.tags, navigator.language] : pick.tags)].filter(Boolean);
      let lang = '';
      let status: Availability = 'unavailable';
      for (const l of langs) {
        status = await SR.available({ langs: [l], processLocally: true });
        if (status !== 'unavailable') { lang = l; break; }
      }
      if (!lang) {
        setState('idle');
        setNote(noModelNote(pick));
        return;
      }
      if (status !== 'available') {
        setState('installing');
        const ok = await SR.install({ langs: [lang], processLocally: true });
        if (!ok) {
          setState('idle');
          setNote('The voice pack could not be downloaded. Typing works as usual.');
          return;
        }
      }
      if (stopWhenReady.current) { setState('idle'); return; }
      const r = new SR();
      r.lang = lang;
      r.continuous = true;
      r.interimResults = true;
      r.processLocally = true;
      const Phrase = (window as unknown as { SpeechRecognitionPhrase?: new (p: string, boost: number) => unknown }).SpeechRecognitionPhrase;
      if (Phrase) {
        try { r.phrases = CHURCH_WORDS.map(w => new Phrase(w, 5)); } catch { /* biasing is optional */ }
      }
      r.onresult = e => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) insert(res[0].transcript);
          else interim += res[0].transcript;
        }
        setHeard(interim);
      };
      r.onerror = e => {
        if (e.error === 'not-allowed') setNote('The microphone is blocked. Allow it in the browser to speak notes.');
        else if (e.error === 'no-speech' || e.error === 'aborted') setNote('');
        else setNote('Voice notes stopped. Typing works as usual.');
      };
      r.onend = () => {
        rec.current = null;
        setHeard('');
        setState('idle');
      };
      rec.current = r;
      r.start();
      setState('listening');
    } catch {
      rec.current = null;
      setState('idle');
      setNote('Voice notes are not available here. Typing works as usual.');
    }
  };

  const busy = state !== 'idle';
  const toggle = () => (busy ? stop() : void start());

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    pressedAt.current = Date.now();
    toggle();
  };
  const up = () => {
    // Held down: let go to stop. A quick tap leaves it listening until the next tap.
    if (pressedAt.current && Date.now() - pressedAt.current > HOLD_MS) stop();
    pressedAt.current = 0;
  };

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) { pressedAt.current = Date.now(); toggle(); }
      return;
    }
    onKeyDown?.(e);
  };
  const keyUp = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.code === 'Space' && pressedAt.current) up();
    onKeyUp?.(e);
  };

  const label = state === 'listening' ? 'Listening… tap to stop' : state === 'installing' ? 'Getting the voice pack (one time)…' : state === 'checking' ? 'Starting…' : 'Speak';

  return (
    <span className="dictate">
      <textarea ref={box} value={value} onChange={e => onChange(e.target.value)} maxLength={maxLength} onKeyDown={keyDown} onKeyUp={keyUp} {...rest} />
      <span className="dictate-bar">
        <button
          type="button"
          className={state === 'listening' ? 'btn small dictate-btn on' : 'btn small quiet dictate-btn'}
          aria-pressed={state === 'listening'}
          onPointerDown={down}
          onPointerUp={up}
          onPointerLeave={() => pressedAt.current && up()}
          onClick={e => { if (e.detail === 0) toggle(); }}
          title="Hold to talk, or tap to start and stop. Ctrl+Space in the box does the same."
        >
          {state === 'listening' ? <MicrophoneSlash aria-hidden weight="bold" /> : <Microphone aria-hidden weight="bold" />}
          {label}
        </button>
        <select
          className="dictate-lang"
          aria-label="Voice note language"
          value={voiceLang}
          disabled={busy}
          onChange={e => {
            setVoiceLang(e.target.value);
            setNote('');
            try { localStorage.setItem(LANG_KEY, e.target.value); } catch { /* not kept */ }
          }}
        >
          {SPEECH_LANGS.map(l => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
        <span className="dictate-status" role="status" aria-live="polite">
          {heard ? <em>{heard}</em> : note || (state === 'idle' ? 'Hold to talk. Stays on this device.' : '')}
        </span>
      </span>
    </span>
  );
}
