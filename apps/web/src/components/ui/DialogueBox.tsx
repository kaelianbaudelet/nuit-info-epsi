import { useEffect, useRef, useState } from 'react';
import type { DialogueAction } from '@musee/shared';
import { useDialogue } from '../../state/dialogue';
import { useSettings } from '../../state/store';
import { enterPlay } from '../player/pointer';

/** Vitesse d'apparition du texte (caractères/s) ; instantané en « mouvements réduits ». */
const CPS = 55;
/** On ignore les clics juste après l'ouverture (le clic qui a lancé le dialogue). */
const GUARD_MS = 300;

/**
 * Boîte de dialogue (bas de l'écran, style menu de jeu) : nom du locuteur, réplique qui s'écrit,
 * clic / Espace / Entrée / E pour passer à la suite ; choix finaux au clavier (↑ ↓) ou à la souris.
 * Tant qu'elle est ouverte, le joueur ne bouge pas (mode « dialogue »).
 */
export function DialogueBox() {
  const { lines, index, choosing, current } = useDialogue();
  const reduced = useSettings((s) => s.settings.reducedMotion);
  const textScale = useSettings((s) => s.settings.textScale);
  const line = lines[index];
  const [shown, setShown] = useState(0);
  const opened = useRef(performance.now());
  const choicesRef = useRef<HTMLDivElement>(null);
  /** Minuteur de la machine à écrire : arrêté quand on passe l'animation (sinon il réécrirait le texte partiel). */
  const timer = useRef(0);
  const full = line?.text.length ?? 0;
  const typing = shown < full;

  useEffect(() => {
    if (current) opened.current = performance.now();
  }, [current]);

  useEffect(() => {
    if (reduced) return setShown(full);
    setShown(0);
    const start = performance.now();
    const id = window.setInterval(() => {
      const n = Math.floor(((performance.now() - start) / 1000) * CPS);
      setShown(Math.min(full, n));
      if (n >= full) clearInterval(id);
    }, 16);
    timer.current = id;
    return () => clearInterval(id);
  }, [index, full, reduced, current]);

  useEffect(() => {
    if (choosing && !typing) choicesRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [choosing, typing]);

  const advance = () => {
    if (!line || performance.now() - opened.current < GUARD_MS) return;
    if (typing) {
      // Clic (ou Espace) pendant l'écriture : la réplique s'affiche en entier tout de suite.
      clearInterval(timer.current);
      return setShown(full);
    }
    if (useDialogue.getState().next()) enterPlay();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (choosing && !typing) {
        // ↑ / ↓ entre les choix ; Entrée et Espace activent le bouton (comportement natif).
        if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
          e.preventDefault();
          const items = [...(choicesRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
          const i = items.indexOf(document.activeElement as HTMLButtonElement);
          items[(i + (e.code === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const choose = (action: DialogueAction) => {
    useDialogue.getState().choose(action);
    // `destruction` ouvre la modale des règles et `replay` lance la partie (qui capture déjà la souris).
    if (action === 'close') enterPlay();
  };

  return (
    <div className="dialogue-layer" onClick={choosing ? undefined : advance}>
      <div className="dialogue" style={{ ['--text-scale' as string]: textScale }} role="dialog" aria-modal="true" aria-label={`Conversation avec ${line?.name ?? "Tux"}`}>
        {line ? (
          <>
            <div className={`dialogue-speaker ${line.speaker}`}>{line.name}</div>
            <p className="dialogue-text" aria-hidden="true">
              {line.text.slice(0, shown)}
              <span className="dialogue-rest">{line.text.slice(shown)}</span>
            </p>
            <p className="sr-only" aria-live="polite">
              {line.name} : {line.text}
            </p>
            {choosing && !typing ? (
              <div className="dialogue-choices" ref={choicesRef} onClick={(e) => e.stopPropagation()}>
                {current?.choices.map((c) => (
                  <button key={c.label} type="button" onClick={() => choose(c.action)}>
                    {c.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="dialogue-next" aria-hidden="true">
                {typing ? '' : <><kbd>Espace</kbd> ou clic : suite</>}
              </div>
            )}
          </>
        ) : (
          <p className="dialogue-text dialogue-wait" aria-live="polite">
            Tux arrive…
          </p>
        )}
      </div>
    </div>
  );
}
