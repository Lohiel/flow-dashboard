import { useEffect } from 'react';
import { Button } from '@/components/Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  variant?: 'primary' | 'danger' | 'success';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  busy = false,
  variant = 'primary',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const variantClasses = {
    primary: 'border-[rgb(var(--color-primary))]/30',
    danger: 'border-[rgb(var(--color-danger))]/30',
    success: 'border-[rgb(var(--color-success))]/30',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[rgb(var(--color-overlay))] p-4 animate-in fade-in-200"
      onClick={busy ? undefined : onCancel}
    >
      <div
        className={`
          w-full max-w-md rounded-xl border bg-[rgb(var(--color-bg-secondary))]
          shadow-xl p-5 animate-in zoom-in-95 fade-in-200 duration-200
          ${variantClasses[variant]}
        `}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[length:var(--text-lg)] font-semibold text-[rgb(var(--color-fg-primary))]">{title}</h2>
        <p className="mt-2 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy} size="md">
            {cancelLabel}
          </Button>
          <Button variant={variant} onClick={onConfirm} disabled={busy} size="md" loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}