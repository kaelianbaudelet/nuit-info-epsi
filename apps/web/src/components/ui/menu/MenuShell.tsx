import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  /** Titre affiché (et nom accessible du menu). */
  title: string;
  eyebrow?: string;
  /** Voile plus sombre (pause) ou léger (menu principal). */
  variant: 'main' | 'pause';
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Colonne de menu façon jeu vidéo, posée sur le rendu 3D du musée.
 * ↑ / ↓ déplacent le focus entre les éléments marqués `data-nav`.
 */
export function MenuShell({ title, eyebrow, variant, children, footer }: Props) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const items = [...(root.current?.querySelectorAll<HTMLElement>('[data-nav]:not(:disabled)') ?? [])];
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      items[i === -1 ? 0 : next]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div ref={root} className={`menu menu-${variant}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="menu-column">
        <header className="menu-header">
          {eyebrow && <p className="menu-eyebrow">{eyebrow}</p>}
          <h1 className="menu-title">{title}</h1>
          <div className="menu-rule" aria-hidden="true" />
        </header>
        <div className="menu-body">{children}</div>
        <footer className="menu-footer">
          {footer}
          <p className="menu-keys" aria-hidden="true">
            <kbd>↑</kbd>
            <kbd>↓</kbd> Naviguer <kbd>Entrée</kbd> Valider <kbd>Échap</kbd> Retour
          </p>
        </footer>
      </div>
    </div>
  );
}

export function MenuButton({
  children,
  onClick,
  primary,
  disabled,
  autoFocus,
}: {
  children: ReactNode;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <button
      type="button"
      data-nav
      className={`menu-btn${primary ? ' primary' : ''}`}
      onClick={onClick}
      disabled={disabled}
      autoFocus={autoFocus}
    >
      {children}
    </button>
  );
}

/** Échap dans un sous-écran : revient à l'écran précédent. */
export function useEscape(handler: () => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') ref.current();
    };
    // Délai : la touche Échap qui a ouvert le menu ne doit pas le refermer aussitôt.
    const t = setTimeout(() => window.addEventListener('keydown', onKey), 150);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}
