import { useEffect, type ReactNode } from 'react';

const ESCAPE_KEY = 'Escape';

interface DialogProps {
  title: string;
  onClose(): void;
  children: ReactNode;
}

/** Centered card over a dimmed screen. Tapping outside or pressing Escape closes it. */
export function Dialog({ title, onClose, children }: DialogProps) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => event.key === ESCAPE_KEY && onClose();
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div className="dialog-overlay" onClick={onClose}>
      <div
        className="dialog-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="dialog-title">{title}</h2>
        {children}
        <button type="button" className="link-button dialog-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
