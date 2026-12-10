import type { ReactNode } from 'react';

interface CardProps {
  title?: ReactNode;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  variant?: 'default' | 'bordered' | 'elevated';
  onClick?: () => void;
}

export function Card({
  title,
  subtitle,
  children,
  className = '',
  variant = 'default',
  onClick,
}: CardProps) {
  const variants = {
    default: 'bg-[rgb(var(--color-bg-secondary))] border border-[rgb(var(--color-border))]',
    bordered: 'bg-[rgb(var(--color-bg-primary))] border border-[rgb(var(--color-border))]',
    elevated: 'bg-[rgb(var(--color-bg-secondary))] border border-[rgb(var(--color-border-strong))] border-l-2 border-l-[rgb(var(--color-primary))]',
  };

  const interactive = onClick
    ? 'cursor-pointer transition-colors hover:border-[rgb(var(--color-primary))]'
    : '';

  return (
    <section
      className={`flow-panel rounded-[var(--radius-lg)] p-5 ${variants[variant]} ${interactive} ${className}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); }} : undefined}
    >
      {(title || subtitle) && (
        <header className="mb-4">
          {title && (
            <h2 className="flex items-center gap-2 text-[length:var(--text-sm)] font-semibold text-[rgb(var(--color-fg-primary))] tracking-wide">
              <span aria-hidden="true" className="text-[rgb(var(--color-primary))]">›</span>
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
              {subtitle}
            </p>
          )}
        </header>
      )}
      <div>{children}</div>
    </section>
  );
}
