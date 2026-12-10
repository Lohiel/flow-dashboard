import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import { WeeklyReview } from '@/components/WeeklyReview';
import { api } from '@/lib/api';
import { events } from '@/lib/events';
import { useData } from '@/hooks/useData';
import { aggregate } from '@/lib/triggers-stats';
import { computeTimeReport } from '@/lib/reports';
import { fmtDur } from '@/lib/tracker';
import { i18n } from '@/lib/i18n';



const MODE_LABEL: Record<string, string> = {
  youtube: 'YouTube',
  social: 'Social',
  research: 'Research',
  on: 'Full',
};

/** Tooltip do gráfico diário: converte minutos do dataKey em "Xh Ymin". */
function minutesTooltip(min: number | string): string {
  const n = typeof min === 'number' ? min : Number(min);
  if (!Number.isFinite(n)) return '';
  const h = Math.floor(n / 60);
  const m = Math.round(n % 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min`;
}

export default function TriggersPage() {
  // ---- fonte 1: sessões de TEMPO DE TRABALHO (sessions.jsonl — modelo v1) ----
  // Janela fixa de 14 dias (montagem): fetcher memoizado evita refetch por render.
  const [range] = useState(() => ({
    inicio: new Date(Date.now() - 14 * 86_400_000).toISOString(),
    fim: new Date(Date.now() + 86_400_000).toISOString(),
  }));
  const sessionsFetcher = useCallback(
    () => api.listSessions(range.inicio, range.fim),
    [range.inicio, range.fim],
  );
  const time = useData(sessionsFetcher, 30_000);

  // ---- fonte 2: gatilhos de LAZER (triggers.log) — estatística separada ----
  const { data, loading, error, refetch } = useData(api.readTriggers, 10_000);
  const [reviewOut, setReviewOut] = useState<string | null>(null);
  const [reviewErr, setReviewErr] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  // watcher → refetch ao vivo (gatilhos mudam por fora via scripts)
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    events
      .onTriggersLogChanged(() => refetch())
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, [refetch]);

  const agg = useMemo(() => (data ? aggregate(data) : null), [data]);

  // relatório de tempo: os dois hooks rodam sempre (ordem estável de hooks)
  const timeReport = useMemo(() => {
    if (!time.data) return null;
    return computeTimeReport(time.data, Date.now());
    // recalcula a cada 30s junto com o polling do useData
  }, [time.data]);

  const runReview = (): void => {
    setReviewBusy(true);
    setReviewErr(null);
    api
      .runRevisarGatilhos(7)
      .then(setReviewOut)
      .catch((e: unknown) => setReviewErr(e instanceof Error ? e.message : String(e)))
      .finally(() => setReviewBusy(false));
  };

  const noDataAtAll =
    time.data !== null && time.data.length === 0 && data !== null && data.length === 0;

  return (
    <div className="page-shell mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-[length:var(--text-2xl)] font-semibold text-[rgb(var(--color-fg-primary))] tracking-tight">
          {i18n.reportsTitle}
        </h1>
        <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
          {i18n.reportsDescription}
        </p>
      </header>

      {time.data && <WeeklyReview sessions={time.data} />}

      {noDataAtAll && (
        <EmptyState
          icon="//"
          message="Nenhum dado registrado ainda"
          hint="Registros de trabalho aparecem ao usar o rastreador; sessões de leisure aparecem automaticamente."
        />
      )}

      {/* ============ TEMPO DE TRABALHO (rastreador — nunca misturado ao lazer) ============ */}
      <section aria-label={i18n.reportsTimeTitle}>
        <h2 className="mb-2 text-[length:var(--text-sm)] font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-secondary))]">
          {i18n.reportsTimeTitle}
        </h2>

        {time.loading && !time.data ? (
          <Loading />
        ) : time.error ? (
          <ErrorState message={time.error} onRetry={time.refetch} />
        ) : !timeReport || time.data?.length === 0 ? (
          <EmptyState icon="⏱" message={i18n.reportsTimeEmpty} hint={i18n.reportsTimeHint} />
        ) : (
          <div className="flex flex-col gap-3">
            {/* resumo */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Card>
                <p className="text-[length:var(--text-xl)] font-bold tabular-nums text-[rgb(var(--color-success))]">
                  {fmtDur(timeReport.todaySecs)}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.reportsToday}
                </p>
              </Card>
              <Card>
                <p className="text-[length:var(--text-2xl)] font-bold tabular-nums text-[rgb(var(--color-fg-primary))]">
                  {timeReport.todayCount}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.reportsTodaySessions}
                </p>
              </Card>
              <Card>
                <p className="text-[length:var(--text-xl)] font-bold tabular-nums text-[rgb(var(--color-fg-primary))]">
                  {fmtDur(timeReport.avgSessionSecs)}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.reportsAvgSession}
                </p>
              </Card>
              <Card>
                <p className="text-[length:var(--text-xl)] font-bold tabular-nums text-[rgb(var(--color-fg-primary))]">
                  {fmtDur(timeReport.weekSecs)}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.reportsWeek}
                </p>
              </Card>
            </div>

            {/* série diária */}
            <Card title={i18n.reportsDailyChart}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={timeReport.daily.map((d) => ({ ...d, min: d.secs / 60 }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" opacity={0.3} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'rgb(var(--color-fg-secondary))', fontSize: 12 }}
                    />
                    <YAxis
                      tick={{ fill: 'rgb(var(--color-fg-secondary))', fontSize: 12 }}
                      tickFormatter={(v: number) => minutesTooltip(v)}
                    />
                    <Tooltip
                      formatter={(v) => minutesTooltip(v as number)}
                      labelFormatter={(l) => String(l)}
                      contentStyle={{
                        background: 'rgb(var(--color-bg-primary))',
                        border: '1px solid rgb(var(--color-border))',
                        borderRadius: 8,
                        color: 'rgb(var(--color-fg-primary))',
                      }}
                    />
                    <Bar dataKey="min" fill="rgb(var(--color-success))" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* distribuição por trilha (barras horizontais simples) */}
            <Card title={i18n.reportsByTrilha}>
              <ul className="flex flex-col gap-2">
                {timeReport.byTrilha.map((p) => {
                  const max = timeReport.byTrilha[0]?.secs ?? 1;
                  const pct = max > 0 ? Math.round((p.secs / max) * 100) : 0;
                  return (
                    <li key={p.trilha} className="flex items-center gap-2 text-[length:var(--text-sm)]">
                      <span className="w-32 shrink-0 truncate" title={p.trilha}>
                        {p.trilha}
                      </span>
                      <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[rgb(var(--color-bg-tertiary))]">
                        <span
                          className="block h-full rounded-full bg-[rgb(var(--color-primary))]"
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                      <span className="w-20 shrink-0 text-right tabular-nums text-[rgb(var(--color-fg-secondary))]">
                        {fmtDur(p.secs)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        )}
      </section>

      {/* ============ LAZER — gatilhos (triggers.log; fonte e semântica próprias) ============ */}
      <section aria-label={i18n.reportsLeisureSection}>
        <h2 className="mb-2 text-[length:var(--text-sm)] font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-secondary))]">
          {i18n.reportsLeisureSection}
        </h2>

        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : !data || !agg || data.length === 0 ? (
          <EmptyState
            icon="[]"
            message="Nenhum gatilho registrado ainda"
            hint="As sessões de leisure mode aparecem aqui automaticamente."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {/* insights */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Card>
                <p className="text-[length:var(--text-2xl)] font-bold text-[rgb(var(--color-fg-primary))]">
                  {agg.total7d}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.triggersInsightTotal7d}
                </p>
              </Card>
              <Card>
                <p className="text-[length:var(--text-2xl)] font-bold text-[rgb(var(--color-fg-primary))]">
                  {agg.total30d}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.triggersInsightTotal30d}
                </p>
              </Card>
              <Card>
                <p className="text-[length:var(--text-lg)] font-bold text-[rgb(var(--color-fg-primary))]">
                  {agg.topMode ? MODE_LABEL[agg.topMode] ?? agg.topMode : '—'}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.triggersInsightMostUsedMode}
                </p>
              </Card>
              <Card>
                <p className="text-[length:var(--text-2xl)] font-bold text-[rgb(var(--color-fg-primary))]">
                  {agg.topHour !== null ? `${String(agg.topHour).padStart(2, '0')}h` : '—'}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.triggersInsightMostFrequentHour}
                </p>
              </Card>
              <Card>
                <p className="text-[length:var(--text-2xl)] font-bold text-[rgb(var(--color-fg-primary))]">
                  {agg.cleanDays}
                </p>
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {i18n.triggersInsightCleanDays}
                </p>
              </Card>
            </div>

            {/* gráficos */}
            <Card title={i18n.triggersChartDaily}>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={agg.daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--color-border))" opacity={0.3} />
                    <XAxis dataKey="day" tick={{ fill: 'rgb(var(--color-fg-secondary))', fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fill: 'rgb(var(--color-fg-secondary))', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        background: 'rgb(var(--color-bg-primary))',
                        border: '1px solid rgb(var(--color-border))',
                        borderRadius: 8,
                        color: 'rgb(var(--color-fg-primary))',
                      }}
                    />
                    <Bar dataKey="total" fill="rgb(var(--color-primary))" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title={i18n.triggersChartModal}>
              <ul className="divide-y divide-[rgb(var(--color-border))]">
                {agg.byMode.map(entry => <li key={entry.mode} className="flex items-center gap-4 py-3">
                  <span className="w-28 shrink-0 text-sm">{MODE_LABEL[entry.mode] ?? entry.mode}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-[rgb(var(--color-bg-tertiary))]" aria-hidden="true"><span className="block h-full bg-[rgb(var(--color-primary))]" style={{ width: `${entry.total / Math.max(1, ...agg.byMode.map(m => m.total)) * 100}%` }} /></span>
                  <span className="w-20 text-right text-sm tabular-nums">{entry.total} sessões</span>
                </li>)}
              </ul>
            </Card>

            {/* revisão textual via script */}
            <Card title={i18n.triggersReviewText}>
              <Button variant="secondary" disabled={reviewBusy} onClick={runReview}>
                {reviewBusy ? 'Executando…' : 'Gerar revisão (últimos 7 dias)'}
              </Button>
              {reviewErr && <div className="mt-2"><ErrorState message={reviewErr} /></div>}
              {reviewOut !== null && (
                <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-[rgb(var(--color-bg-primary))] p-2 font-mono text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                  {reviewOut}
                </pre>
              )}
            </Card>
          </div>
        )}
      </section>
    </div>
  );
}
