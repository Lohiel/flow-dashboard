import { api } from '@/lib/api';

const btn = 'flex h-7 w-9 items-center justify-center rounded-[var(--radius-sm)] text-[rgb(var(--color-fg-secondary))] transition-colors hover:bg-[rgb(var(--color-bg-tertiary))] hover:text-[rgb(var(--color-fg-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-focus))]';

export function TitleBar() {
  const ignore = (): void => {
    /* erros de janela (ex.: Wayland) não devem quebrar a UI */
  };
  return (
    <header
      data-tauri-drag-region
      onDoubleClick={() => api.toggleFullscreen().catch(ignore)}
      className="flex h-11 shrink-0 select-none items-center justify-between border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-secondary))] px-4"
    >
      <div data-tauri-drag-region className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-6 w-7 items-center justify-center rounded-[var(--radius-sm)] border border-[rgb(var(--color-primary))] text-[length:var(--text-xs)] font-bold text-[rgb(var(--color-primary))]">&gt;_</span>
        <span className="text-[length:var(--text-sm)] font-semibold tracking-tight text-[rgb(var(--color-fg-primary))]">flow-dashboard</span>
        <span className="hidden border-l border-[rgb(var(--color-border))] pl-3 text-[length:var(--text-xs)] tracking-[0.12em] text-[rgb(var(--color-fg-secondary))] sm:inline">LOCAL WORKSPACE</span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Minimizar janela"
          data-tauri-drag-region="false"
          onClick={() => api.minimizeWindow().catch(ignore)}
          className={btn}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="Maximizar janela"
          data-tauri-drag-region="false"
          onClick={() => api.maximizeWindow().catch(ignore)}
          className={btn}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="Fechar janela"
          data-tauri-drag-region="false"
          onClick={() => api.closeWindow().catch(ignore)}
          className="flex h-7 w-9 items-center justify-center rounded-[var(--radius-sm)] text-[rgb(var(--color-fg-secondary))] transition-colors hover:bg-[rgb(var(--color-danger))] hover:text-[rgb(var(--color-bg-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-danger))]"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </header>
  );
}
