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
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import MiniTimerPage from '@/pages/MiniTimerPage';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    readMicroTask: vi.fn(),
    getSettings: vi.fn(),
    timerRemote: vi.fn(),
    stopSession: vi.fn(),
    showMainWindow: vi.fn(),
    miniTimerShow: vi.fn(),
  },
}));

vi.mock('@tauri-apps/api/window', () => {
  // objeto ÚNICO — o teste inspeciona o MESMO spy que o componente usa
  const win = {
    label: 'mini-timer',
    hide: vi.fn(() => Promise.resolve()),
    onMoved: vi.fn(() => Promise.resolve(() => {})),
    onResized: vi.fn(() => Promise.resolve(() => {})),
    setSize: vi.fn(() => Promise.resolve()),
    startDragging: vi.fn(() => Promise.resolve()),
    startResizeDragging: vi.fn(() => Promise.resolve()),
  };
  return { getCurrentWindow: () => win };
});
vi.mock('@tauri-apps/api/dpi', () => ({
  PhysicalPosition: class {
    x: number;
    y: number;
    constructor(x: number, y: number) {
      this.x = x;
      this.y = y;
    }
  },
  PhysicalSize: class {
    w: number;
    h: number;
    constructor(w: number, h: number) {
      this.w = w;
      this.h = h;
    }
  },
}));

const TIMER_KEY = 'fd.flowTimer';
const T0 = new Date(2026, 9, 22, 14, 0, 0).getTime(); // instante fixo

function persistState(endsAt: number | null, pausedAt: number | null): void {
  localStorage.setItem(TIMER_KEY, JSON.stringify({ endsAt, pausedAt }));
}

function poke(): void {
  act(() => {
    window.dispatchEvent(new CustomEvent('fd:timer-remote', { detail: 'stop' }));
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  vi.mocked(api.readMicroTask).mockResolvedValue('Portfólio Frameworks');
  vi.mocked(api.getSettings).mockResolvedValue({
    theme: 'dark',
    flow_minutes: 50,
    leisure_minutes: 15,
    minimize_to_tray: true,
  });
  vi.mocked(api.timerRemote).mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('MiniTimerPage — visor do timer de foco (sem lógica própria)', () => {
  it('parado: mostra a duração cheia (igual à principal) e a micro-tarefa', async () => {
    render(<MiniTimerPage />);
    expect(screen.getByText('50:00')).toBeTruthy();
    expect(screen.getByText('pronto para focar')).toBeTruthy();
    await vi.waitFor(() => {
      expect(screen.getByText('Portfólio Frameworks')).toBeTruthy();
    });
  });

  it('rodando: deriva o restante do timestamp absoluto e decrementa por tick', async () => {
    persistState(T0 + 90_000, null); // 90s restantes
    render(<MiniTimerPage />);
    expect(screen.getByText('01:30')).toBeTruthy();
    expect(screen.getByText('em foco')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('01:29')).toBeTruthy();
  });

  it('pausado: congela no restante da pausa e retoma via dona do timer', async () => {
    persistState(T0 + 60_000, T0 - 30_000); // pausado com 90s congelados
    render(<MiniTimerPage />);
    expect(screen.getByText('01:30')).toBeTruthy();
    expect(screen.getByText('pausado')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('01:30')).toBeTruthy(); // não decrementa
    fireEvent.click(screen.getByRole('button', { name: 'Retomar timer' }));
    expect(api.timerRemote).toHaveBeenCalledWith('resume');
  });

  it('encerrar: chama o MESMO stop_session da UI (nunca edita o localStorage)', async () => {
    persistState(T0 + 600_000, null);
    vi.mocked(api.stopSession).mockResolvedValue({
      v: 1,
      id: 's1',
      started_at: new Date(T0 - 60_000).toISOString(),
      ended_at: new Date(T0).toISOString(),
      duration_secs: 60,
      trilha: 'Técnica',
      tag: null,
      alvo: null,
      pronto: null,
      foco: null,
      flow: null,
      distracoes: null,
      proximo_passo: null,
      origem: 'flow',
    });
    render(<MiniTimerPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão' }));
    await vi.waitFor(() => {
      expect(api.stopSession).toHaveBeenCalledTimes(1);
    });
    // o estado persistido NÃO foi editado por este componente (o backend poka)
    expect(JSON.parse(localStorage.getItem(TIMER_KEY) ?? '{}').endsAt).toBe(T0 + 600_000);
  });

  it('ocultar: esconde a janela sem tocar na sessão', async () => {
    persistState(T0 + 600_000, null);
    render(<MiniTimerPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar mini timer' }));
    expect(api.stopSession).not.toHaveBeenCalled();
  });

  it('poke fd:timer-remote: re-lê o estado na hora (sem esperar o tick)', async () => {
    persistState(T0 + 600_000, null);
    render(<MiniTimerPage />);
    expect(screen.getByText('10:00')).toBeTruthy();
    persistState(T0 + 120_000, null);
    poke();
    expect(screen.getByText('02:00')).toBeTruthy();
  });

  it('bloco concluído: 00:00 em vermelho, sem encerrar nada por conta própria', async () => {
    persistState(T0 - 1000, null);
    render(<MiniTimerPage />);
    expect(screen.getByText('00:00')).toBeTruthy();
    expect(screen.getByText('bloco concluído')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(api.stopSession).not.toHaveBeenCalled();
  });

  it('localStorage corrompido: não quebra, volta à duração cheia', () => {
    localStorage.setItem(TIMER_KEY, '{não é json');
    render(<MiniTimerPage />);
    expect(screen.getByText('50:00')).toBeTruthy();
  });
});

describe('MiniTimerPage — arrastar e redimensionar (compositor faz o trabalho)', () => {
  it('mousedown esquerdo fora de botões pede arraste à janela (startDragging)', () => {
    render(<MiniTimerPage />);
    const shell = screen.getByRole('region', { name: 'Mini timer de foco' });
    fireEvent.mouseDown(shell, { button: 0 });
    const win = getCurrentWindow() as unknown as { startDragging: ReturnType<typeof vi.fn> };
    expect(win.startDragging).toHaveBeenCalledTimes(1);
  });

  it('mousedown sobre um botão NÃO dispara arraste', () => {
    persistState(T0 + 600_000, null);
    render(<MiniTimerPage />);
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Ocultar mini timer' }), { button: 0 });
    const win = getCurrentWindow() as unknown as { startDragging: ReturnType<typeof vi.fn> };
    expect(win.startDragging).not.toHaveBeenCalled();
  });

  it('mousedown no grip de redimensionar pede resize ao canto suldeste', () => {
    render(<MiniTimerPage />);
    fireEvent.mouseDown(screen.getByRole('separator', { name: 'Redimensionar mini timer' }), { button: 0 });
    const win = getCurrentWindow() as unknown as { startResizeDragging: ReturnType<typeof vi.fn> };
    expect(win.startResizeDragging).toHaveBeenCalledWith('SouthEast');
  });
});
