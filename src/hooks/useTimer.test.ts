// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const storageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, val: string) => { store[key] = String(val); },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();
Object.defineProperty(globalThis, 'localStorage', { value: storageMock, configurable: true });
import { useTimer } from '@/hooks/useTimer';

// Fixo: ter 2026-10-20 09:00 local — controla Date.now() e o setInterval do tick.
const BASE = new Date(2026, 9, 20, 9, 0, 0).getTime();
const KEY = 'fd.test.timer';

describe('useTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE);
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('estado inicial: duração cheia, parado, progresso 0', () => {
    const { result } = renderHook(() => useTimer(KEY, 50));
    expect(result.current.totalSec).toBe(3000);
    expect(result.current.remaining).toBe(3000);
    expect(result.current.isRunning).toBe(false);
    expect(result.current.isPaused).toBe(false);
    expect(result.current.progress).toBe(0);
    expect(result.current.endsAt).toBeNull();
  });

  it('start: roda por timestamp absoluto e decrementa com o tempo', () => {
    const { result } = renderHook(() => useTimer(KEY, 50));
    act(() => result.current.start());
    expect(result.current.isRunning).toBe(true);
    expect(result.current.endsAt).toBe(BASE + 3_000_000);
    expect(result.current.remaining).toBe(3000);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(result.current.remaining).toBe(2990);
    expect(result.current.progress).toBeCloseTo(10 / 3000, 6);
  });

  it('pause congela no restante; resume transfere o tempo pausado para endsAt', () => {
    const { result } = renderHook(() => useTimer(KEY, 50));
    act(() => result.current.start());
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    act(() => result.current.pause());
    expect(result.current.isPaused).toBe(true);
    expect(result.current.isRunning).toBe(false);
    expect(result.current.remaining).toBe(2990);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.remaining).toBe(2990); // congelado durante a pausa

    vi.setSystemTime(BASE + 70_000);
    act(() => result.current.resume());
    expect(result.current.isRunning).toBe(true);
    expect(result.current.isPaused).toBe(false);
    expect(result.current.endsAt).toBe(BASE + 3_060_000);
    expect(result.current.remaining).toBe(2990); // 3000 - 10 rodando - 60 pausado
  });

  it('stop volta ao estado inicial (duração cheia, progresso 0)', () => {
    const { result } = renderHook(() => useTimer(KEY, 50));
    act(() => result.current.start());
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    act(() => result.current.stop());
    expect(result.current.endsAt).toBeNull();
    expect(result.current.isRunning).toBe(false);
    expect(result.current.remaining).toBe(3000);
    expect(result.current.progress).toBe(0);
  });

  it('reset também limpa o estado', () => {
    const { result } = renderHook(() => useTimer(KEY, 50));
    act(() => result.current.start());
    act(() => result.current.reset());
    expect(result.current.endsAt).toBeNull();
    expect(result.current.remaining).toBe(3000);
  });

  it('persiste {endsAt, pausedAt} em localStorage ao iniciar', () => {
    const { result } = renderHook(() => useTimer(KEY, 50));
    act(() => result.current.start());
    expect(JSON.parse(localStorage.getItem(KEY) ?? 'null')).toEqual({
      endsAt: BASE + 3_000_000,
      pausedAt: null,
    });
  });

  it('restaura timer rodando do localStorage ao remontar (sobrevive a reabrir o app)', () => {
    const first = renderHook(() => useTimer(KEY, 50));
    act(() => first.result.current.start());
    first.unmount();

    vi.setSystemTime(BASE + 60_000); // 1 min depois, ainda antes de endsAt
    const second = renderHook(() => useTimer(KEY, 50));
    expect(second.result.current.isRunning).toBe(true);
    expect(second.result.current.endsAt).toBe(BASE + 3_000_000);
    expect(second.result.current.remaining).toBe(2940);
  });

  it('expirado RODANDO (<24h): mantém endsAt → sessão concluída (remaining 0, progresso 1)', () => {
    localStorage.setItem(KEY, JSON.stringify({ endsAt: BASE - 3_600_000, pausedAt: null }));
    const { result } = renderHook(() => useTimer(KEY, 50));
    expect(result.current.isRunning).toBe(true);
    expect(result.current.remaining).toBe(0);
    expect(result.current.progress).toBe(1);
  });

  it('expirado PAUSADO: restaura pausado com o restante congelado (> 0)', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ endsAt: BASE - 120_000, pausedAt: BASE - 180_000 }),
    );
    const { result } = renderHook(() => useTimer(KEY, 50));
    expect(result.current.isPaused).toBe(true);
    expect(result.current.remaining).toBe(60); // endsAt - pausedAt = 60s
  });

  it('órfão (>24h, ex.: máquina desligada): descarta e volta à duração cheia', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ endsAt: BASE - 25 * 3_600_000, pausedAt: null }),
    );
    const { result } = renderHook(() => useTimer(KEY, 50));
    expect(result.current.endsAt).toBeNull();
    expect(result.current.isRunning).toBe(false);
    expect(result.current.remaining).toBe(3000);
    expect(result.current.progress).toBe(0);
  });

  it('localStorage corrompido: não quebra, volta à duração cheia', () => {
    localStorage.setItem(KEY, '{json invalido');
    const { result } = renderHook(() => useTimer(KEY, 50));
    expect(result.current.remaining).toBe(3000);
    expect(result.current.isRunning).toBe(false);
  });
});
