import { useEffect, useState } from 'react';
import type * as THREE from 'three';
import type { Exhibit } from '@musee/shared';
import { loadImageTexture } from '../../lib/textures';

/**
 * Texture réelle de l'œuvre, chargée paresseusement : seulement quand `enabled`
 * (salle courante ou voisine). Une fois chargée, elle reste en cache.
 * Renvoie `null` tant que l'image n'est pas disponible.
 */
export function useExhibitTexture(e: Exhibit, enabled: boolean): THREE.Texture | null {
  const url = e.thumbnailUrl ?? e.imageUrl;
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url || !enabled || tex) return;
    let alive = true;
    loadImageTexture(url)
      .then((t) => alive && setTex(t))
      .catch(() => undefined); // image indisponible : le carton titre/année reste affiché
    return () => {
      alive = false;
    };
  }, [url, enabled, tex]);
  return tex;
}
