import type { ReactNode } from 'react';

interface ProgressRingProps {
  /** Progress value 0-1 */
  value: number;
  /** Ring size in pixels */
  size?: number;
  /** Stroke width in pixels */
  strokeWidth?: number;
  /** Color variant */
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
  /** Show value as text in center */
  showValue?: boolean;
  /** Custom label for accessibility */
  ariaLabel?: string;
  /** Additional className */
  className?: string;
  /** Children rendered in center (when showValue=false) */
  children?: ReactNode;
}

export function ProgressRing({
  value,
  size = 64,
  strokeWidth = 4,
  variant = 'primary',
  showValue = true,
  ariaLabel,
  className = '',
  children,
}: ProgressRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedValue = Math.max(0, Math.min(1, value));
  const dashOffset = circumference * (1 - clampedValue);

  const variantColors: Record<typeof variant, { stroke: string; text: string }> = {
    primary: { stroke: 'rgb(var(--color-primary))', text: 'rgb(var(--color-primary))' },
    success: { stroke: 'rgb(var(--color-success))', text: 'rgb(var(--color-success))' },
    warning: { stroke: 'rgb(var(--color-warning))', text: 'rgb(var(--color-warning))' },
    danger: { stroke: 'rgb(var(--color-danger))', text: 'rgb(var(--color-danger))' },
    info: { stroke: 'rgb(var(--color-info))', text: 'rgb(var(--color-info))' },
  };

  const colors = variantColors[variant];

  return (
    <div
      className={`inline-flex items-center justify-center ${className}`}
      role="img"
      aria-label={ariaLabel || `Progress: ${Math.round(clampedValue * 100)}%`}
    >
      <svg width={size} height={size} className="transform -rotate-90" viewBox={`0 0 ${size} ${size}`}>
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgb(var(--color-border))"
          strokeWidth={strokeWidth}
        />
        {/* Progress */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={colors.stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
          style={{ strokeDashoffset: dashOffset }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {showValue ? (
          <span className="text-[length:var(--text-sm)] font-semibold tabular-nums" style={{ color: colors.text }}>
            {Math.round(clampedValue * 100)}%
          </span>
        ) : children ? (
          <span>{children}</span>
        ) : null}
      </div>
    </div>
  );
}
