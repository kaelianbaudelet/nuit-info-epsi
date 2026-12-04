import { useEffect, type ReactNode } from 'react';
import { DURATION, POINTS, useMinigame } from '../../state/minigame';
import { useAuth } from '../../state/auth';
import { COOLDOWN } from '../weapon/Weapon';
import { useEscape } from './menu/MenuShell';

const fmt = (n: number) => n.toLocaleString('fr-FR');

function Modal({ id, eyebrow, title, children, actions }: { id: string; eyebrow: string; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <div className="game-modal-backdrop">
      <section className="game-modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <p className="game-modal-eyebrow">{eyebrow}</p>
        <h2 id={`${id}-title`} className="game-modal-title">
          {title}
        </h2>
        <div className="menu-rule" aria-hidden="true" />
        {children}
        <div className="game-modal-actions">{actions}</div>
      </section>
    </div>
  );
}

/** Règles du mini-jeu, avant la toute première partie (Tux vient de donner le bazooka). */
export function GameIntro() {
  const { start, cancelIntro } = useMinigame();
  useEscape(cancelIntro);
  return (
    <Modal
      id="intro"
      eyebrow="Mini-jeu · Tux te confie son bazooka"
      title="Destruction du musée"
      actions={
        <>
          <button type="button" className="game-btn primary" onClick={start} autoFocus>
            Commencer
          </button>
          <button type="button" className="game-btn" onClick={cancelIntro}>
            Plus tard
          </button>
        </>
      }
    >
      <div className="game-intro">
        <figure className="game-intro-shot">
          <img
            src="/images/apercu-destruction.jpg"
            alt="Aperçu du jeu : un tir de bazooka fait voler un tableau en éclats, +100 points, avec le chrono et le score en haut de l’écran."
          />
        </figure>
        <ul className="game-rules">
          <li>
            <strong>{DURATION} secondes</strong> pour détruire un maximum d’œuvres et d’objets et faire le meilleur score.
          </li>
          <li>
            Œuvre : <strong>{POINTS.exhibit} points</strong>. Objet du décor (banc, plante, lampe…) : <strong>{POINTS.prop} points</strong>.
          </li>
          <li>
            <strong>Combo</strong> : un missile qui casse plusieurs choses d’un coup multiplie les points (×1,5 pour 2, ×2 pour 3, ×2,5 pour 4…).
          </li>
          <li>
            Tirer : <kbd>Clic gauche</kbd> ou <kbd>F</kbd>. Rechargement : {String(COOLDOWN).replace('.', ',')} s. Les murs résistent, pas les œuvres.
          </li>
        </ul>
      </div>
    </Modal>
  );
}

/** Récapitulatif de fin de partie : score, statistiques, place au classement. OK remet le musée à neuf. */
export function GameOver() {
  const { score, exhibits, props, shots, bestCombo, result, error, submit, close } = useMinigame();
  const me = useAuth((s) => s.player?.pseudo);
  useEscape(close);
  useEffect(() => document.querySelector<HTMLElement>('.game-btn.primary')?.focus(), []);

  const stats: [string, number][] = [
    ['Œuvres détruites', exhibits],
    ['Objets détruits', props],
    ['Missiles tirés', shots],
    ['Meilleur combo', bestCombo],
  ];
  return (
    <Modal
      id="over"
      eyebrow="Temps écoulé"
      title="Fin de la destruction"
      actions={
        <button type="button" className="game-btn primary" onClick={close}>
          OK
        </button>
      }
    >
      <div className="game-score">
        <small>Score total</small>
        <strong>{fmt(score)}</strong>
        {result?.record && <span className="game-record">Nouveau record personnel !</span>}
      </div>
      <dl className="game-stats">
        {stats.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{fmt(v)}</dd>
          </div>
        ))}
      </dl>
      <div className="game-rank" aria-live="polite">
        {error ? (
          <p role="alert" className="menu-error">
            Score non enregistré : {error}{' '}
            <button type="button" className="game-link" onClick={() => void submit()}>
              Réessayer
            </button>
          </p>
        ) : !result ? (
          <p>Enregistrement du score…</p>
        ) : (
          <>
            <p className="game-rank-line">
              Classement général : <strong>{result.rank === 1 ? '1er' : `${result.rank}e`}</strong> sur {result.players} joueur{result.players > 1 ? 's' : ''}
              <span className="game-rank-best"> (meilleur score : {fmt(result.player.best)})</span>
            </p>
            <ol className="leaderboard">
              {result.top.map((e) => (
                <li key={`${e.rank}-${e.pseudo}`} className={e.pseudo === me ? 'me' : undefined}>
                  <span className="lb-rank">{e.rank}</span>
                  <span className="lb-name">{e.pseudo}</span>
                  <span className="lb-score">{fmt(e.score)}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </Modal>
  );
}
