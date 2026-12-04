import * as THREE from 'three';
import type { Exhibit, Room } from '@musee/shared';
import { bounds } from './layout';

/**
 * Textures générées par canvas : aucune image externe n'est nécessaire.
 * Toutes sont mises en cache et créées à la demande (chargement paresseux par salle).
 */

const cache = new Map<string, THREE.Texture>();
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  return [c, ctx];
}

function toTexture(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function cached<T extends THREE.Texture>(key: string, make: () => T): T {
  let t = cache.get(key) as T | undefined;
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}

/** Générateur pseudo-aléatoire déterministe. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}


export function parquetTexture(): THREE.Texture {
  return cached('parquet', () => {
    const [c, ctx] = canvas(512, 512);
    const rand = rng(42);
    const plankW = 64;
    const plankH = 256;
    for (let col = 0; col < 8; col++) {
      const shift = (col % 2) * (plankH / 2);
      for (let row = -1; row < 3; row++) {
        const y = row * plankH + shift;
        const l = 62 + rand() * 10;
        ctx.fillStyle = `hsl(${30 + rand() * 8}, ${42 + rand() * 12}%, ${l}%)`;
        ctx.fillRect(col * plankW, y, plankW, plankH);
        // Veinage
        ctx.strokeStyle = `rgba(120, 80, 40, ${0.08 + rand() * 0.08})`;
        ctx.lineWidth = 1;
        for (let k = 0; k < 7; k++) {
          const x = col * plankW + 4 + rand() * (plankW - 8);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.bezierCurveTo(x + 4, y + plankH / 3, x - 4, y + (2 * plankH) / 3, x + rand() * 4, y + plankH);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(60, 35, 15, 0.55)';
        ctx.fillRect(col * plankW, y, plankW, 2);
      }
      ctx.fillStyle = 'rgba(60, 35, 15, 0.5)';
      ctx.fillRect(col * plankW, 0, 2, 512);
    }
    const t = toTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** Halo lumineux plaqué derrière les œuvres : simule la tache d'un spot à moindre coût. */
export function glowTexture(): THREE.Texture {
  return cached('glow', () => {
    const [c, ctx] = canvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 240, 210, 0.9)');
    g.addColorStop(0.5, 'rgba(255, 235, 200, 0.35)');
    g.addColorStop(1, 'rgba(255, 230, 190, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return toTexture(c);
  });
}

/** Nombre de variantes de marques d'impact (chacune générée depuis sa propre graine). */
export const IMPACT_VARIANTS = 6;

/**
 * Marque d'impact d'explosion (decal), variante `v` : suie projetée en traînées, cratère irrégulier
 * où le plâtre est à nu (relief simulé : bord éclairé en haut à gauche, ombré en bas à droite),
 * fissures ramifiées, éclats arrachés autour, mouchetis de suie. Bords transparents.
 */
export function impactTexture(v: number): THREE.Texture {
  return cached(`impact:${v}`, () => {
    const S = 512;
    const C = S / 2;
    const [c, ctx] = canvas(S, S);
    const r = rng(1000 + v * 7919);
    const rr = (a: number, b: number) => a + r() * (b - a);
    // Taille du cratère et quantité de suie propres à la variante (petit éclat sec → gros souffle).
    const crater = rr(42, 88);
    const soot = rr(0.8, 1.15);

    /** Contour irrégulier (bruit sur le rayon, lissé). */
    const blob = (cx: number, cy: number, rad: number, rough: number, n = 28): [number, number][] => {
      const k = Array.from({ length: 5 }, () => [rr(0, Math.PI * 2), rr(0.3, 1)] as const);
      return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        let d = 1;
        k.forEach(([ph, amp], j) => (d += Math.sin(a * (j + 2) + ph) * amp * rough * 0.25));
        d += rr(-rough, rough) * 0.12;
        return [cx + Math.cos(a) * rad * d, cy + Math.sin(a) * rad * d];
      });
    };
    const path = (pts: [number, number][], dx = 0, dy = 0) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
      ctx.closePath();
    };
    const soft = (x: number, y: number, rad: number, rgb: string, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${rgb}, ${a})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    };

    // 1. Halo de suie irrégulier (nuages qui se chevauchent).
    for (let i = 0; i < 60; i++) {
      const a = rr(0, Math.PI * 2);
      const d = Math.pow(r(), 0.7) * C * 0.6;
      soft(C + Math.cos(a) * d, C + Math.sin(a) * d, rr(35, 100), '28, 22, 18', rr(0.08, 0.17) * soot);
    }
    // 2. Traînées de souffle rayonnantes, effilées.
    const streaks = Math.round(rr(30, 70));
    for (let i = 0; i < streaks; i++) {
      const a = rr(0, Math.PI * 2);
      const len = C * rr(0.35, 0.95);
      const w = rr(0.03, 0.1);
      const g = ctx.createLinearGradient(C, C, C + Math.cos(a) * len, C + Math.sin(a) * len);
      g.addColorStop(0, `rgba(20, 15, 12, ${rr(0.35, 0.65) * soot})`);
      g.addColorStop(1, 'rgba(20, 15, 12, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(C + Math.cos(a - w) * crater * 0.6, C + Math.sin(a - w) * crater * 0.6);
      ctx.lineTo(C + Math.cos(a) * len, C + Math.sin(a) * len);
      ctx.lineTo(C + Math.cos(a + w) * crater * 0.6, C + Math.sin(a + w) * crater * 0.6);
      ctx.fill();
    }
    // 3. Noircissement fort autour du cratère.
    soft(C, C, crater * 2.8, '18, 13, 10', Math.min(0.95, 0.85 * soot));

    // 4. Fissures ramifiées depuis le bord du cratère.
    const crack = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const pts: [number, number][] = [[x, y]];
      const steps = Math.max(3, Math.round(len / 14));
      for (let k = 0; k < steps; k++) {
        a += rr(-0.5, 0.5);
        x += Math.cos(a) * (len / steps);
        y += Math.sin(a) * (len / steps);
        pts.push([x, y]);
        if (depth > 0 && r() < 0.18) crack(x, y, a + rr(-1, 1), len * rr(0.3, 0.6), w * 0.6, depth - 1);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Liseré clair (arête arrachée) puis le trait sombre de la fissure.
      for (const [dx, col, lw] of [[-1, 'rgba(235, 228, 215, 0.35)', w + 1], [0, 'rgba(12, 9, 7, 0.9)', w]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px + dx, py + dx) : ctx.moveTo(px + dx, py + dx)));
        ctx.stroke();
      }
    };
    const cracks = Math.round(rr(3, 9));
    for (let i = 0; i < cracks; i++) {
      const a = (i / cracks) * Math.PI * 2 + rr(-0.4, 0.4);
      crack(C + Math.cos(a) * crater * 0.8, C + Math.sin(a) * crater * 0.8, a, rr(60, C * 0.85), rr(1.5, 3.5), 2);
    }

    // 5. Éclats arrachés autour (plâtre à nu + petite ombre portée).
    const chips = Math.round(rr(10, 28));
    for (let i = 0; i < chips; i++) {
      const a = rr(0, Math.PI * 2);
      const d = crater * rr(1.1, 2.8);
      const pts = blob(C + Math.cos(a) * d, C + Math.sin(a) * d, rr(3, 11), 2.5, 9);
      path(pts, 2, 2);
      ctx.fillStyle = 'rgba(15, 11, 9, 0.6)';
      ctx.fill();
      path(pts);
      ctx.fillStyle = `rgba(${Math.round(rr(170, 205))}, ${Math.round(rr(162, 195))}, ${Math.round(rr(150, 182))}, 0.95)`;
      ctx.fill();
    }

    // 6. Cratère : ombre portée, bord éclairé, plâtre à nu, trou sombre au centre.
    const rim = blob(C, C, crater, 2.2);
    path(rim, 4, 5);
    ctx.fillStyle = 'rgba(10, 7, 5, 0.85)';
    ctx.fill();
    path(rim, -2, -2);
    ctx.fillStyle = 'rgba(232, 224, 210, 0.95)';
    ctx.fill();
    path(rim);
    const g = ctx.createRadialGradient(C - crater * 0.3, C - crater * 0.3, crater * 0.1, C, C, crater * 1.1);
    g.addColorStop(0, '#d2c9b9');
    g.addColorStop(0.7, '#a89e8e');
    g.addColorStop(1, '#6f665a');
    ctx.fillStyle = g;
    ctx.fill();
    const hole = blob(C + rr(-6, 6), C + rr(-6, 6), crater * rr(0.35, 0.55), 2.5, 20);
    path(hole, -2, -2);
    ctx.fillStyle = 'rgba(225, 216, 200, 0.8)';
    ctx.fill();
    path(hole);
    const hg = ctx.createRadialGradient(C, C, 0, C, C, crater * 0.6);
    hg.addColorStop(0, '#1d1714');
    hg.addColorStop(1, '#4a4038');
    ctx.fillStyle = hg;
    ctx.fill();
    // Grain du plâtre dans le cratère.
    ctx.save();
    path(rim);
    ctx.clip();
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(30, 24, 20, 0.35)' : 'rgba(245, 238, 225, 0.3)';
      ctx.fillRect(C + rr(-crater, crater) * 1.2, C + rr(-crater, crater) * 1.2, rr(1, 3), rr(1, 3));
    }
    ctx.restore();

    // 7. Mouchetis de suie et de projections, de plus en plus rares vers l'extérieur.
    for (let i = 0; i < 700; i++) {
      const a = rr(0, Math.PI * 2);
      const d = crater + Math.pow(r(), 1.8) * (C * 0.92 - crater);
      ctx.fillStyle = `rgba(18, 13, 10, ${rr(0.2, 0.7) * (1 - d / C)})`;
      const s = rr(0.8, 2.6);
      ctx.fillRect(C + Math.cos(a) * d, C + Math.sin(a) * d, s, s);
    }
    return toTexture(c);
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Carton sobre (titre + année) affiché tant que l'image réelle n'est pas chargée, ou si elle manque. */
export function exhibitCanvas(e: Exhibit, accent: string): HTMLCanvasElement {
  const W = 768;
  const H = Math.round((W * e.size.h) / e.size.w);
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#1d1d22';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = accent;
  ctx.fillRect(0, H - 14, W, 14);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(H * 0.09)}px ${FONT}`;
  const lines = wrap(ctx, e.title, W * 0.85).slice(0, 3);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, H * 0.42 + (i - (lines.length - 1) / 2) * H * 0.11));
  ctx.font = `600 ${Math.round(H * 0.08)}px ${FONT}`;
  ctx.fillStyle = '#f2c14e';
  ctx.fillText(String(e.year), W / 2, H * 0.78);
  return c;
}

export function placeholderTexture(e: Exhibit, accent: string): THREE.Texture {
  return cached(`placeholder:${e.id}`, () => toTexture(exhibitCanvas(e, accent)));
}

const loading = new Map<string, Promise<THREE.Texture>>();
/** Charge (une seule fois) une image d'œuvre comme texture 3D. */
export function loadImageTexture(url: string): Promise<THREE.Texture> {
  let p = loading.get(url);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(url).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    });
    loading.set(url, p);
  }
  return p;
}

const dataUrls = new Map<string, string>();
/** Image de la fiche HTML et de la visite 2D (haute résolution si disponible). */
export function exhibitImageUrl(e: Exhibit, accent: string): string {
  if (e.imageUrl) return e.imageUrl;
  let url = dataUrls.get(e.id);
  if (!url) {
    url = exhibitCanvas(e, accent).toDataURL('image/jpeg', 0.85);
    dataUrls.set(e.id, url);
  }
  return url;
}

export interface LabelOptions {
  width: number;
  height: number;
  bg: string;
  fg: string;
  lines: { text: string; size: number; weight?: number; color?: string; maxLines?: number }[];
  align?: 'center' | 'left';
}

/** Texte rendu dans une texture (cartels, panneaux) : aucune police distante à charger. */
export function labelTexture(key: string, o: LabelOptions): THREE.Texture {
  return cached(`label:${key}`, () => {
    const [c, ctx] = canvas(o.width, o.height);
    ctx.fillStyle = o.bg;
    ctx.fillRect(0, 0, o.width, o.height);
    ctx.textBaseline = 'top';
    ctx.textAlign = o.align ?? 'center';
    const maxW = o.width * 0.88;
    const lines = o.lines.flatMap((l) => {
      const font = (size: number) => `${l.weight ?? 400} ${size}px ${FONT}`;
      if ((l.maxLines ?? 1) === 1) {
        // Une seule ligne : on réduit la police jusqu'à ce que le texte tienne.
        let size = l.size;
        ctx.font = font(size);
        while (ctx.measureText(l.text).width > maxW && size > 10) ctx.font = font((size *= 0.95));
        return [{ ...l, size }];
      }
      ctx.font = font(l.size);
      return wrap(ctx, l.text, maxW)
        .slice(0, l.maxLines)
        .map((text) => ({ ...l, text }));
    });
    const total = lines.reduce((s, l) => s + l.size * 1.3, 0);
    let y = (o.height - total) / 2;
    const x = o.align === 'left' ? o.width * 0.07 : o.width / 2;
    for (const l of lines) {
      ctx.font = `${l.weight ?? 400} ${l.size}px ${FONT}`;
      ctx.fillStyle = l.color ?? o.fg;
      ctx.fillText(l.text, x, y);
      y += l.size * 1.3;
    }
    return toTexture(c);
  });
}

/** Plan du musée affiché dans le hall d'entrée, dessiné depuis les données. */
export function mapTexture(rooms: Room[]): THREE.Texture {
  return cached(`map:${rooms.map((r) => r.id).join()}`, () => {
    const [c, ctx] = canvas(1024, 768);
    ctx.fillStyle = '#f7f3ea';
    ctx.fillRect(0, 0, 1024, 768);
    const all = rooms.map(bounds);
    const minX = Math.min(...all.map((b) => b.minX));
    const maxX = Math.max(...all.map((b) => b.maxX));
    const minZ = Math.min(...all.map((b) => b.minZ));
    const maxZ = Math.max(...all.map((b) => b.maxZ));
    const s = Math.min(900 / (maxX - minX), 620 / (maxZ - minZ));
    const ox = (1024 - (maxX - minX) * s) / 2;
    const oz = 110 + (620 - (maxZ - minZ) * s) / 2;
    ctx.fillStyle = '#1d1d1d';
    ctx.font = `700 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Plan du musée', 512, 60);
    rooms.forEach((r, i) => {
      const b = all[i]!;
      const x = ox + (b.minX - minX) * s;
      const y = oz + (b.minZ - minZ) * s;
      ctx.fillStyle = r.accentColor;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x + 3, y + 3, r.size.w * s - 6, r.size.d * s - 6);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${r.size.w * s > 220 ? 22 : 17}px ${FONT}`;
      wrap(ctx, r.name, r.size.w * s - 16).forEach((l, k) =>
        ctx.fillText(l, x + (r.size.w * s) / 2, y + (r.size.d * s) / 2 + k * 24),
      );
    });
    return toTexture(c);
  });
}
