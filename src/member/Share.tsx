import { Copy, DownloadSimple, ShareNetwork, X } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { inviteUrl } from '../../shared/member';
import { mapi } from './session';

export interface ShareContent {
  kicker: string; // "Daily Dose" or "You're invited"
  headline: string; // the line people will read first
  body: string; // one or two short lines
  footnote: string; // verse reference or service times
  inviteCode: string;
}

const appBase = () => `${location.origin}${location.pathname}`;

/** Draws a 1080x1350 picture: right for WhatsApp status, Instagram and Facebook feeds. */
async function drawCard(c: ShareContent): Promise<Blob> {
  // Make sure both faces are loaded before drawing, or the canvas falls back to a system font.
  await Promise.all([
    document.fonts?.load('96px "Instrument Serif"'),
    document.fonts?.load('600 42px "Inter Variable"'),
  ]).catch(() => undefined);
  await document.fonts?.ready;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#fbf7f0');
  bg.addColorStop(1, '#e1ede6');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W, 0, 40, W, 0, 760);
  glow.addColorStop(0, 'rgba(244, 184, 96, 0.55)');
  glow.addColorStop(1, 'rgba(244, 184, 96, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#1d5a46';
  g.fillRect(0, 0, 18, H);

  const wrap = (text: string, font: string, max: number) => {
    g.font = font;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (g.measureText(test).width > max && line) {
        lines.push(line);
        line = w;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  };

  g.textBaseline = 'top';
  g.fillStyle = '#a8540a';
  g.font = '700 38px "Inter Variable", system-ui, sans-serif';
  g.fillText(c.kicker.toUpperCase(), 96, 120);

  let y = 210;
  g.fillStyle = '#14201b';
  const headFont = '400 96px "Instrument Serif", Georgia, serif';
  for (const line of wrap(c.headline, headFont, W - 192).slice(0, 6)) {
    g.font = headFont;
    g.fillText(line, 96, y);
    y += 104;
  }
  y += 30;
  g.fillStyle = '#3c4a44';
  const bodyFont = '400 42px "Inter Variable", system-ui, sans-serif';
  for (const line of wrap(c.body, bodyFont, W - 192).slice(0, 6)) {
    g.font = bodyFont;
    g.fillText(line, 96, y);
    y += 58;
  }

  g.fillStyle = '#1d5a46';
  g.font = '600 42px "Inter Variable", system-ui, sans-serif';
  g.fillText('The WaterBrook Church', 96, H - 270);
  g.fillStyle = '#56645e';
  g.font = '400 34px "Inter Variable", system-ui, sans-serif';
  g.fillText(c.footnote, 96, H - 210);
  g.fillText('Sundays 10am  ·  Wednesdays 6:30pm  ·  Ikoyi, Lagos', 96, H - 160);
  g.fillStyle = '#a8540a';
  g.font = '700 32px "Inter Variable", system-ui, sans-serif';
  g.fillText(new URL(appBase()).host, 96, H - 105);

  return new Promise(res => canvas.toBlob(b => res(b!), 'image/png'));
}

export function ShareSheet({ content, onClose }: { content: ShareContent; onClose: () => void }) {
  const [url, setUrl] = useState<string>();
  const [blob, setBlob] = useState<Blob>();
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const link = inviteUrl(appBase(), content.inviteCode);
  const text = `${content.headline} ${content.body}`.trim();
  const shareText = `${text}\n\nCome as you are: The WaterBrook Church, Sundays 10am.`;

  useEffect(() => {
    let alive = true;
    drawCard(content).then(b => {
      if (!alive) return;
      setBlob(b);
      setUrl(URL.createObjectURL(b));
    });
    dialog.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => {
      alive = false;
      window.removeEventListener('keydown', esc);
    };
  }, [content, onClose]);

  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);

  const counted = () => mapi('/api/member/share').catch(() => undefined);
  const file = () => (blob ? new File([blob], 'twb-daily-dose.png', { type: 'image/png' }) : null);
  const canShareFile = (() => {
    const f = file();
    return Boolean(f && navigator.canShare?.({ files: [f] }));
  })();

  async function nativeShare() {
    const f = file();
    try {
      if (f && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], text: shareText, url: link });
      else await navigator.share({ text: shareText, url: link });
      counted();
    } catch {
      // Closed the share sheet.
    }
  }

  function download() {
    if (!url) return;
    Object.assign(document.createElement('a'), { href: url, download: 'twb-daily-dose.png' }).click();
    counted();
  }

  const e = encodeURIComponent;
  const targets = [
    { name: 'WhatsApp', href: `https://wa.me/?text=${e(`${shareText}\n${link}`)}` },
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${e(link)}` },
    { name: 'X', href: `https://twitter.com/intent/tweet?text=${e(text)}&url=${e(link)}` },
    { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${e(link)}` },
    { name: 'Telegram', href: `https://t.me/share/url?url=${e(link)}&text=${e(text)}` },
  ];

  // Rendered on <body> so it sits above the tab bar, whatever the page around it is doing.
  return createPortal(
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-labelledby="share-title">
      <div className="sheet-shade" onClick={onClose} />
      <div className="sheet" ref={dialog} tabIndex={-1}>
        <div className="spread">
          <h2 id="share-title">Share it</h2>
          <button type="button" className="btn quiet small" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="share-preview">{url ? <img src={url} alt={`${content.kicker}: ${content.headline}`} /> : <div className="skeleton" />}</div>
        <div className="row">
          {typeof navigator.share === 'function' && (
            <button type="button" className="btn primary" onClick={nativeShare}>
              <ShareNetwork size={18} aria-hidden="true" />
              {canShareFile ? 'Share picture' : 'Share'}
            </button>
          )}
          <button type="button" className="btn" onClick={download} disabled={!url}>
            <DownloadSimple size={18} aria-hidden="true" />
            Download
          </button>
          <button
            type="button"
            className="btn quiet"
            onClick={() =>
              navigator.clipboard.writeText(`${shareText}\n${link}`).then(() => {
                setCopied(true);
                counted();
              })
            }
          >
            <Copy size={18} aria-hidden="true" />
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
        <div className="chips" aria-label="Share to">
          {targets.map(t => (
            <a key={t.name} className="chip" href={t.href} target="_blank" rel="noopener noreferrer" onClick={counted}>
              {t.name}
            </a>
          ))}
        </div>
        <p className="tiny muted">
          For Instagram, TikTok or WhatsApp status: download the picture, then post it there. Your link brings friends to a
          welcome page; it never shares your phone number.
        </p>
      </div>
    </div>,
    document.body
  );
}
