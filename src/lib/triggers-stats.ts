import type { TriggerEntry } from '@/types';

/** Agregações da página Gatilhos. `now` é injetável para testes determinísticos. */
export interface TriggersAggregations {
  daily: { day: string; total: number }[];
  byMode: { mode: string; total: number }[];
  total7d: number;
  total30d: number;
  topMode: string | null;
  topHour: number | null;
  cleanDays: number;
}

const DAY = 24 * 60 * 60 * 1000;

/** Chave de calendário local YYYY-MM-DD (estável p/ agrupar dias de calendário). */
function dayKey(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Rótulo dd/mm a partir da chave YYYY-MM-DD (para o eixo do gráfico). */
function dayLabel(key: string): string {
  return `${key.slice(8, 10)}/${key.slice(5, 7)}`;
}

/**
 * Agrega entradas de triggers.log.
 *
 * Correções de auditoria (2026-10-19):
 * - timestamps vêm RFC3339 com offset local (backend serializa DateTime<Local>) —
 *   parse direto via Date.parse, sem hacks de sufixo "Z";
 * - hora do dia extraída do Date convertido para o fuso LOCAL (antes lia o campo
 *   UTC do string, que só batia por cancelamento duplo de erro);
 * - "dias limpos" = dias de CALENDÁRIO (hoje-6..hoje) sem gatilho — a janela
 *   7×24h pode conter 8 dias de calendário e produzia contagem negativa;
 * - agrupamento diário por dia de calendário local (antes, gatilhos das
 *   21:00–23:59 caíam no dia seguinte).
 */
export function aggregate(entries: TriggerEntry[], now: number = Date.now()): TriggersAggregations {
  const byDay = new Map<string, number>();
  const byMode = new Map<string, number>();
  const byHour = new Map<number, number>();
  const daysWithTriggers = new Set<string>();
  let total7d = 0;
  let total30d = 0;

  for (const e of entries) {
    const ts = Date.parse(e.timestamp);
    if (Number.isNaN(ts)) continue;
    const key = dayKey(ts);
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
    daysWithTriggers.add(key);
    byMode.set(e.mode, (byMode.get(e.mode) ?? 0) + 1);
    const hour = new Date(ts).getHours();
    byHour.set(hour, (byHour.get(hour) ?? 0) + 1);
    const age = now - ts;
    if (age <= 7 * DAY && age >= -60_000) total7d += 1;
    if (age <= 30 * DAY && age >= -60_000) total30d += 1;
  }

  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const daily: { day: string; total: number }[] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const key = dayKey(startOfToday - i * DAY);
    daily.push({ day: dayLabel(key), total: byDay.get(key) ?? 0 });
  }

  let cleanDays = 0;
  for (let i = 0; i < 7; i += 1) {
    if (!daysWithTriggers.has(dayKey(startOfToday - i * DAY))) cleanDays += 1;
  }

  const byModeArr = [...byMode.entries()]
    .map(([mode, total]) => ({ mode, total }))
    .sort((a, b) => b.total - a.total);

  let topHour: number | null = null;
  let topHourCount = -1;
  for (const [hour, count] of byHour.entries()) {
    if (count > topHourCount) {
      topHourCount = count;
      topHour = hour;
    }
  }

  return {
    daily,
    byMode: byModeArr,
    total7d,
    total30d,
    topMode: byModeArr[0]?.mode ?? null,
    topHour,
    cleanDays,
  };
}
