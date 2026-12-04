import { useSettings } from '../../state/store';

const MIN = 0.85;
const MAX = 1.75;

export function TextSize() {
  const scale = useSettings((s) => s.settings.textScale);
  const set = (v: number) => useSettings.getState().setSettings({ textScale: Math.round(Math.min(MAX, Math.max(MIN, v)) * 100) / 100 });
  return (
    <div className="text-size" role="group" aria-label="Taille du texte">
      <button type="button" className="mini-btn" data-nav onClick={() => set(scale - 0.15)} disabled={scale <= MIN} aria-label="Réduire le texte">
        A−
      </button>
      <span className="setting-value" aria-live="polite">{Math.round(scale * 100)} %</span>
      <button type="button" className="mini-btn" data-nav onClick={() => set(scale + 0.15)} disabled={scale >= MAX} aria-label="Agrandir le texte">
        A+
      </button>
    </div>
  );
}
