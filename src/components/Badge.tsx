import type { ReactNode } from 'react';

type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'outline';
type BadgeSize = 'sm' | 'md';

const VARIANTS: Record<BadgeVariant, string> = {
  default: 'bg-[rgb(var(--color-bg-tertiary))] text-[rgb(var(--color-fg-secondary))] border border-[rgb(var(--color-border))]',
  primary: 'bg-[rgb(var(--color-primary-subtle))] text-[rgb(var(--color-primary))] border border-[rgb(var(--color-primary))]/20',
  success: 'bg-[rgb(var(--color-success-subtle))] text-[rgb(var(--color-success))] border border-[rgb(var(--color-success))]/20',
  warning: 'bg-[rgb(var(--color-warning-subtle))] text-[rgb(var(--color-warning))] border border-[rgb(var(--color-warning))]/20',
  danger: 'bg-[rgb(var(--color-danger-subtle))] text-[rgb(var(--color-danger))] border border-[rgb(var(--color-danger))]/20',
  info: 'bg-[rgb(var(--color-info-subtle))] text-[rgb(var(--color-info))] border border-[rgb(var(--color-info))]/20',
  outline: 'bg-transparent text-[rgb(var(--color-fg-secondary))] border border-[rgb(var(--color-border-strong))]',
};

const SIZES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[length:var(--text-xs)] gap-1',
  md: 'px-2.5 py-1 text-[length:var(--text-sm)] gap-1.5',
};

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  size?: BadgeSize;
  className?: string;
  icon?: ReactNode;
  dot?: boolean;
  dotColor?: string;
}

export function Badge({
  children,
  variant = 'default',
  size = 'md',
  className = '',
  icon,
  dot,
  dotColor,
}: BadgeProps) {
  return (
    <span
      className={`
        inline-flex items-center font-medium rounded-full border
        ${VARIANTS[variant]} ${SIZES[size]} ${className}
      `}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full shrink-0"
          style={{ backgroundColor: dotColor || 'currentColor' }}
          aria-hidden="true"
        />
      )}
      {icon && <span aria-hidden="true" className="flex-shrink-0">{icon}</span>}
      {children}
    </span>
  );
}