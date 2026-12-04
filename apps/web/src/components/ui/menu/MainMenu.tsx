import { useEffect, useState } from 'react';
import type { LeaderboardEntry } from '@musee/shared';
import { api } from '../../../data/api';
import { useAuth } from '../../../state/auth';
import { useMinigame } from '../../../state/minigame';
import { useGame } from '../../../state/store';
import { enterPlay } from '../../player/pointer';
import { ControlsHelp, Settings } from '../Settings';
import { MenuButton, MenuShell, useEscape } from './MenuShell';

type View = 'main' | 'settings' | 'controls' | 'leaderboard';

const fmt = (n: number) => n.toLocaleString('fr-FR');

interface Props {
  status: 'loading' | 'error' | 'ready';
  onRetry: () => void;
}

/** Menu principal, sur fond de rendu 3D du musée (caméra en travelling lent). */
export function MainMenu({ status, onRetry }: Props) {
  const [view, setView] = useState<View>('main');
  const started = useGame((s) => s.started);
  const player = useAuth((s) => s.player);
  useEscape(() => setView('main'));
  // Le bouton principal est désactivé pendant le chargement : on lui donne le focus dès qu'il est prêt.
  useEffect(() => {
    if (view === 'main' && status !== 'loading') document.querySelector<HTMLElement>('.menu-btn.primary')?.focus();
  }, [status, view]);

  if (view !== 'main') {
    const title = view === 'settings' ? 'Paramètres' : view === 'controls' ? 'Commandes' : 'Classement';
    return (
      <MenuShell variant="main" title={title} eyebrow="Musée des réussites de l’Humanité">
        {view === 'settings' ? <Settings /> : view === 'controls' ? <ControlsHelp /> : <Leaderboard me={player?.pseudo} />}
        <MenuButton onClick={() => setView('main')} autoFocus={view !== 'settings'}>
          ‹ Retour
        </MenuButton>
      </MenuShell>
    );
  }

  return (
    <MenuShell
      variant="main"
      eyebrow="2006 — 2046"
      title="Musée des réussites de l’Humanité"
      footer={<p className="menu-credit">Nuit de l’Info 2026 · Images : Wikimedia Commons (licences libres)</p>}
    >
      <p className="menu-lead">Quarante ans d’inventions, de découvertes et de solidarité, rapportés de l’an 2046.</p>
      <nav className="menu-list" aria-label="Menu principal">
        {status === 'error' ? (
          <>
            <p role="alert" className="menu-error">
              Impossible de charger les collections. L’API est-elle lancée ?
            </p>
            <MenuButton primary onClick={onRetry} autoFocus>
              Réessayer
            </MenuButton>
          </>
        ) : (
          <MenuButton primary onClick={enterPlay} disabled={status !== 'ready'} autoFocus>
            {status !== 'ready' ? 'Chargement…' : started ? 'Reprendre la visite' : 'Visiter le musée'}
          </MenuButton>
        )}
        <MenuButton onClick={() => setView('leaderboard')}>Classement</MenuButton>
        <MenuButton onClick={() => setView('settings')}>Paramètres</MenuButton>
        <MenuButton onClick={() => setView('controls')}>Commandes</MenuButton>
        <MenuButton
          onClick={() => {
            useMinigame.getState().abort();
            useAuth.getState().logout();
          }}
        >
          Se déconnecter
        </MenuButton>
      </nav>
      {player && (
        <p className="menu-account">
          Connecté : <strong>{player.pseudo}</strong>
          {player.games > 0 && (
            <>
              {' '}
              · meilleur score {fmt(player.best)} · {player.games} partie
              {player.games > 1 ? 's' : ''}
            </>
          )}
        </p>
      )}
    </MenuShell>
  );
}

/** Classement général « Destruction du musée » (meilleur score de chaque joueur). */
function Leaderboard({ me }: { me?: string }) {
  const [rows, setRows] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.leaderboard(10).then(setRows, (e: Error) => setError(e.message));
  }, []);
  if (error)
    return (
      <p role="alert" className="menu-error">
        {error}
      </p>
    );
  if (!rows) return <p className="menu-lead">Chargement…</p>;
  if (!rows.length) return <p className="menu-lead">Aucune partie pour l’instant. Parlez à Tux dans le grand hall…</p>;
  return (
    <ol className="leaderboard" aria-label="Dix meilleurs scores">
      {rows.map((e) => (
        <li key={`${e.rank}-${e.pseudo}`} className={e.pseudo === me ? 'me' : undefined}>
          <span className="lb-rank">{e.rank}</span>
          <span className="lb-name">{e.pseudo}</span>
          <span className="lb-score">{fmt(e.score)}</span>
        </li>
      ))}
    </ol>
  );
}
