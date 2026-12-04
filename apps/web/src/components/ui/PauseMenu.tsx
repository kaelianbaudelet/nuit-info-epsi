import { useState } from 'react';
import { useGame } from '../../state/store';
import { enterPlay } from '../player/pointer';
import { MenuButton, MenuShell, useEscape } from './menu/MenuShell';
import { ControlsHelp, Settings } from './Settings';

type View = 'main' | 'settings' | 'controls';

export function PauseMenu() {
  const [view, setView] = useState<View>('main');
  useEscape(() => (view === 'main' ? enterPlay() : setView('main')));

  if (view !== 'main') {
    return (
      <MenuShell variant="pause" title={view === 'settings' ? 'Paramètres' : 'Commandes'} eyebrow="Pause">
        {view === 'settings' ? <Settings /> : <ControlsHelp />}
        <MenuButton onClick={() => setView('main')} autoFocus={view === 'controls'}>
          ‹ Retour
        </MenuButton>
      </MenuShell>
    );
  }

  return (
    <MenuShell variant="pause" title="Pause" eyebrow="Visite en cours">
      <nav className="menu-list" aria-label="Menu pause">
        <MenuButton primary onClick={enterPlay} autoFocus>
          Reprendre
        </MenuButton>
        <MenuButton onClick={() => setView('settings')}>Paramètres</MenuButton>
        <MenuButton onClick={() => setView('controls')}>Commandes</MenuButton>
        <MenuButton onClick={() => useGame.getState().setMode('start')}>Menu principal</MenuButton>
      </nav>
    </MenuShell>
  );
}
