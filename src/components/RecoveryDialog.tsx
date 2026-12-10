import { useEffect } from 'react';
import { Button } from '@/components/Button';
import { fmtDur } from '@/lib/tracker';
import type { Session } from '@/types';

interface RecoveryDialogProps {
  open: boolean;
  session: Session | null;
  busy?: boolean;
  onKeep: () => void;
  onAdjust: () => void;
  onDiscard: () => void;
}

export function RecoveryDialog({ open, session, busy = false, onKeep, onAdjust, onDiscard }: RecoveryDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (busy) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onKeep();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onKeep]);

  if (!open || !session) return null;

  const inicio = new Date(session.started_at);
  const hora = Number.isNaN(inicio.getTime())
    ? '—'
    : inicio.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const ativa = fmtDur(Math.floor((Date.now() - inicio.getTime()) / 1000));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sessão longa detectada"
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[rgb(var(--color-overlay))] p-4 animate-in fade-in-200"
    >
      <div
        className="w-full max-w-md rounded-xl border border-[rgb(var(--color-warning))]/30 bg-[rgb(var(--color-bg-secondary))] p-5 shadow-xl animate-in zoom-in-95 fade-in-200 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2.5">
          <svg
            aria-hidden="true"
            className="mt-0.5 shrink-0 h-5 w-5 text-[rgb(var(--color-warning))]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <div>
            <h2 className="text-[length:var(--text-lg)] font-semibold text-[rgb(var(--color-fg-primary))]">Sessão longa detectada</h2>
            <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
              <span className="font-medium">\"{session.alvo ?? session.trilha}\"</span> · {session.trilha}
              <br />
              <span className="text-[rgb(var(--color-fg-muted))]">ativa desde {hora} ({ativa})</span>
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="danger" onClick={onDiscard} disabled={busy} size="md">
            Descartar
          </Button>
          <Button variant="secondary" onClick={onAdjust} disabled={busy} size="md">
            Encerrar agora
          </Button>
          <Button variant="primary" onClick={onKeep} disabled={busy} size="md">
            Continuar
          </Button>
        </div>
      </div>
    </div>
  );
}