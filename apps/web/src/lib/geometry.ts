import * as THREE from 'three';

/** Géométries procédurales détaillées (moulures, objets tournés), mises en cache. */

const cache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
}

function rect(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(w / 2, h / 2);
  s.lineTo(-w / 2, h / 2);
  s.closePath();
  return s;
}

/** Anneau rectangulaire biseauté (moulure de cadre), face avant en z = depth. */
export function moulding(outerW: number, outerH: number, innerW: number, innerH: number, depth: number, bevel: number) {
  const key = `moulding:${[outerW, outerH, innerW, innerH, depth, bevel].map((n) => n.toFixed(3)).join()}`;
  return cached(key, () => {
    const shape = rect(outerW - 2 * bevel, outerH - 2 * bevel);
    const hole = rect(innerW + 2 * bevel, innerH + 2 * bevel);
    shape.holes.push(new THREE.Path(hole.getPoints()));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, depth - 2 * bevel),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 1,
    });
    g.translate(0, 0, bevel);
    return g;
  });
}

/** Objet tourné à partir d'un profil [rayon, hauteur]. */
export function lathe(key: string, profile: [number, number][], segments = 20) {
  return cached(`lathe:${key}`, () => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments));
}

/** Poteau de cordon de sécurité : socle, fût, bague, pommeau. */
export const stanchionPost = () =>
  lathe('stanchion', [
    [0, 0], [0.16, 0], [0.16, 0.025], [0.12, 0.05], [0.04, 0.07], [0.025, 0.1], [0.025, 0.86],
    [0.04, 0.88], [0.04, 0.9], [0.028, 0.92], [0.045, 0.95], [0.05, 0.99], [0.03, 1.03], [0, 1.04],
  ]);

/** Pot de fleurs évasé avec rebord. */
export const flowerPot = () =>
  lathe('pot', [[0, 0], [0.17, 0], [0.2, 0.05], [0.25, 0.42], [0.28, 0.43], [0.28, 0.5], [0.24, 0.5], [0.23, 0.46], [0, 0.46]]);

/** Abat-jour de suspension en forme de cloche (ouvert vers le bas). */
export const lampShade = () =>
  lathe('shade', [[0.03, 0.36], [0.07, 0.34], [0.11, 0.28], [0.17, 0.16], [0.26, 0.05], [0.3, 0], [0.29, -0.01]], 24);

/** Corde affaissée entre deux points (chaînette approchée par une courbe de Bézier). */
export function sagRope(width: number, sag: number) {
  return cached(`rope:${width.toFixed(2)}:${sag}`, () => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-width / 2, 0, 0),
      new THREE.Vector3(0, -sag * 2, 0),
      new THREE.Vector3(width / 2, 0, 0),
    );
    return new THREE.TubeGeometry(curve, 24, 0.022, 8, false);
  });
}
