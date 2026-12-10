interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Erro',
  message,
  onRetry,
  retryLabel = 'Tentar novamente',
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={`
        flex flex-col items-start gap-3
        rounded-lg border border-[rgb(var(--color-danger))]/30
        bg-[rgb(var(--color-danger-subtle))] p-4
        ${className}
      `}
    >
      <div className="flex items-start gap-2.5">
        <svg
          aria-hidden="true"
          className="mt-0.5 shrink-0 h-5 w-5 text-[rgb(var(--color-danger))]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <div>
          <p className="text-[length:var(--text-sm)] font-semibold text-[rgb(var(--color-danger))]">{title}</p>
          <p className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-primary))]">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 rounded-md bg-[rgb(var(--color-bg-tertiary))] px-3 py-1.5 text-[length:var(--text-sm)] font-medium text-[rgb(var(--color-fg-primary))] hover:bg-[rgb(var(--color-border))] transition-colors duration-180 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-danger))]"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}