import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  position?: 'right' | 'left' | 'bottom';
  size?: 'sm' | 'md' | 'lg' | 'full';
  className?: string;
  showCloseButton?: boolean;
}

const POSITIONS: Record<'right' | 'left' | 'bottom', string> = {
  right: 'right-0 top-0 h-full',
  left: 'left-0 top-0 h-full',
  bottom: 'left-0 right-0 bottom-0',
};

const SIZES: Record<'sm' | 'md' | 'lg' | 'full', string> = {
  sm: 'w-72 max-w-[90vw]',
  md: 'w-96 max-w-[90vw]',
  lg: 'w-[32rem] max-w-[90vw]',
  full: 'w-full max-w-[90vw]',
};

export function Drawer({
  open,
  onClose,
  title,
  children,
  position = 'right',
  size = 'md',
  className = '',
  showCloseButton = true,
}: DrawerProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (open) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  const isVertical = position !== 'bottom';

  return createPortal(
    <div className="fixed inset-0 z-[var(--z-modal)] flex" role="dialog" aria-modal="true" aria-labelledby={title ? 'drawer-title' : undefined}>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[rgb(var(--color-overlay))] animate-in fade-in-200"
        onClick={onClose}
        aria-hidden="true"
      />
      {/* Drawer panel */}
      <div
        className={`
          fixed z-10 flex flex-col bg-[rgb(var(--color-bg-secondary))]
          border-[rgb(var(--color-border))] border-x-0
          ${isVertical ? 'border-y' : 'border-t'}
          shadow-xl animate-in slide-in-from-right-full duration-200
          ${POSITIONS[position]} ${SIZES[size]} ${className}
        `}
        style={{ borderLeftWidth: position === 'right' ? '1px' : position === 'left' ? '1px' : '0', borderRightWidth: position === 'right' ? '1px' : position === 'left' ? '1px' : '0' }}
      >
        {(title || showCloseButton) && (
          <header className="flex items-center justify-between p-4 border-b border-[rgb(var(--color-border))] shrink-0">
            {title && (
              <h2 id="drawer-title" className="text-[length:var(--text-lg)] font-semibold text-[rgb(var(--color-fg-primary))]">
                {title}
              </h2>
            )}
            {showCloseButton && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-md text-[rgb(var(--color-fg-secondary))] hover:bg-[rgb(var(--color-bg-tertiary))] hover:text-[rgb(var(--color-fg-primary))] transition-colors duration-180 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-focus))]"
                aria-label="Fechar"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            )}
          </header>
        )}
        <div className="flex-1 overflow-auto p-4">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}