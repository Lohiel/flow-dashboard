export type Status = 'idle' | 'running' | 'paused' | 'done' | 'error' | 'warning';

const STATUS_CONFIG: Record<Status, { dot: string; label: string; bg: string; border: string }> = {
  idle: {
    dot: 'bg-[rgb(var(--color-fg-muted))]',
    label: 'Parado',
    bg: 'bg-[rgb(var(--color-bg-tertiary))]',
    border: 'border-[rgb(var(--color-border))]',
  },
  running: {
    dot: 'bg-[rgb(var(--color-success))]',
    label: 'Rodando',
    bg: 'bg-[rgb(var(--color-success-subtle))]',
    border: 'border-[rgb(var(--color-success))]/30',
  },
  paused: {
    dot: 'bg-[rgb(var(--color-warning))]',
    label: 'Pausado',
    bg: 'bg-[rgb(var(--color-warning-subtle))]',
    border: 'border-[rgb(var(--color-warning))]/30',
  },
  done: {
    dot: 'bg-[rgb(var(--color-info))]',
    label: 'Concluído',
    bg: 'bg-[rgb(var(--color-info-subtle))]',
    border: 'border-[rgb(var(--color-info))]/30',
  },
  error: {
    dot: 'bg-[rgb(var(--color-danger))]',
    label: 'Erro',
    bg: 'bg-[rgb(var(--color-danger-subtle))]',
    border: 'border-[rgb(var(--color-danger))]/30',
  },
  warning: {
    dot: 'bg-[rgb(var(--color-warning))]',
    label: 'Atenção',
    bg: 'bg-[rgb(var(--color-warning-subtle))]',
    border: 'border-[rgb(var(--color-warning))]/30',
  },
};

interface StatusDotProps {
  status: Status;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
  customLabel?: string;
  pulse?: boolean;
}

export function StatusDot({
  status,
  size = 'md',
  showLabel = true,
  className = '',
  customLabel,
  pulse = false,
}: StatusDotProps) {
  const config = STATUS_CONFIG[status];
  const sizes = {
    sm: 'text-[length:var(--text-xs)] px-2 py-1 gap-1.5',
    md: 'text-[length:var(--text-sm)] px-2.5 py-1 gap-2',
    lg: 'text-[length:var(--text-base)] px-3 py-1.5 gap-2.5',
  };

  return (
    <span
      className={`
        inline-flex shrink-0 whitespace-nowrap items-center font-medium rounded-[var(--radius-sm)] border
        ${config.bg} ${config.border} ${sizes[size]} ${className}
      `}
      aria-live={status === 'running' || status === 'error' ? 'polite' : 'off'}
    >
      <span
        className={`
          h-1.5 w-1.5 rounded-full shrink-0 transition-colors duration-200
          ${config.dot} ${pulse ? 'animate-pulse' : ''}
        `}
        aria-hidden="true"
      />
      {showLabel && <span>{customLabel || config.label}</span>}
    </span>
  );
}
