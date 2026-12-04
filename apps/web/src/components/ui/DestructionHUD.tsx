import { useEffect, useRef } from 'react';
import { comboMultiplier, useMinigame } from '../../state/minigame';
import { COOLDOWN, weaponState } from '../weapon/Weapon';

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const fmtScore = (n: number) => n.toLocaleString('fr-FR');

/**
 * Bandeau central « Destruction du musée » : chrono, score en direct, rechargement du bazooka et
 * annonce des combos. Visuel seulement (aria-hidden) : les lecteurs d'écran reçoivent les annonces du HUD.
 */
export function DestructionHUD() {
  const { seconds, score, last } = useMinigame();
  const bar = useRef<HTMLDivElement>(null);
  const state = useRef<HTMLSpanElement>(null);

  // Jauge de rechargement mise à jour à chaque image, hors de React.
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const p = 1 - weaponState.cooldown / COOLDOWN;
      bar.current?.style.setProperty('--p', String(p));
      bar.current?.classList.toggle('ready', p >= 1);
      if (state.current) state.current.textContent = p >= 1 ? 'Prêt à tirer' : 'Rechargement…';
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="wreck-wrap" aria-hidden="true">
      <div className="wreck">
        <div className="wreck-title">
          <span>Destruction du musée</span>
        </div>
        <div className="wreck-row">
          <div className={`wreck-stat wreck-time${seconds <= 10 ? ' low' : ''}`}>
            <small>Temps</small>
            <strong key={seconds <= 10 ? seconds : 't'}>{fmtTime(seconds)}</strong>
          </div>
          <div className="wreck-sep" />
          <div className="wreck-stat wreck-score">
            <small>Score</small>
            <strong key={score} className={score ? 'bump' : undefined}>
              {fmtScore(score)}
            </strong>
          </div>
        </div>
        <div ref={bar} className="wreck-reload">
          <div className="wreck-bar">
            <i />
          </div>
          <span ref={state}>Prêt à tirer</span>
        </div>
      </div>
      {last && (
        <div key={last.id} className={`wreck-gain${last.combo > 1 ? ' combo' : ''}`}>
          {last.combo > 1 ? `Combo ×${String(comboMultiplier(last.combo)).replace('.', ',')} · ${last.combo} cassés · ` : ''}+{fmtScore(last.points)}
        </div>
      )}
    </div>
  );
}
