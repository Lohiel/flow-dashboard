import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { PageId } from '@/types';

const ICON_PATHS: Record<PageId, ReactNode> = {
  flow: (
    <path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />
  ),
  sessoes: (
    <>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </>
  ),
  leisure: (
    <>
      <path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z" />
      <path d="m6.2 5.3 3.1 3.9" />
      <path d="m12.4 3.4 3.1 4" />
      <path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
    </>
  ),
  triggers: (
    <>
      <path d="M3 3v16a2 2 0 0 0 2 2h16" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </>
  ),
  sleep: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />,
  settings: (
    <>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
};

function NavIcon({ page }: { page: PageId }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {ICON_PATHS[page]}
    </svg>
  );
}

const ITEMS: { id: PageId; label: string }[] = [
  { id: 'flow', label: 'Flow' },
  { id: 'sessoes', label: 'Sessões' },
  { id: 'leisure', label: 'Lazer' },
  { id: 'triggers', label: 'Relatórios' },
  { id: 'sleep', label: 'Sono' },
  { id: 'settings', label: 'Ajustes' },
];

interface SidebarProps {
  current: PageId;
  onSelect: (page: PageId) => void;
}

export function Sidebar({ current, onSelect }: SidebarProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const nav = (
    <nav
      aria-label="Navegação principal"
      className="flex h-full w-52 shrink-0 flex-col gap-1 border-r border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-secondary))] p-3 max-md:w-64"
    >
      <p className="px-3 pb-3 pt-4 text-[length:var(--text-xs)] font-medium tracking-[0.14em] text-[rgb(var(--color-fg-secondary))]">// NAVEGAÇÃO</p>
      {ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            onSelect(item.id);
            setOpen(false);
          }}
          aria-current={current === item.id ? 'page' : undefined}
          className={`
            flex items-center gap-3 rounded-[var(--radius-sm)] border-l-2 px-3 py-2.5 text-left text-[length:var(--text-sm)]
            transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-focus))]
            ${current === item.id
              ? 'border-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary-subtle))] text-[rgb(var(--color-primary))] font-semibold'
              : 'border-transparent text-[rgb(var(--color-fg-secondary))] hover:bg-[rgb(var(--color-bg-tertiary))] hover:text-[rgb(var(--color-fg-primary))]'}
          `}
        >
          <NavIcon page={item.id} />
          {item.label}
        </button>
      ))}
      <div className="mt-auto border-t border-[rgb(var(--color-border))] px-3 pb-2 pt-4 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
        <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[rgb(var(--color-success))]" aria-hidden="true" />
        DADOS LOCAIS
      </div>
    </nav>
  );

  return (
    <>
      <button
        type="button"
        aria-label="Abrir menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="fixed left-3 top-12 z-[var(--z-sticky)] rounded-md bg-[rgb(var(--color-bg-tertiary))] p-2 md:hidden text-[rgb(var(--color-fg-primary))] hover:bg-[rgb(var(--color-border))] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-focus))]"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="4" x2="20" y1="6" y2="6" />
          <line x1="4" x2="20" y1="12" y2="12" />
          <line x1="4" x2="20" y1="18" y2="18" />
        </svg>
      </button>
      {open && (
        <div role="presentation" className="fixed inset-0 z-[var(--z-overlay)] bg-[rgb(var(--color-overlay))] md:hidden animate-in fade-in-150" onClick={() => setOpen(false)} />
      )}
      <div
        className={`max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-[var(--z-modal)] max-md:shadow-xl max-md:transition-transform duration-200 md:static ${
          open ? 'max-md:translate-x-0' : 'max-md:-translate-x-full'
        }`}
      >
        {nav}
      </div>
    </>
  );
}
