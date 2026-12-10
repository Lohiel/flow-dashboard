import { describe, expect, it } from 'vitest';
import {
  elapsedOf,
  fmtDur,
  fmtElapsed,
  fmtHHMM,
  sumElapsed,
  todaysEntries,
} from '@/lib/tracker';

describe('fmtElapsed', () => {
  it('formata mm:ss abaixo de uma hora', () => {
    expect(fmtElapsed(0)).toBe('00:00');
    expect(fmtElapsed(59)).toBe('00:59');
    expect(fmtElapsed(754)).toBe('12:34');
  });

  it('formata h:mm:ss a partir de uma hora', () => {
    expect(fmtElapsed(3600)).toBe('1:00:00');
    expect(fmtElapsed(3754)).toBe('1:02:34');
  });
});

describe('fmtDur', () => {
  it('formata resumo compacto', () => {
    expect(fmtDur(0)).toBe('0min');
    expect(fmtDur(42 * 60)).toBe('42min');
    expect(fmtDur((65 * 60) + 30)).toBe('1h 05min');
  });
});

describe('fmtHHMM', () => {
  it('formata horário local', () => {
    // 2026-10-21T09:05:00Z == 06:05 em UTC-3
    const d = new Date('2026-10-21T09:05:00Z');
    const expected = `${String(d.getHours()).padStart(2, '0')}:05`;
    expect(fmtHHMM('2026-10-21T09:05:00Z')).toBe(expected);
  });

  it('entrada inválida → placeholder', () => {
    expect(fmtHHMM('não é data')).toBe('--:--');
  });
});

describe('elapsedOf', () => {
  const base = { description: 'x', project: 'Foco', id: '1' };

  it('registro fechado usa ended_at', () => {
    const secs = elapsedOf(
      { ...base, started_at: '2026-10-21T08:00:00Z', ended_at: '2026-10-21T08:25:30Z', duration_secs: 0 },
      Date.now(),
    );
    expect(secs).toBe(1530);
  });

  it('registro aberto usa nowTs (wall clock)', () => {
    const start = Date.parse('2026-10-21T08:00:00Z');
    const secs = elapsedOf(
      { ...base, started_at: '2026-10-21T08:00:00Z', ended_at: null, duration_secs: 0 },
      start + 60_000,
    );
    expect(secs).toBe(60);
  });

  it('início inválido cai na duração persistida', () => {
    const secs = elapsedOf(
      { ...base, started_at: 'ruim', ended_at: null, duration_secs: 900 },
      Date.now(),
    );
    expect(secs).toBe(900);
  });

  it('relógio recuado (skew/suspensão) nunca fica negativo', () => {
    const secs = elapsedOf(
      { ...base, started_at: '2026-10-21T10:00:00Z', ended_at: null, duration_secs: 0 },
      Date.parse('2026-10-21T09:00:00Z'),
    );
    expect(secs).toBe(0);
  });
});

describe('todaysEntries', () => {
  const startOfToday = Date.parse('2026-10-21T00:00:00-03:00');
  const list = [
    { id: 'a', started_at: '2026-10-20T08:00:00-03:00', ended_at: '2026-10-20T08:10:00-03:00', duration_secs: 600 },
    { id: 'b', started_at: '2026-10-21T09:00:00-03:00', ended_at: '2026-10-21T09:30:00-03:00', duration_secs: 1800 },
    { id: 'c', started_at: '2026-10-21T08:00:00-03:00', ended_at: '2026-10-21T08:50:00-03:00', duration_secs: 3000 },
    { id: 'd', started_at: 'ruim', ended_at: null, duration_secs: 0 },
  ];

  it('filtra só os de hoje, mais recente primeiro, ignora inválidos', () => {
    const todays = todaysEntries(list, startOfToday);
    expect(todays.map((e) => e.id)).toEqual(['b', 'c']);
  });

  it('sumElapsed soma durações da lista de hoje', () => {
    const todays = todaysEntries(list, startOfToday);
    expect(sumElapsed(todays, Date.now())).toBe(4800);
  });
});
