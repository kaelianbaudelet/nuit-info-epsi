import * as THREE from 'three';
import { glowTexture } from './textures';

/**
 * Matériaux « cel shading » : MeshToonMaterial + dégradé à 4 paliers, contours noirs (OutlineEffect).
 * Tous partagés : un seul programme GPU par type, quel que soit le nombre de salles.
 */

/** Dégradé en paliers : la lumière tombe par aplats, comme un dessin animé. */
export const toonGradient = (() => {
  const steps = new Uint8Array([70, 140, 205, 255]);
  const tex = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();

type Outline = { visible?: boolean; thickness?: number; color?: [number, number, number] };

/** Paramètres de contour lus par OutlineEffect. */
export function outline<T extends THREE.Material>(m: T, params: Outline): T {
  m.userData.outlineParameters = params;
  return m;
}

const cache = new Map<string, THREE.Material>();
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    cache.set(key, m);
  }
  return m;
}

export function toon(color: string, opts: { map?: THREE.Texture; noOutline?: boolean } = {}): THREE.MeshToonMaterial {
  const key = `toon:${color}:${opts.map?.uuid ?? ''}:${opts.noOutline ?? false}`;
  return cached(key, () => {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient, map: opts.map ?? null });
    return opts.noOutline ? outline(m, { visible: false }) : m;
  });
}

function lazy<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= make());
}

export const mat = {
  wall: lazy(() => toon('#f6ecd8')),
  wallDark: lazy(() => toon('#2a2748')),
  wainscot: lazy(() => toon('#c98f5a')),
  wainscotDark: lazy(() => toon('#3b3563')),
  trim: lazy(() => toon('#fff8ea')),
  plinth: lazy(() => toon('#5a3a26')),
  /** Le plafond ne reçoit presque que la lumière du sol : un léger émissif évite qu'il paraisse gris. */
  ceiling: lazy(() => {
    const m = new THREE.MeshToonMaterial({ color: '#fffaf0', gradientMap: toonGradient, emissive: '#6e6250' });
    return outline(m, { visible: false });
  }),
  ceilingDark: lazy(() => toon('#1c1a33', { noOutline: true })),
  metal: lazy(() => toon('#3b3a40')),
  brass: lazy(() => toon('#d9a441')),
  gold: lazy(() => toon('#e8b84a')),
  goldDeep: lazy(() => toon('#b8862b')),
  frameDark: lazy(() => toon('#4a2e1c')),
  frameBlack: lazy(() => toon('#2a2522')),
  passePartout: lazy(() => toon('#fbf6ea', { noOutline: true })),
  pedestal: lazy(() => toon('#fdfaf3')),
  wood: lazy(() => toon('#b0703f')),
  woodDark: lazy(() => toon('#6b3f22')),
  rope: lazy(() => toon('#c2283a')),
  pot: lazy(() => toon('#d8734a')),
  leaf: lazy(() => toon('#6dbb52')),
  leafDark: lazy(() => toon('#459140')),
  soil: lazy(() => toon('#5b3b24', { noOutline: true })),
  glass: lazy(() =>
    outline(new THREE.MeshBasicMaterial({ color: '#d8f2ff', transparent: true, opacity: 0.16, depthWrite: false }), {
      visible: false,
    }),
  ),
  bulb: lazy(() => outline(new THREE.MeshBasicMaterial({ color: '#fff3c4', toneMapped: false }), { visible: false })),
  glow: lazy(() =>
    outline(
      new THREE.MeshBasicMaterial({
        map: glowTexture(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.4,
      }),
      { visible: false },
    ),
  ),
  /** Mur d'accent ; atténué dans les salles sombres pour laisser briller les néons. */
  accent(color: string, dim = false): THREE.MeshToonMaterial {
    return toon(dim ? `#${new THREE.Color(color).multiplyScalar(0.4).getHexString()}` : color);
  },
  neon(color: string): THREE.MeshBasicMaterial {
    return cached(`neon:${color}`, () => outline(new THREE.MeshBasicMaterial({ color, toneMapped: false }), { visible: false }));
  },
  /** Image ou étiquette : non éclairée (toujours lisible), sans contour. */
  picture(map: THREE.Texture): THREE.MeshBasicMaterial {
    return cached(`pic:${map.uuid}`, () => outline(new THREE.MeshBasicMaterial({ map }), { visible: false }));
  },
};

export const unitBox = new THREE.BoxGeometry(1, 1, 1);
export const unitPlane = new THREE.PlaneGeometry(1, 1);
