import { useCallback, useEffect, useRef, useState } from 'react';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { StatusDot } from '@/components/StatusDot';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { api } from '@/lib/api';
import { useData } from '@/hooks/useData';
import type { LeisureStatus } from '@/types';
import { i18n } from '@/lib/i18n';

type LeisureMode = 'youtube' | 'social' | 'research' | 'on';

const MODE_META: { id: LeisureMode; label: string; icon: string; defaultMin: number }[] = [
  { id: 'youtube', label: 'YouTube', icon: 'YT', defaultMin: 30 },
  { id: 'social', label: 'Social', icon: 'CH', defaultMin: 15 },
  { id: 'research', label: 'Pesquisa', icon: 'RS', defaultMin: 15 },
  { id: 'on', label: 'Completo', icon: 'ALL', defaultMin: 30 },
];

const isLeisureMode = (v: string): v is LeisureMode =>
  v === 'youtube' || v === 'social' || v === 'research' || v === 'on';

function interp(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export interface LeisureAutoStart {
  mode: LeisureMode;
  ts: number;
}

interface LeisurePageProps {
  /** Solicitação vinda da bandeja/atalho (evento injetado pelo Rust via window.eval). */
  autoStart?: LeisureAutoStart | null;
}

export default function LeisurePage({ autoStart = null }: LeisurePageProps) {
  const [status, setStatus] = useState<LeisureStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // '' = ainda não definido pelo usuário → usa settings.leisure_minutes
  const [customMin, setCustomMin] = useState('');
  const [selected, setSelected] = useState<LeisureMode>('youtube');
  const [pending, setPending] = useState<{ mode: LeisureMode; minutes: number } | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const settings = useData(api.getSettings);

  const refresh = useCallback((): void => {
    api
      .getLeisureStatus()
      .then((s) => {
        setStatus(s);
        setStatusError(null);
      })
      .catch((e: unknown) => setStatusError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    refresh();
    pollRef.current = setInterval(refresh, 10_000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [refresh]);

  // Início efetivo (já confirmado ou vindo da bandeja — o item do menu é a
  // própria intenção explícita; não re-confirma).
  const doStart = useCallback((mode: LeisureMode, minutes: number): void => {
    setBusy(true);
    setActionError(null);
    api
      .startLeisureMode(mode, minutes)
      .then(() => refresh())
      .catch((e: unknown) => setActionError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  }, [refresh]);

  const start = (mode: LeisureMode, minutes: number): void => {
    // window.confirm NÃO funciona no wry/WebKitGTK (sem handler de script-dialog:
    // retorna false silenciosamente — os botões estavam mortos). Diálogo in-app.
    setPending({ mode, minutes });
  };

  // auto-start da bandeja/atalho global
  const autoStartTs = autoStart?.ts ?? 0;
  const doStartRef = useRef(doStart);
  doStartRef.current = doStart;
  useEffect(() => {
    if (autoStartTs > 0 && autoStart) {
      const meta = MODE_META.find((m) => m.id === autoStart.mode);
      if (meta) doStartRef.current(autoStart.mode, meta.defaultMin);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartTs]);

  const stop = (): void => {
    setBusy(true);
    setActionError(null);
    api
      .stopLeisureMode()
      .then(() => refresh())
      .catch((e: unknown) => setActionError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  const settingsMin = settings.data?.leisure_minutes ?? 15;
  const parsedCustom = customMin === '' ? settingsMin : Number.parseInt(customMin, 10);
  const customValid = Number.isInteger(parsedCustom) && parsedCustom >= 1 && parsedCustom <= 480;
  const activeMode = status?.mode && isLeisureMode(status.mode) ? status.mode : null;

  const pendingLabel = pending ? MODE_META.find((m) => m.id === pending.mode)?.label ?? pending.mode : '';

  return (
    <div className="page-shell mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-[length:var(--text-2xl)] font-semibold text-[rgb(var(--color-fg-primary))] tracking-tight">
          {i18n.leisureTitle}
        </h1>
        <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
          {i18n.leisureDescription}
        </p>
      </header>

      {/* status atual */}
      {statusError ? (
        <ErrorState message={statusError} onRetry={refresh} />
      ) : status === null ? (
        <Loading />
      ) : (
        <Card>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <StatusDot
                status={status.active ? 'running' : 'idle'}
                customLabel={status.active ? i18n.leisureStatusActive : i18n.leisureStatusInactive}
              />
              {status.active && activeMode && (
                <span className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-primary))]">
                  · {MODE_META.find((m) => m.id === activeMode)?.label ?? status.mode}
                  {status.remaining_min !== null && (
                    <> · {i18n.leisureRemaining}: {status.remaining_min} min</>
                  )}
                </span>
              )}
            </div>
            {status.active && (
              <Button variant="danger" disabled={busy} onClick={stop}>
                {i18n.leisureStop}
              </Button>
            )}
          </div>
        </Card>
      )}

      {actionError && <ErrorState message={actionError} />}

      {/* modos — o ativo no script fica destacado, não apenas o selecionado na UI */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {MODE_META.map((m) => (
          <Card
            key={m.id}
            variant={activeMode === m.id ? 'elevated' : 'bordered'}
            className={selected === m.id ? 'ring-2 ring-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary-subtle))]' : ''}
          >
            <button
              type="button"
              onClick={() => setSelected(m.id)}
              className="flex w-full flex-col items-center gap-1 py-3"
              aria-pressed={selected === m.id}
            >
              <span aria-hidden="true" className="flex h-9 min-w-9 items-center justify-center rounded-[var(--radius-sm)] border border-[rgb(var(--color-border-strong))] px-1 text-[length:var(--text-xs)] font-bold tracking-wide text-[rgb(var(--color-primary))]">
                {m.icon}
              </span>
              <span className="text-[length:var(--text-sm)] font-medium text-[rgb(var(--color-fg-primary))]">
                {m.label}
              </span>
              <span className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                {activeMode === m.id ? 'Em andamento' : selected === m.id ? 'Selecionado' : 'Selecionar'}
              </span>
            </button>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[length:var(--text-sm)]">
            {i18n.leisureDuration}
            <input
              type="number"
              min={1}
              max={480}
              value={customMin}
              placeholder={String(settingsMin)}
              onChange={(e) => setCustomMin(e.target.value)}
              aria-invalid={!customValid}
              className={`w-20 rounded-md border bg-[rgb(var(--color-bg-primary))] px-2 py-1 text-[length:var(--text-sm)] outline-none focus:border-[rgb(var(--color-primary))] focus:ring-2 focus:ring-[rgb(var(--color-primary))]/20 ${
                customValid ? 'border-[rgb(var(--color-border))]' : 'border-[rgb(var(--color-danger))]'
              }`}
            />
          </label>
          <Button
            variant="primary"
            disabled={busy || !customValid}
            onClick={() => {
              if (customValid) start(selected, parsedCustom);
            }}
          >
            {busy ? 'Iniciando…' : `${i18n.leisureStart} (${MODE_META.find((m) => m.id === selected)?.label ?? selected})`}
          </Button>
          {!customValid && (
            <span className="text-[length:var(--text-xs)] text-[rgb(var(--color-danger))]">
              Duração deve ficar entre 1 e 480 minutos.
            </span>
          )}
        </div>
        <p className="mt-2 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
          Duração vazia usa {settingsMin} min dos Ajustes. O estado acima é confirmado pelo script de lazer.
        </p>
      </Card>

      <ConfirmDialog
        open={pending !== null}
        title="Iniciar modo lazer"
        message={pending ? interp(i18n.leisureConfirm, { mode: pendingLabel, duration: pending.minutes }) : ''}
        confirmLabel={i18n.leisureStart}
        busy={busy}
        onConfirm={() => {
          if (pending) doStart(pending.mode, pending.minutes);
          setPending(null);
        }}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
