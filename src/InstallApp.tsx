import { DownloadSimple, X } from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import { installSteps, promptInstall, useInstall } from './install';

/**
 * v1.11: "Install app", wherever it is placed. Chrome, Edge and Samsung Internet show their own install prompt;
 * on iPhone, iPad, Safari on a Mac and Firefox it opens the steps for that browser. Hidden once the app is installed.
 */
export function InstallApp({ className = 'btn quiet', label = 'Install app', compact = false }: { className?: string; label?: string; compact?: boolean }) {
  const { installed, canPrompt, platform } = useInstall();
  const dialog = useRef<HTMLDialogElement>(null);
  const [done, setDone] = useState(false);
  const titleId = useId();
  if (installed || done) return null;
  const how = installSteps(platform);

  async function install() {
    if (canPrompt) {
      if (await promptInstall()) setDone(true);
      return;
    }
    dialog.current?.showModal();
  }

  return (
    <>
      <button type="button" className={`${className} install-btn`} onClick={() => void install()} aria-label={compact ? label : undefined} title={compact ? label : undefined}>
        <DownloadSimple size={18} aria-hidden="true" />
        {compact ? <span className="install-label">{label}</span> : label}
      </button>
      <dialog
        ref={dialog}
        className="install-dialog"
        aria-labelledby={titleId}
        onClick={e => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="install-sheet">
          <div className="install-head">
            <h2 id={titleId}>{how.title}</h2>
            <button type="button" className="icon-btn" onClick={() => dialog.current?.close()} aria-label="Close">
              <X size={20} />
            </button>
          </div>
          <ol className="install-steps">
            {how.steps.map(s => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className="small muted">
            The installed app opens full screen, works with a weak signal, and is the same TWB app: your account, hubs and the desk stay in step on every
            device.
          </p>
          <button type="button" className="btn primary" onClick={() => dialog.current?.close()}>
            Got it
          </button>
        </div>
      </dialog>
    </>
  );
}
