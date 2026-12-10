import { describe, expect, it } from 'vitest';
import { aggregate } from '@/lib/triggers-stats';
import type { TriggerEntry } from '@/types';

/** RFC3339 com offset LOCAL — mesmo formato que o backend Rust serializa (DateTime<Local>). */
function rfc3339(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

function entry(d: Date, mode = 'youtube'): TriggerEntry {
  return { timestamp: rfc3339(d), mode, duration_min: 15 };
}

/** Data local explícita (evita depender do fuso da máquina nos testes). */
function local(y: number, m: number, day: number, h = 0, min = 0): Date {
  return new Date(y, m - 1, day, h, min, 0);
}

// Fixo: ter 2026-10-20 12:00 local — determinístico em qualquer fuso.
const NOW = local(2026, 10, 20, 12, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

describe('aggregate', () => {
  it('lista vazia: zeros, janela de 14 dias, 7 dias limpos, topos nulos', () => {
    const agg = aggregate([], NOW);
    expect(agg.daily).toHaveLength(14);
    expect(agg.daily.every((d) => d.total === 0)).toBe(true);
    expect(agg.total7d).toBe(0);
    expect(agg.total30d).toBe(0);
    expect(agg.topMode).toBeNull();
    expect(agg.topHour).toBeNull();
    expect(agg.cleanDays).toBe(7);
  });

  it('conta por modo ordenado (desc) e deriva topMode', () => {
    const agg = aggregate(
      [
        entry(local(2026, 10, 20, 9), 'youtube'),
        entry(local(2026, 10, 20, 10), 'youtube'),
        entry(local(2026, 10, 19, 9), 'reddit'),
      ],
      NOW,
    );
    expect(agg.byMode).toEqual([
      { mode: 'youtube', total: 2 },
      { mode: 'reddit', total: 1 },
    ]);
    expect(agg.topMode).toBe('youtube');
  });

  it('total7d/total30d por idade absoluta: 8 dias entra no 30d, não no 7d', () => {
    const agg = aggregate(
      [
        entry(local(2026, 10, 20, 8)), // hoje
        entry(new Date(NOW - 6 * DAY)), // 6d → 7d e 30d
        entry(new Date(NOW - 8 * DAY)), // 8d → só 30d
        entry(new Date(NOW - 29 * DAY)), // 29d → só 30d
        entry(new Date(NOW - 40 * DAY)), // 40d → nenhum
      ],
      NOW,
    );
    expect(agg.total7d).toBe(2);
    expect(agg.total30d).toBe(4);
  });

  it('topHour usa a hora do dia no fuso LOCAL', () => {
    const agg = aggregate(
      [
        entry(local(2026, 10, 19, 21)),
        entry(local(2026, 10, 20, 21)),
        entry(local(2026, 10, 20, 10)),
      ],
      NOW,
    );
    expect(agg.topHour).toBe(21);
  });

  it('agrupa por dia de calendário local: 23:59 de hoje não cai no dia seguinte', () => {
    const agg = aggregate(
      [entry(local(2026, 10, 20, 21)), entry(local(2026, 10, 20, 23, 59))],
      NOW,
    );
    expect(agg.daily[13]).toEqual({ day: '20/10', total: 2 });
  });

  it('dias limpos = dias de calendário (hoje-6..hoje) sem gatilho', () => {
    const agg = aggregate(
      [entry(local(2026, 10, 20, 9)), entry(local(2026, 10, 17, 9))],
      NOW,
    );
    expect(agg.cleanDays).toBe(5);
  });

  it('tolerância de 60s no futuro conta; futuro distante e timestamp inválido são ignorados', () => {
    const agg = aggregate(
      [
        entry(new Date(NOW + 30_000)), // age -30s ≥ -60s → conta
        entry(new Date(NOW + 10 * DAY)), // futuro distante → ignora
        { timestamp: 'nao-e-data', mode: 'x', duration_min: 1 }, // NaN → ignora
      ],
      NOW,
    );
    expect(agg.total7d).toBe(1);
    expect(agg.total30d).toBe(1);
  });
});
