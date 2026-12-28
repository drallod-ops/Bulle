import { useRef } from 'react';

const CHAMP = 'input, textarea, select';
const ACTIF = `button, a, label, summary, ${CHAMP}`;

/**
 * Comme dans une story : une tape à gauche revient, une tape à droite avance (glisser marche aussi).
 * Les boutons et les champs gardent leur rôle, et la première tape hors d'un champ ferme juste le clavier.
 */
export function useTape(prev?: () => void, next?: () => void) {
  const start = useRef<{ x: number; y: number; champ: boolean } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      const surChamp = !!(e.target as Element).closest(CHAMP);
      start.current = surChamp ? null : { x: e.clientX, y: e.clientY, champ: !!document.activeElement?.matches(CHAMP) };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      if (!s) return;
      const dx = e.changedTouches[0].clientX - s.x;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(e.changedTouches[0].clientY - s.y)) return;
      start.current = null;
      (dx < 0 ? next : prev)?.();
    },
    onClick: (e: React.MouseEvent) => {
      const s = start.current;
      start.current = null;
      if (!s || (e.target as Element).closest(ACTIF) || Math.abs(e.clientX - s.x) > 12) return;
      if (s.champ) { (document.activeElement as HTMLElement | null)?.blur(); return; }
      if (e.clientX < window.innerWidth * 0.38) prev?.();
      else if (e.clientX > window.innerWidth * 0.62) next?.();
    },
  };
}
