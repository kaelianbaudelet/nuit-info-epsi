import { useId, type ReactNode } from 'react';
import { useSettings, type Quality } from '../../state/store';
import { TextSize } from './TextSize';

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="setting-row">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span id={`${label}-lbl`}>{label}</span>}
      <div className="setting-control">{children}</div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row label={label}>
      <button
        type="button"
        role="switch"
        data-nav
        aria-checked={checked}
        aria-label={label}
        className={`toggle${checked ? ' on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="toggle-track" aria-hidden="true">
          <span className="toggle-thumb" />
        </span>
        {checked ? 'Activé' : 'Désactivé'}
      </button>
    </Row>
  );
}

function Volume({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = useId();
  const pct = Math.round(value * 100);
  return (
    <Row label={label} htmlFor={id}>
      <input
        id={id}
        data-nav
        type="range"
        min={0}
        max={100}
        step={5}
        value={pct}
        aria-valuetext={pct === 0 ? 'Coupé' : `${pct} %`}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
      />
      <output className="setting-value">{pct === 0 ? 'Coupé' : `${pct} %`}</output>
    </Row>
  );
}

/** Écran des paramètres, partagé entre le menu principal et la pause. */
export function Settings() {
  const { settings, setSettings } = useSettings();
  const id = useId();
  const qualities: { value: Quality; label: string }[] = [
    { value: 'low', label: 'Basse' },
    { value: 'high', label: 'Haute' },
  ];
  return (
    <div className="settings">
      <h2 className="settings-section">Contrôles</h2>
      <Row label="Sensibilité de la souris" htmlFor={`${id}-sens`}>
        <input
          id={`${id}-sens`}
          data-nav
          type="range"
          min={0.2}
          max={3}
          step={0.1}
          value={settings.sensitivity}
          onChange={(e) => setSettings({ sensitivity: Number(e.target.value) })}
        />
        <output className="setting-value">{settings.sensitivity.toFixed(1)}</output>
      </Row>
      <Toggle label="Inverser l’axe vertical" checked={settings.invertY} onChange={(v) => setSettings({ invertY: v })} />

      <h2 className="settings-section">Son</h2>
      <Volume label="Volume de la musique" value={settings.musicVolume} onChange={(v) => setSettings({ musicVolume: v })} />
      <Volume label="Volume des effets" value={settings.sfxVolume} onChange={(v) => setSettings({ sfxVolume: v })} />

      <h2 className="settings-section">Affichage</h2>
      <Row label="Qualité graphique">
        <div className="segmented" role="group" aria-label="Qualité graphique">
          {qualities.map((q) => (
            <button
              key={q.value}
              type="button"
              data-nav
              aria-pressed={settings.quality === q.value}
              className={settings.quality === q.value ? 'active' : ''}
              onClick={() => setSettings({ quality: q.value })}
            >
              {q.label}
            </button>
          ))}
        </div>
      </Row>
      <Toggle label="Balancement de la tête" checked={settings.headBob} onChange={(v) => setSettings({ headBob: v })} />
      <Toggle label="Réduire les animations" checked={settings.reducedMotion} onChange={(v) => setSettings({ reducedMotion: v })} />
      <Row label="Taille du texte des fiches">
        <TextSize />
      </Row>
    </div>
  );
}

export function ControlsHelp() {
  const rows: [string, ReactNode][] = [
    ['Se déplacer', <><kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd> / <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></>],
    ['Regarder', <>Souris, ou <kbd>←</kbd><kbd>→</kbd> <kbd>Page↑</kbd><kbd>Page↓</kbd></>],
    ['Avancer / reculer', <><kbd>↑</kbd><kbd>↓</kbd></>],
    ['Courir', <kbd>Maj</kbd>],
    ['Sauter', <kbd>Espace</kbd>],
    ['Examiner une œuvre', <><kbd>E</kbd> ou <kbd>Entrée</kbd></>],
    ['Parler à Tux ou à un visiteur', <><kbd>E</kbd> ou clic en le visant</>],
    ['Tirer au bazooka (Destruction du musée)', <>Clic gauche ou <kbd>F</kbd></>],
    ['Pause', <kbd>Échap</kbd>],
  ];
  return (
    <dl className="controls-help">
      {rows.map(([action, keys]) => (
        <div key={action} className="setting-row">
          <dt>{action}</dt>
          <dd>{keys}</dd>
        </div>
      ))}
    </dl>
  );
}
