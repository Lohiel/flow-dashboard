interface LoadingProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  inline?: boolean;
  className?: string;
}

export function Loading({
  label = 'Carregando...',
  size = 'md',
  inline = false,
  className = '',
}: LoadingProps) {
  const sizes = {
    sm: 'h-4 w-4 border-1.5',
    md: 'h-5 w-5 border-2',
    lg: 'h-8 w-8 border-2',
  };

  const labelSizes = {
    sm: 'text-[length:var(--text-xs)]',
    md: 'text-[length:var(--text-sm)]',
    lg: 'text-[length:var(--text-base)]',
  };

  return (
    <div
      className={`
        flex items-center justify-center gap-2.5
        ${inline ? '' : 'p-8'}
        ${className}
      `}
      role="status"
      aria-live="polite"
    >
      <span
        aria-hidden="true"
        className={`
          animate-spin rounded-full border-current
          border-t-[rgb(var(--color-primary))]
          ${sizes[size]}
        `}
      />
      {label && (
        <span className={`${labelSizes[size]} text-[rgb(var(--color-fg-secondary))]`}>
          {label}
        </span>
      )}
    </div>
  );
}