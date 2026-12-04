import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { outline } from '../../lib/materials';
import { comboMultiplier, gains, type Gain } from '../../state/minigame';
import { useSettings } from '../../state/store';

/**
 * Gains flottants « +150 » (et « COMBO ×2 ») au-dessus de chaque explosion qui casse quelque chose :
 * sprite à texture canvas, toujours lisible (dessiné par-dessus le décor), qui monte puis s'efface.
 */
const LIFE = 1.6; // s
const RISE = 0.9; // m

function label(g: Gain): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  const text = (s: string, y: number, size: number, fill: string) => {
    ctx.font = `900 ${size}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
    ctx.lineWidth = size * 0.18;
    ctx.strokeStyle = '#1a0d05';
    ctx.strokeText(s, 256, y);
    ctx.fillStyle = fill;
    ctx.fillText(s, 256, y);
  };
  const combo = g.combo > 1;
  text(`+${g.points}`, combo ? 120 : 160, combo ? 118 : 128, '#ffd76a');
  if (combo) text(`COMBO ×${String(comboMultiplier(g.combo)).replace('.', ',')}`, 218, 70, '#ff6a3d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface Live {
  sprite: THREE.Sprite;
  y: number;
  age: number;
  size: number;
}

export function Floaters() {
  const group = useMemo(() => new THREE.Group(), []);
  const live = useMemo<Live[]>(() => [], []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const reduced = useSettings.getState().settings.reducedMotion;
    for (const g of gains.splice(0)) {
      const material = outline(new THREE.SpriteMaterial({ map: label(g), depthTest: false, transparent: true }), { visible: false });
      const sprite = new THREE.Sprite(material);
      sprite.renderOrder = 2000;
      sprite.position.set(g.x, g.y, g.z);
      group.add(sprite);
      live.push({ sprite, y: g.y, age: 0, size: g.combo > 1 ? 2.6 : 1.9 });
    }
    for (let i = live.length - 1; i >= 0; i--) {
      const f = live[i]!;
      f.age += dt;
      const t = f.age / LIFE;
      const m = f.sprite.material;
      if (t >= 1) {
        group.remove(f.sprite);
        m.map?.dispose();
        m.dispose();
        live.splice(i, 1);
        continue;
      }
      // Petit « pop » à l'apparition, montée en douceur, fondu sur la fin (sans mouvement si réduit).
      const pop = reduced ? 1 : 1 + 0.35 * Math.max(0, 1 - t / 0.12);
      f.sprite.scale.set(f.size * pop, f.size * 0.5 * pop, 1);
      f.sprite.position.y = f.y + (reduced ? 0 : RISE * (1 - (1 - t) ** 2));
      m.opacity = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    }
  });

  return <primitive object={group} />;
}
