import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
type Size = 'sm' | 'md' | 'lg';

const VARIANT_BASE = 'inline-flex items-center justify-center rounded-[var(--radius-sm)] border font-medium transition-colors duration-180 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const VARIANTS: Record<Variant, string> = {
  primary: `border-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary))] text-[rgb(var(--color-bg-primary))] hover:bg-[rgb(var(--color-primary-hover))] focus-visible:ring-[rgb(var(--color-primary))]`,
  secondary: `border-[rgb(var(--color-border-strong))] bg-[rgb(var(--color-bg-tertiary))] text-[rgb(var(--color-fg-primary))] hover:border-[rgb(var(--color-primary))] hover:bg-[rgb(var(--color-bg-secondary))] focus-visible:ring-[rgb(var(--color-primary))]`,
  ghost: `border-transparent text-[rgb(var(--color-fg-secondary))] hover:border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-bg-tertiary))] hover:text-[rgb(var(--color-fg-primary))] focus-visible:ring-[rgb(var(--color-primary))]`,
  danger: `border-[rgb(var(--color-danger))] bg-[rgb(var(--color-danger))] text-[rgb(var(--color-bg-primary))] hover:opacity-90 focus-visible:ring-[rgb(var(--color-danger))]`,
  success: `border-[rgb(var(--color-success))] bg-[rgb(var(--color-success))] text-[rgb(var(--color-bg-primary))] hover:opacity-90 focus-visible:ring-[rgb(var(--color-success))]`,
};

const SIZES: Record<Size, string> = {
  sm: 'px-2.5 py-1 text-xs gap-1.5 h-8',
  md: 'px-3.5 py-1.5 text-sm gap-2 h-9',
  lg: 'px-5 py-2 text-base gap-2.5 h-11',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type="button"
      {...rest}
      disabled={isDisabled}
      className={`${VARIANT_BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      aria-busy={loading}
      aria-disabled={isDisabled}
    >
      {loading && (
        <svg
          className="animate-spin h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}
      {children}
    </button>
  );
}
