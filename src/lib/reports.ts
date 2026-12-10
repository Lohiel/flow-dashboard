/**
 * Relatórios de tempo (referência: Toggl Track Reports).
 * FUNÇÕES PURAS — nenhum acesso a I/O. Trabalho ≠ lazer: esta lib processa
 * APENAS as sessões do rastreador (sessions.jsonl — modelo v1); os gatilhos
 * de lazer (triggers.log) são estatística separada, nunca somados aqui.
 */

import { elapsedOf, elapsedInRange } from '@/lib/tracker';

/** Forma mínima que o relatório precisa — sessions.jsonl satisfaz de sobra. */
export interface ReportEntry {
  started_at: string;
  ended_at: string | null;
  duration_secs: number;
  trilha: string;
}

export interface TrilhaSlice {
  trilha: string;
  secs: number;
}

export interface DayPoint {
  /** Chave local YYYY-MM-DD. */
  day: string;
  /** Rótulo curto DD/MM para o eixo. */
  label: string;
  secs: number;
}

export interface TimeReport {
  /** Total registrado (todos os tempos). */
  totalSecs: number;
  /** Registrado hoje. */
  todaySecs: number;
  /** Quantidade de registros iniciados hoje. */
  todayCount: number;
  /** Registrado nos últimos 7 dias (inclusive hoje). */
  weekSecs: number;
  /** Duração média dos registros fechados. */
  avgSessionSecs: number;
  /** Distribuição por trilha, do maior para o menor. */
  byTrilha: TrilhaSlice[];
  /** Série diária dos últimos `days` dias (inclusive hoje, ordem cronológica). */
  daily: DayPoint[];
}

/** Chave de dia LOCAL (YYYY-MM-DD) a partir de um timestamp. */
function localDayKey(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * Consolida o relatório de tempo a partir das sessões do rastreador.
 * Sessões abertas contam até `nowTs` (wall clock); fechadas usam a duração
 * derivada de ended_at − started_at (elapsedOf).
 */
export function computeTimeReport(entries: ReportEntry[], nowTs: number, days = 14): TimeReport {
  const startOfToday = new Date(nowTs).setHours(0, 0, 0, 0);
  const startOfWeek = startOfToday - 6 * 86_400_000;

  let totalSecs = 0;
  let todaySecs = 0;
  let todayCount = 0;
  let weekSecs = 0;
  let closedCount = 0;
  let closedSecs = 0;
  const trilhaSecs = new Map<string, number>();

  for (const e of entries) {
    const start = Date.parse(e.started_at);
    if (Number.isNaN(start)) continue; // registro inválido: fora do relatório
    const secs = elapsedOf(e, nowTs);
    totalSecs += secs;
    if (start >= startOfToday) {
      todayCount += 1;
    }
    todaySecs += elapsedInRange(e, startOfToday, nowTs, nowTs);
    weekSecs += elapsedInRange(e, startOfWeek, nowTs, nowTs);

    trilhaSecs.set(e.trilha, (trilhaSecs.get(e.trilha) ?? 0) + secs);

    if (e.ended_at !== null) {
      closedCount += 1;
      closedSecs += secs; // média usa APENAS tempo de sessões fechadas
    }
  }

  const daily: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const ts = startOfToday - i * 86_400_000;
    const key = localDayKey(ts);
    const d = new Date(ts);
    daily.push({
      day: key,
      label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      secs: entries.reduce((sum, entry) => sum + elapsedInRange(entry, ts, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(), nowTs), 0),
    });
  }

  const byTrilha = [...trilhaSecs.entries()]
    .map(([trilha, secs]) => ({ trilha, secs }))
    .sort((a, b) => b.secs - a.secs);

  return {
    totalSecs,
    todaySecs,
    todayCount,
    weekSecs,
    avgSessionSecs: closedCount > 0 ? Math.round(closedSecs / closedCount) : 0,
    byTrilha,
    daily,
  };
}
