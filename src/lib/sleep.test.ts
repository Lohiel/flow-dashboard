import { describe, expect, it } from 'vitest';
import { formatCountdown, inferSleepStatus, parseSleepStatus } from '@/lib/sleep';

function local(y: number, m: number, day: number, h = 0, min = 0): Date {
  return new Date(y, m - 1, day, h, min, 0);
}

/** Saída no formato real de `systemctl list-timers` (horário LOCAL, sem offset no parse). */
function rawWithTimer(next: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const date = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
  const time = `${pad(next.getHours())}:${pad(next.getMinutes())}:${pad(next.getSeconds())}`;
  return [
    'NEXT                        LEFT     LAST PASSED UNIT                         ACTIVATES',
    `${date} ${time} -03    1h 12min   -     -  shutdown-bedtime.timer       shutdown-bedtime.service`,
    'Mon 2026-10-19 00:00:00 -03  -       -    -    systemd-fsckd.timer          systemd-fsckd.service',
  ].join('\n');
}

const NOW = local(2026, 10, 20, 21, 17).getTime();

describe('parseSleepStatus', () => {
  it('timer presente com NEXT futuro: habilitado + próximo desligamento com epoch local', () => {
    const next = local(2026, 10, 20, 23, 0);
    const info = parseSleepStatus(rawWithTimer(next), NOW);
    expect(info.enabled).toBe(true);
    expect(info.nextShutdown?.at).toBe(next.getTime());
    expect(info.nextShutdown?.label).toBe('20/10 23:00');
  });

  it('NEXT no passado além da tolerância: habilitado, mas sem countdown', () => {
    const now = local(2026, 10, 21, 12, 0).getTime();
    const info = parseSleepStatus(rawWithTimer(local(2026, 10, 20, 23, 0)), now);
    expect(info.enabled).toBe(true);
    expect(info.nextShutdown).toBeNull();
  });

  it('NEXT até 60s no passado ainda aparece (tolerância de renderização)', () => {
    const next = local(2026, 10, 20, 23, 0);
    const info = parseSleepStatus(rawWithTimer(next), next.getTime() + 30_000);
    expect(info.nextShutdown?.at).toBe(next.getTime());
  });

  it('sem linha do timer: desabilitado, sem countdown', () => {
    const raw = 'NEXT LEFT LAST PASSED UNIT ACTIVATES\n-    -    -    -      1    systemd-fsckd.timer';
    const info = parseSleepStatus(raw, NOW);
    expect(info.enabled).toBe(false);
    expect(info.nextShutdown).toBeNull();
  });

  it('linha do timer sem data legível: habilitado, sem countdown', () => {
    const info = parseSleepStatus('shutdown-bedtime.timer n/a', NOW);
    expect(info.enabled).toBe(true);
    expect(info.nextShutdown).toBeNull();
  });
});

describe('inferSleepStatus', () => {
  it('null/vazio/branco → idle; com timer → ok; sem timer → warn', () => {
    expect(inferSleepStatus(null)).toBe('idle');
    expect(inferSleepStatus('')).toBe('idle');
    expect(inferSleepStatus('   ')).toBe('idle');
    expect(inferSleepStatus(rawWithTimer(local(2026, 10, 20, 23, 0)))).toBe('ok');
    expect(inferSleepStatus('sem timer aqui')).toBe('warn');
  });
});

describe('formatCountdown', () => {
  const base = local(2026, 10, 20, 12, 0).getTime();

  it('minutos puros', () => {
    expect(formatCountdown(base + 23 * 60_000, base)).toBe('em 23min');
  });

  it('hora + minutos', () => {
    expect(formatCountdown(base + 105 * 60_000, base)).toBe('em 1h 45min');
  });

  it('arredonda segundos soltos para cima (59,6s → 1min)', () => {
    expect(formatCountdown(base + 59_600, base)).toBe('em 1min');
    expect(formatCountdown(base + 90_000, base)).toBe('em 1min');
  });

  it('passado → zero', () => {
    expect(formatCountdown(base - 60_000, base)).toBe('em 0min');
  });
});
