interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
  label?: string;
  description?: string;
}

export default function Toggle({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  label,
  description,
}: ToggleProps) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        aria-disabled={disabled}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`
          relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 transition-all duration-180
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-focus))] focus-visible:ring-offset-2 focus-visible:ring-offset-[rgb(var(--color-bg-primary))]
          disabled:cursor-not-allowed disabled:opacity-50
          ${checked
            ? 'border-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary))]'
            : 'border-[rgb(var(--color-border-strong))] bg-[rgb(var(--color-bg-tertiary))]'}
        `}
      >
        <span
          aria-hidden="true"
          className={`
            inline-block h-3.5 w-3.5 transform rounded-full shadow-sm transition-transform duration-180
            ${checked ? 'translate-x-4 bg-[rgb(var(--color-bg-primary))]' : 'translate-x-[2px] bg-[rgb(var(--color-fg-secondary))]'}
          `}
        />
      </button>
      {(label || description) && (
        <div className="pt-0.5 min-w-0">
          {label && (
            <span className="block text-[length:var(--text-sm)] font-medium text-[rgb(var(--color-fg-primary))]">
              {label}
            </span>
          )}
          {description && (
            <span className="block text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))] truncate">
              {description}
            </span>
          )}
        </div>
      )}
    </label>
  );
}