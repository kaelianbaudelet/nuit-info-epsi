import type { MuseumData } from '../../data/api';
import { useGame } from '../../state/store';
import { Minimap } from './Minimap';
import { useDialogue } from '../../state/dialogue';
import { DestructionHUD } from './DestructionHUD';

/** Viseur, nom de la salle en fondu, indication « E – Examiner », mini-carte. */
export function HUD({ data }: { data: MuseumData }) {
  const { currentRoomId, targetId, locked, mode, message, destruction, relock } = useGame();
  const tuxName = useDialogue((s) => s.data?.mascot.name ?? 'Tux');
  const visitors = useDialogue((s) => s.data?.visitors);
  const visitor = targetId?.startsWith('bot-') && visitors?.length ? visitors[Number(targetId.slice(4)) % visitors.length] : undefined;
  const room = data.rooms.find((r) => r.id === currentRoomId);
  const target = data.exhibits.find((e) => e.id === targetId);
  const playing = mode === 'playing';

  return (
    <div className={`hud${destruction ? ' in-game' : ''}`}>
      {playing && <div className={`crosshair${target ? ' active' : ''}`} aria-hidden="true" />}
      {room && (
        <div key={room.id} className="room-name" style={{ ['--room' as string]: room.accentColor }} aria-hidden="true">
          <small>{room.theme}</small>
          <span>{room.name}</span>
        </div>
      )}
      {destruction && playing && <DestructionHUD />}
      {playing && targetId === 'tux' && (
        <div className="hint" aria-hidden="true">
          <kbd>E</kbd>
          <span>
            Parler
            <strong>{tuxName}</strong>
          </span>
        </div>
      )}
      {playing && visitor && (
        <div className="hint" aria-hidden="true">
          <kbd>E</kbd>
          <span>
            Parler
            <strong>{visitor.name}</strong>
          </span>
        </div>
      )}
      {playing && target && (
        <div className="hint" aria-hidden="true">
          <kbd>E</kbd>
          <span>
            Examiner
            <strong>{target.title}</strong>
          </span>
        </div>
      )}
      {playing && !locked && relock && (
        <div className="resume-hint" aria-hidden="true">
          <strong>Cliquez pour reprendre</strong>
          <span>La souris contrôle à nouveau la caméra · le clavier fonctionne déjà</span>
        </div>
      )}
      {playing && !locked && (
        <div className="lock-hint" aria-hidden="true">
          Cliquez pour contrôler la caméra à la souris · <kbd>←</kbd> <kbd>→</kbd> pour tourner{destruction && <> · <kbd>F</kbd> pour tirer</>}
        </div>
      )}
      {/* Annonces pour les lecteurs d'écran */}
      <div className="sr-only" aria-live="polite">
        {room ? `Vous entrez dans la salle ${room.name}.` : ''}
      </div>
      <div className="sr-only" aria-live="polite">
        {playing && target ? `Œuvre à proximité : ${target.title}, ${target.year}. Appuyez sur E pour examiner.` : ''}
        {playing && targetId === 'tux' ? `${tuxName}, la mascotte, est devant vous. Appuyez sur E pour lui parler.` : ''}
        {playing && visitor ? `${visitor.name}, ${visitor.role}, est devant vous. Appuyez sur E pour lui parler.` : ''}
      </div>
      <div className="sr-only" aria-live="assertive">
        {message}
      </div>
      <Minimap rooms={data.rooms} currentRoomId={currentRoomId} />
    </div>
  );
}
