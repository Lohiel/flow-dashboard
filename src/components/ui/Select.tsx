import { type ReactNode } from 'react';

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel: string;
  className?: string;
  children: ReactNode;
  placeholder?: string;
}

export default function Select({
  value,
  onChange,
  disabled = false,
  ariaLabel,
  className = '',
  children,
  placeholder,
}: SelectProps) {
  return (
    <span className={`relative inline-block ${className}`}>
      <select
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        className={`
          w-full cursor-pointer appearance-none rounded-md
          bg-[rgb(var(--color-bg-primary))] text-[rgb(var(--color-fg-primary))]
          border outline-none transition-all duration-180
          py-2 pl-3 pr-9 text-[length:var(--text-sm)]
          ${disabled
            ? 'cursor-not-allowed opacity-50 bg-[rgb(var(--color-bg-tertiary))] border-[rgb(var(--color-border))]'
            : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--color-border-strong))] focus:border-[rgb(var(--color-primary))] focus:ring-2 focus:ring-[rgb(var(--color-primary))]/20'}
          disabled:cursor-not-allowed
        `}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--color-fg-muted))]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 6l4 4 4-4" />
      </svg>
    </span>
  );
}