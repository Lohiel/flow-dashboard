import { describe, expect, it } from 'vitest';
import { computeTimeReport } from '@/lib/reports';
import type { ReportEntry } from '@/lib/reports';

// Data de referência fixa: 2026-10-21 12:00 local (UTC-3 → 15:00Z)
const NOW = Date.parse('2026-10-21T15:00:00Z');

function sess(
  startedAt: string,
  endedAt: string | null,
  trilha: string,
  durationSecs = 0,
): ReportEntry {
  return { started_at: startedAt, ended_at: endedAt, duration_secs: durationSecs, trilha };
}

describe('computeTimeReport', () => {
  it('divide uma sessão atravessando a meia-noite entre os dias corretos', () => {
    const now = new Date(2026, 10, 4, 2).getTime();
    const entries = [sess(new Date(2026, 10, 3, 23).toISOString(), new Date(2026, 10, 4, 1).toISOString(), 'Técnica')];
    const report = computeTimeReport(entries, now);
    expect(report.todaySecs).toBe(3600);
    expect(report.daily[report.daily.length - 1]?.secs).toBe(3600);
    expect(report.daily[report.daily.length - 2]?.secs).toBe(3600);
    expect(report.totalSecs).toBe(7200);
  });
  it('soma totais por hoje/semana/geral e conta sessões de hoje', () => {
    const entries = [
      sess('2026-10-21T12:00:00Z', '2026-10-21T12:50:00Z', 'Acadêmica'),
      sess('2026-10-21T13:00:00Z', null, 'Técnica'), // aberta: 2h até NOW
      sess('2026-10-20T12:00:00Z', '2026-10-20T13:00:00Z', 'Acadêmica'),
      sess('2026-10-13T12:00:00Z', '2026-10-13T13:00:00Z', 'Mental'),
    ];
    const r = computeTimeReport(entries, NOW);
    expect(r.todayCount).toBe(2);
    expect(r.todaySecs).toBe(50 * 60 + 2 * 3600);
    expect(r.weekSecs).toBe(50 * 60 + 2 * 3600 + 3600);
    expect(r.totalSecs).toBe(50 * 60 + 2 * 3600 + 3600 + 3600);
  });

  it('distribui por trilha em ordem decrescente', () => {
    const entries = [
      sess('2026-10-21T12:00:00Z', '2026-10-21T12:30:00Z', 'Acadêmica'),
      sess('2026-10-21T13:00:00Z', '2026-10-21T14:00:00Z', 'Técnica'),
      sess('2026-10-20T12:00:00Z', '2026-10-20T12:15:00Z', 'Acadêmica'),
    ];
    const r = computeTimeReport(entries, NOW);
    expect(r.byTrilha[0]).toEqual({ trilha: 'Técnica', secs: 60 * 60 });
    expect(r.byTrilha[1]).toEqual({ trilha: 'Acadêmica', secs: 45 * 60 });
  });

  it('série diária tem 14 pontos com rótulo DD/MM e soma correta', () => {
    const entries = [
      sess('2026-10-21T12:00:00Z', '2026-10-21T12:10:00Z', 'Acadêmica'),
      sess('2026-10-08T12:00:00Z', '2026-10-08T12:20:00Z', 'Técnica'),
    ];
    const r = computeTimeReport(entries, NOW, 14);
    expect(r.daily).toHaveLength(14);
    const today = r.daily[r.daily.length - 1];
    expect(today).toBeDefined();
    if (today) {
      expect(today.secs).toBe(600);
      expect(today.label).toMatch(/^\d{2}\/\d{2}$/);
    }
    // dias sem registro ficam em 0 (sem buracos na série)
    const zeroDays = r.daily.filter((d) => d.secs === 0).length;
    expect(zeroDays).toBe(12);
  });

  it('média considera apenas registros fechados e ignora timestamp inválido', () => {
    const entries = [
      sess('2026-10-21T12:00:00Z', '2026-10-21T12:30:00Z', 'Acadêmica'), // 1800
      sess('2026-10-21T13:00:00Z', null, 'Acadêmica'), // aberta não entra na média
      sess('não é data', null, 'Outro', 999),
    ];
    const r = computeTimeReport(entries, NOW);
    expect(r.avgSessionSecs).toBe(1800);
    expect(r.totalSecs).toBe(1800 + 2 * 3600);
  });
});
