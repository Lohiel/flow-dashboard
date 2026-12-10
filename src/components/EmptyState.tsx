import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: ReactNode;
  message: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  message,
  hint,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`
        flex flex-col items-center justify-center gap-3
        rounded-[var(--radius-lg)] border border-dashed border-[rgb(var(--color-border))]
        p-8 text-center
        ${className}
      `}
    >
      {icon && (
        <span aria-hidden="true" className="flex h-9 min-w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[rgb(var(--color-border-strong))] px-2 text-[length:var(--text-sm)] font-semibold text-[rgb(var(--color-primary))]">
          {icon}
        </span>
      )}
      <p className="text-[length:var(--text-base)] text-[rgb(var(--color-fg-primary))] max-w-sm">
        {message}
      </p>
      {hint && (
        <p className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))] max-w-sm">
          {hint}
        </p>
      )}
      {action && (
        <div className="mt-2">{action}</div>
      )}
    </div>
  );
}
