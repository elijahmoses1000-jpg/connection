import { useEffect, useState } from 'react';
import { sendQueued } from '../api';
import { announce, dismissRefused, markOffline, markOnline, subscribe, type OfflineState } from '../offline';

const time = (iso: string) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * One quiet line at the bottom of every screen: offline, showing a saved copy, or changes waiting to send.
 * It also sends the waiting changes when the signal comes back, when the app opens, and every minute.
 */
export function OfflineBar() {
  const [s, setS] = useState<OfflineState | null>(null);

  useEffect(() => {
    const off = subscribe(setS);
    const flush = () => void sendQueued();
    const back = () => {
      if (navigator.onLine) markOnline();
      flush();
    };
    const lost = () => markOffline(null);
    window.addEventListener('online', back);
    window.addEventListener('offline', lost);
    const timer = window.setInterval(flush, 60_000);
    announce();
    flush();
    return () => {
      off();
      window.removeEventListener('online', back);
      window.removeEventListener('offline', lost);
      window.clearInterval(timer);
    };
  }, []);

  if (!s) return null;
  const show = !s.online || s.pending > 0 || s.refused.length > 0;
  if (!show) return null;

  return (
    <div className="offline-bar" role="status" aria-live="polite">
      <span className={`offline-dot${s.online ? ' on' : ''}`} aria-hidden="true" />
      <span className="offline-text">
        {!s.online ? (s.savedAt ? `Offline. Showing what this phone saved ${time(s.savedAt)}.` : 'Offline. Saved pages still open.') : 'Back online.'}
        {s.pending > 0 && ` ${s.pending} change${s.pending === 1 ? '' : 's'} waiting to send.`}
        {s.refused.length > 0 && ` Not sent: ${s.refused.join('; ')}.`}
      </span>
      {s.online && s.pending > 0 && (
        <button type="button" className="offline-btn" onClick={() => void sendQueued()}>
          Send now
        </button>
      )}
      {s.refused.length > 0 && (
        <button type="button" className="offline-btn" onClick={dismissRefused}>
          OK
        </button>
      )}
    </div>
  );
}
