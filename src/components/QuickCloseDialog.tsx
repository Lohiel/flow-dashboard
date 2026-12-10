import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/Button';
import type { Session } from '@/types';

interface QuickCloseDialogProps {
  open: boolean;
  session: Session | null;
  busy?: boolean;
  error?: string | null;
  onSave: (resultado: string | null, proximoPasso: string | null, foco: number | null, flow: number | null, distracoes: number | null) => void;
  onClose: () => void;
}

const NOTAS = [1, 2, 3, 4, 5] as const;

export function QuickCloseDialog({ open, session, busy = false, error = null, onSave, onClose }: QuickCloseDialogProps) {
  const [foco, setFoco] = useState<number | null>(null);
  const [flow, setFlow] = useState<number | null>(null);
  const [distracoes, setDistracoes] = useState('');
  const [resultado, setResultado] = useState('');
  const [proximo, setProximo] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setFoco(null);
    setFlow(null);
    setDistracoes('');
    setResultado('');
    setProximo('');
    setDetailsOpen(false);
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [open, session?.id]);

  if (!open || !session) return null;

  function save(): void {
    const d = distracoes.trim();
    const p = proximo.trim();
    onSave(
      resultado.trim() || null,
      p === '' ? null : p,
      foco,
      flow,
      d === '' ? null : Math.max(0, Math.min(999, Number(d) || 0)),
    );
  }

  function RatingRow({ label, value, onSelect }: { label: string; value: number | null; onSelect: (v: number) => void }) {
    return (
      <div className="flex items-center justify-between gap-2">
        <label className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))] shrink-0 w-24">{label}</label>
        <div className="flex gap-1.5 flex-1">
          {NOTAS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onSelect(n)}
              aria-pressed={value === n}
              aria-label={`${label}: ${n}`}
              className={`
                h-8 w-8 rounded-md border text-sm font-semibold outline-none
                transition-all duration-150
                ${value === n
                  ? 'border-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary-subtle))] text-[rgb(var(--color-primary))]'
                  : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] text-[rgb(var(--color-fg-secondary))] hover:border-[rgb(var(--color-primary))] hover:text-[rgb(var(--color-primary))]'}
              `}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preparar próxima sessão"
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[rgb(var(--color-overlay))] p-4 animate-in fade-in-200"
      onKeyDown={(e) => {
        if (busy) return;
        if (e.key === 'Escape') { e.preventDefault(); onClose(); }
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); save(); }
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-secondary))] p-5 shadow-xl animate-in zoom-in-95 fade-in-200 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[length:var(--text-lg)] font-semibold text-[rgb(var(--color-fg-primary))]">Deixe uma pista para voltar</h2>
        <p className="mt-1 truncate text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]" title={session.alvo ?? ''}>
          {session.alvo ?? session.trilha} · {session.trilha}
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[length:var(--text-sm)]">
            Onde você parou? <span className="text-[rgb(var(--color-fg-secondary))]">Opcional</span>
            <input ref={inputRef} type="text" value={resultado} onChange={(e) => setResultado(e.target.value)} maxLength={500} placeholder="Ex.: formulário pronto; falta validar e-mail" className="w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-3 py-2 outline-none focus:border-[rgb(var(--color-primary))]" />
          </label>
          <label className="flex flex-col gap-1.5 text-[length:var(--text-sm)]">
            Qual é a menor próxima ação? <span className="text-[rgb(var(--color-fg-secondary))]">Opcional</span>
            <input type="text" value={proximo} onChange={(e) => setProximo(e.target.value)} maxLength={500} placeholder="Ex.: testar um e-mail inválido" className="w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-3 py-2 outline-none focus:border-[rgb(var(--color-primary))]" />
          </label>
          <button type="button" className="self-start text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))] hover:text-[rgb(var(--color-fg-primary))]" onClick={() => setDetailsOpen((open) => !open)} aria-expanded={detailsOpen} aria-controls="close-details">{detailsOpen ? 'Ocultar avaliação' : 'Avaliar foco (opcional)'}</button>
          {detailsOpen && <div id="close-details" className="flex flex-col gap-3">
          <RatingRow label="Foco" value={foco} onSelect={setFoco} />
          <RatingRow label="Flow" value={flow} onSelect={setFlow} />
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="qc-dist" className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))] shrink-0 w-24">
              Distrações
            </label>
            <input
              id="qc-dist"
              type="number"
              min={0}
              max={999}
              value={distracoes}
              onChange={(e) => setDistracoes(e.target.value)}
              className="w-20 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-2 py-1.5 text-[length:var(--text-sm)] tabular-nums outline-none focus:border-[rgb(var(--color-primary))] focus:ring-2 focus:ring-[rgb(var(--color-primary))]/20"
            />
          </div>
          </div>}
        </div>

        <p className="mt-3 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-muted))]">
          Enter salva · Esc pula · Você pode deixar os campos vazios
        </p>
        {error && <p className="mt-2 text-[length:var(--text-sm)] text-[rgb(var(--color-danger))]" role="alert">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy} size="md">
            Agora não
          </Button>
          <Button variant="primary" onClick={save} disabled={busy} size="md">
            Guardar para a próxima
          </Button>
        </div>
      </div>
    </div>
  );
}
