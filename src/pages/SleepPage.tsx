import { useState } from 'react';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { StatusDot } from '@/components/StatusDot';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { api } from '@/lib/api';
import { useData } from '@/hooks/useData';
import { i18n } from '@/lib/i18n';
import { formatCountdown, inferSleepStatus, parseSleepStatus } from '@/lib/sleep';

export default function SleepPage() {
  const { data, loading, error, refetch } = useData(api.getSleepManagerStatus, 15_000);
  const [hhmm, setHhmm] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [confirmEnable, setConfirmEnable] = useState(false);

  const hhmmValid = /^([01]?\d|2[0-3]):[0-5]\d$/.test(hhmm);
  const info = parseSleepStatus(data ?? '');

  const act = (fn: () => Promise<string>): void => {
    setBusy(true);
    setActionErr(null);
    setActionMsg(null);
    fn()
      .then((out) => {
        setActionMsg(out.trim() || 'Feito.');
        refetch();
      })
      .catch((e: unknown) => setActionErr(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <div className="page-shell mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-[length:var(--text-2xl)] font-semibold text-[rgb(var(--color-fg-primary))] tracking-tight">
          {i18n.sleepTitle}
        </h1>
        <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
          {i18n.sleepDescription}
        </p>
      </header>

      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : loading ? (
        <Loading />
      ) : (
        <Card title={i18n.sleepStatus}>
          {/* Estado lido do systemd (linha do bedtime.timer) — não de substrings
              "ativo/inativo" dos serviços oneshot, que ficam inactive até rodando. */}
          <div className="flex flex-wrap items-center gap-3">
            <StatusDot
              status={
                inferSleepStatus(data) === 'ok'
                  ? 'running'
                  : inferSleepStatus(data) === 'warn'
                  ? 'warning'
                  : inferSleepStatus(data) === 'error'
                  ? 'error'
                  : 'idle'
              }
            />
            {info.enabled && info.nextShutdown && (
              <span className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-primary))]">
                · {i18n.sleepNextShutdown}: <strong>{info.nextShutdown.label}</strong>{' '}
                <span className="text-[rgb(var(--color-fg-secondary))]">
                  ({formatCountdown(info.nextShutdown.at)})
                </span>
              </span>
            )}
            {!info.enabled && (
              <span className="text-[length:var(--text-sm)] text-[rgb(var(--color-warning))]">
                {i18n.sleepDisabledHint}
              </span>
            )}
          </div>
          <details className="mt-4 border-t border-[rgb(var(--color-border))] pt-3">
            <summary className="cursor-pointer text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">Detalhes técnicos do serviço</summary>
            <pre className="mt-3 max-h-48 overflow-auto rounded-md bg-[rgb(var(--color-bg-primary))] p-3 font-mono text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
              {data ?? ''}
            </pre>
          </details>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy || info.enabled} onClick={() => setConfirmEnable(true)}>
              {i18n.sleepEnable}
            </Button>
            <Button variant="danger" disabled={busy || !info.enabled} onClick={() => act(api.sleepManagerDisable)}>
              {i18n.sleepDisable}
            </Button>
          </div>
        </Card>
      )}

      <Card title={i18n.sleepBedtime}>
        <p className="mb-2 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
          {i18n.sleepBedtimeAppHint}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            placeholder={i18n.sleepBedtimePlaceholder}
            value={hhmm}
            onChange={(e) => setHhmm(e.target.value)}
            aria-label={i18n.sleepBedtime}
            aria-invalid={!hhmmValid && hhmm.length > 0}
            className={`w-24 rounded-md border bg-[rgb(var(--color-bg-primary))] px-2 py-1.5 text-[length:var(--text-sm)] outline-none focus:border-[rgb(var(--color-primary))] focus:ring-2 focus:ring-[rgb(var(--color-primary))]/20 ${
              hhmm.length === 0 || hhmmValid ? 'border-[rgb(var(--color-border))]' : 'border-[rgb(var(--color-danger))]'
            }`}
          />
          <Button
            variant="secondary"
            disabled={busy || !hhmmValid}
            onClick={() => {
              if (hhmmValid) act(() => api.sleepManagerMoveBedtime(hhmm));
            }}
          >
            {i18n.sleepMoveBedtime}
          </Button>
          {!hhmmValid && hhmm.length > 0 && (
            <span className="text-[length:var(--text-xs)] text-[rgb(var(--color-danger))]">
              {i18n.sleepBedtimeInvalid}
            </span>
          )}
        </div>
      </Card>

      {actionMsg && (
        <p className="text-[length:var(--text-sm)] text-[rgb(var(--color-success))]" role="status">
          {actionMsg}
        </p>
      )}
      {actionErr && <ErrorState message={actionErr} />}

      <ConfirmDialog
        open={confirmEnable}
        title={i18n.sleepEnable}
        message="Ativar o gerenciador de sono? O computador será encerrado automaticamente no horário configurado nos timers."
        confirmLabel={i18n.sleepEnable}
        busy={busy}
        onConfirm={() => {
          setConfirmEnable(false);
          act(api.sleepManagerEnable);
        }}
        onCancel={() => setConfirmEnable(false)}
      />
    </div>
  );
}
