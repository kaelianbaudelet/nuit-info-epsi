import { useGame } from '../../state/store';

/** Gestion du verrouillage du pointeur (souris capturée pendant la visite). */
let target: HTMLElement | null = null;

const refused = () => useGame.setState({ relock: true });
// Safari ne renvoie pas de promesse : l'échec arrive par cet événement.
if (typeof document !== 'undefined') document.addEventListener('pointerlockerror', refused);

export function setPointerTarget(el: HTMLElement | null) {
  target = el;
}

export function isLocked(): boolean {
  return !!target && document.pointerLockElement === target;
}

/** Entre (ou revient) dans la visite. Si le navigateur refuse la capture, on joue quand même au clavier. */
export function enterPlay() {
  useGame.getState().setMode('playing');
  if (!target || isLocked()) return;
  try {
    const res = target.requestPointerLock() as unknown as Promise<void> | undefined;
    res?.catch?.(refused);
  } catch {
    refused(); // capture refusée : les flèches permettent de tourner, un clic la redemande
  }
}

export function releasePointer() {
  if (document.pointerLockElement) document.exitPointerLock();
}
