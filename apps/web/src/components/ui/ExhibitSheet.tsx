import type { ReactNode } from 'react';
import type { Exhibit, Room } from '@musee/shared';
import { exhibitImageUrl } from '../../lib/textures';
import { useSettings } from '../../state/store';

/** Contenu de la fiche : grande image à gauche, notice à droite. `action` : bouton sous la notice. */
export function ExhibitSheet({ exhibit: e, room, action }: { exhibit: Exhibit; room: Room | undefined; action?: ReactNode }) {
  const scale = useSettings((s) => s.settings.textScale);
  return (
    <article className="codex-sheet">
      <figure className="codex-figure">
        <img src={exhibitImageUrl(e, room?.accentColor ?? '#444444')} alt={e.imageAlt} decoding="async" />
      </figure>
      <div className="codex-body" style={{ fontSize: `${scale}rem` }}>
        <p className="codex-eyebrow">
          {room?.name}
          {e.fictional && <span className="codex-badge">Vu dans le futur · fiction</span>}
        </p>
        <h2 id="exhibit-title" className="codex-title">
          {e.title}
        </h2>
        <p className="codex-meta">
          <span className="codex-year">{e.year}</span>
          <span className="codex-author">{e.author}</span>
        </p>
        <div className="codex-rule" aria-hidden="true" />
        <p>{e.description}</p>
        <h3 className="codex-section">Pourquoi c’est important</h3>
        <p>{e.whyItMatters}</p>
        {action}
        {e.imageCredit && (
          <p className="codex-credit">
            Image : {e.imageCredit}
            {e.imageSource && (
              <>
                {' · '}
                <a href={e.imageSource} target="_blank" rel="noreferrer">
                  Source<span className="sr-only"> de l’image (nouvel onglet)</span>
                </a>
              </>
            )}
          </p>
        )}
      </div>
    </article>
  );
}
