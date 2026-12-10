import { describe, expect, it } from 'vitest';
import { dayLabel, fromInput, localDayKey, toInput } from '@/lib/sess-dates';

// Fixtures construídas no horário LOCAL da máquina (new Date(y, m, d, h)) e
// convertidas para ISO: o round-trip é estável em qualquer timezone — o teste
// valida a semântica "dia LOCAL" sem depender do TZ do runner.
const localIso = (d: number, h: number, m = 0): string => {
  const x = new Date(2026, 9, d, h, m); // outubro = mês 9
  return x.toISOString();
};

describe('localDayKey', () => {
  it('usa o dia local, não o UTC (23:30 local ≠ dia 23)', () => {
    expect(localDayKey(localIso(22, 23, 30))).toBe('2026-10-22');
  });

  it('mantém o dia em horários centrais', () => {
    expect(localDayKey(localIso(22, 10))).toBe('2026-10-22');
  });

  it('retorna "?" para data inválida', () => {
    expect(localDayKey('não é data')).toBe('?');
  });
});

describe('dayLabel', () => {
  const agora = new Date(2026, 9, 22, 10, 0);

  it('rotula hoje', () => {
    expect(dayLabel(localDayKey(localIso(22, 10)), agora)).toBe('Hoje');
  });

  it('rotula ontem', () => {
    expect(dayLabel(localDayKey(localIso(21, 10)), agora)).toBe('Ontem');
  });

  it('formata dias anteriores como DD/MM', () => {
    expect(dayLabel(localDayKey(localIso(15, 10)), agora)).toBe('15/10');
  });
});

describe('toInput / fromInput', () => {
  it('round-trip preserva o instante (minutos)', () => {
    const iso = localIso(22, 10, 5);
    expect(fromInput(toInput(iso))).toBe(iso);
  });

  it('toInput usa horário local (sem sufixo Z)', () => {
    expect(toInput(localIso(22, 10, 5))).toBe('2026-10-22T10:05');
  });

  it('fromInput rejeita vazio e inválido', () => {
    expect(fromInput('')).toBeNull();
    expect(fromInput('lixo')).toBeNull();
  });

  it('toInput retorna vazio para data inválida', () => {
    expect(toInput('lixo')).toBe('');
  });
});
