// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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
import {
  readMiniPrefs,
  writeMiniPrefs,
  readMiniPos,
  writeMiniPos,
  readMiniSize,
  writeMiniSize,
  MINI_PREFS_DEFAULT,
} from '@/lib/mini-prefs';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('mini-prefs — preferências do timer flutuante', () => {
  it('default: habilitado e com auto-show', () => {
    expect(readMiniPrefs()).toEqual({ enabled: true, autoShow: true });
    expect(MINI_PREFS_DEFAULT).toEqual({ enabled: true, autoShow: true });
  });

  it('roundtrip de preferências', () => {
    writeMiniPrefs({ enabled: false, autoShow: false });
    expect(readMiniPrefs()).toEqual({ enabled: false, autoShow: false });
  });

  it('JSON corrompido: volta ao default, não quebra', () => {
    localStorage.setItem('fd.miniTimer', '{{{{');
    expect(readMiniPrefs()).toEqual({ enabled: true, autoShow: true });
  });

  it('posição: roundtrip e descarte de 0,0 (valor inútil do GTK em Wayland)', () => {
    writeMiniPos({ x: 120, y: 300 });
    expect(readMiniPos()).toEqual({ x: 120, y: 300 });
    writeMiniPos({ x: 0, y: 0 });
    expect(readMiniPos()).toBeNull();
    localStorage.setItem('fd.miniTimerPos', 'lixo{');
    expect(readMiniPos()).toBeNull();
  });
});

describe('mini-prefs — tamanho da janela', () => {
  it('roundtrip de tamanho', () => {
    writeMiniSize({ w: 288, h: 128 });
    expect(readMiniSize()).toEqual({ w: 288, h: 128 });
  });

  it('descarta tamanhos absurdos (janela destruída/0)', () => {
    writeMiniSize({ w: 0, h: 0 });
    expect(readMiniSize()).toBeNull();
    writeMiniSize({ w: 50, h: 10 });
    expect(readMiniSize()).toBeNull();
  });

  it('JSON lixo → null', () => {
    localStorage.setItem('fd.miniTimerSize', '{{');
    expect(readMiniSize()).toBeNull();
  });
});
