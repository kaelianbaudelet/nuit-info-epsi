import { useEffect, useRef } from 'react';
import type { Exhibit, Room } from '@musee/shared';
import { useGame } from '../../state/store';
import { enterPlay } from '../player/pointer';
import { ExhibitSheet } from './ExhibitSheet';
import { useDialogue } from '../../state/dialogue';
import { summonTux } from '../npc/Tux';

/** Fiche d'œuvre (HTML) par-dessus la scène. Échap ou « Fermer » ramène dans la visite. */
export function ExhibitPanel({ exhibit, room }: { exhibit: Exhibit; room: Room | undefined }) {
  const dialog = useRef<HTMLDivElement>(null);
  const anecdotes = useDialogue((s) => s.anecdotes);
  const tux = useDialogue((s) => s.data?.mascot.name ?? 'Tux');
  const ask = () => {
    useGame.getState().closeExhibit();
    summonTux(exhibit);
  };
  const close = () => {
    useGame.getState().closeExhibit();
    enterPlay();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') close();
      // Piège de focus : Tab reste dans la fiche.
      if (e.key === 'Tab' && dialog.current) {
        const items = dialog.current.querySelectorAll<HTMLElement>('button, a[href]');
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="codex-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={dialog}
        className="codex"
        role="dialog"
        aria-modal="true"
        aria-labelledby="exhibit-title"
        style={{ ['--room' as string]: room?.accentColor ?? '#d4b46a' }}
      >
        <button type="button" className="codex-close" onClick={close} autoFocus>
          <kbd>Échap</kbd> Fermer
        </button>
        <ExhibitSheet
          exhibit={exhibit}
          room={room}
          action={
            anecdotes && (
              <button type="button" className="codex-ask" onClick={ask}>
                Demander une anecdote à {tux} sur cette {exhibit.kind === 'frame' ? 'œuvre' : 'innovation'}
              </button>
            )
          }
        />
      </div>
    </div>
  );
}
