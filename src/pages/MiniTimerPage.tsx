/**
 * Mini Timer flutuante (padrão Toggl Track) — janela secundária sem decoração.
 *
 * Arquitetura: NÃO é um segundo timer. É um VISOR do mesmo estado:
 *  - Timer regressivo: localStorage 'fd.flowTimer' ({endsAt, pausedAt}) —
 *    escrito APENAS pela FlowPage (dona do useTimer). Aqui só leitura.
 *  - Sessão de foco: sessions.jsonl (backend). Encerrar chama o MESMO
 *    stop_session da UI — o backend injeta 'fd:timer-remote' stop em todas as
 *    janelas (padrão window.eval, pois emit→listen do Tauri 2.12 não entrega
 *    ao JS).
 *  - Pausar/retomar: pede ao backend que injete o comando na janela principal
 *    (a única dona do timer); o efeito de transição dela notifica de volta.
 *  - Tick de 1s: só o DISPLAY — a verdade é o timestamp absoluto (sobrevive a
 *    suspensão e a janelas ocultas), igual ao useTimer da principal.
 *
 * Janela: arraste por qualquer área vazia (startDragging — o compositor move);
 * redimensione pelo grip no canto (startResizeDragging); tamanho restaurado
 * de fd.miniTimerSize (posição em X11; em Wayland o compositor ignora).
 */
import { useCallback, useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi';
import { api } from '@/lib/api';
import { readMiniPos, writeMiniPos, readMiniSize, writeMiniSize } from '@/lib/mini-prefs';
import { i18n } from '@/lib/i18n';
import { useData } from '@/hooks/useData';
import { Button } from '@/components/Button';
import { StatusDot } from '@/components/StatusDot';
import { SpotifyPlayer } from '@/components/SpotifyPlayer';

const TIMER_KEY = 'fd.flowTimer';

interface TimerPersist {
  endsAt: number | null;
  pausedAt: number | null;
}

function readPersist(): TimerPersist {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return { endsAt: null, pausedAt: null };
    const parsed = JSON.parse(raw) as Partial<TimerPersist>;
    return {
      endsAt: typeof parsed.endsAt === 'number' ? parsed.endsAt : null,
      pausedAt: typeof parsed.pausedAt === 'number' ? parsed.pausedAt : null,
    };
  } catch {
    return { endsAt: null, pausedAt: null };
  }
}

function fmtClock(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function MiniTimerPage() {
  // Estado persistido + instante do tick (display only).
  const [persist, setPersist] = useState<TimerPersist>(() => readPersist());
  const [now, setNow] = useState<number>(() => Date.now());
  const [busy, setBusy] = useState(false);
  const micro = useData<string | null>(api.readMicroTask, 15_000);

  const sync = useCallback((): void => {
    setPersist(readPersist());
    setNow(Date.now());
  }, []);

  // Poke vindo do backend (window.eval → CustomEvent): transições do timer
  // feitas em qualquer janela re-sincronizam na hora (latência ~0).
  useEffect(() => {
    window.addEventListener('fd:timer-remote', sync);
    return () => window.removeEventListener('fd:timer-remote', sync);
  }, [sync]);

  // Tick 1s: re-lê o estado persistido E atualiza o relógio — mesmo com a
  // janela principal oculta ou o poke perdido, o display nunca diverge >1s.
  useEffect(() => {
    const id = setInterval(sync, 1000);
    return () => clearInterval(id);
  }, [sync]);

  // Geometria: restaura tamanho e posição salvos; salva de volta (throttle).
  useEffect(() => {
    const win = getCurrentWindow();
    const size = readMiniSize();
    if (size) {
      void win.setSize(new PhysicalSize(size.w, size.h)).catch(() => {});
    }
    const pos = readMiniPos();
    if (pos) {
      void win.setPosition(new PhysicalPosition(pos.x, pos.y)).catch(() => {});
    }
    let lastSave = 0;
    let unlistenMoved: (() => void) | null = null;
    let unlistenResized: (() => void) | null = null;
    const onSave = (w: number, h: number): void => {
      const t = Date.now();
      if (t - lastSave < 600) return;
      lastSave = t;
      writeMiniSize({ w, h });
    };
    win
      .onMoved(({ payload }) => {
        if (payload.x === 0 && payload.y === 0) return; // lixo do GTK em Wayland
        const t = Date.now();
        if (t - lastSave < 600) return;
        lastSave = t;
        writeMiniPos({ x: payload.x, y: payload.y });
      })
      .then((fn) => {
        unlistenMoved = fn;
      })
      .catch(() => {});
    win
      .onResized(({ payload }) => {
        onSave(payload.width, payload.height);
      })
      .then((fn) => {
        unlistenResized = fn;
      })
      .catch(() => {});
    return () => {
      unlistenMoved?.();
      unlistenResized?.();
    };
  }, []);

  // duração configurada (estado PARADO mostra a duração cheia, igual à principal)
  const settings = useData(api.getSettings);
  const selectedMinutes = Number(localStorage.getItem('fd.focusMinutes'));
  const flowMinutes = [10, 25, 50].includes(selectedMinutes) ? selectedMinutes : settings.data?.flow_minutes ?? 50;

  // ---- derivação (idêntica à semântica do useTimer da principal) ----
  const isRunning = persist.endsAt !== null && persist.pausedAt === null;
  const isPaused = persist.endsAt !== null && persist.pausedAt !== null;
  const isDone = isRunning && persist.endsAt !== null && persist.endsAt - now <= 0;
  const remainingSec =
    persist.endsAt === null
      ? flowMinutes * 60 // parado: duração cheia (mesma semântica do useTimer)
      : isPaused
        ? Math.max(0, Math.ceil((persist.endsAt - (persist.pausedAt ?? 0)) / 1000))
        : Math.max(0, Math.ceil((persist.endsAt - now) / 1000));
  const idle = persist.endsAt === null;
  // progresso do bloco (0..1) para a barra do rodapé
  const totalSec = flowMinutes * 60;
  const progress = idle ? 0 : Math.min(1, Math.max(0, 1 - remainingSec / totalSec));

  // micro-tarefa: o mesmo registro do backend que a principal exibe
  const microTask = micro.data?.trim() || null;

  // ---- arraste/redimensionamento (o compositor faz o trabalho) ----
  // mousedown esquerdo fora de botões/grip = pedido de arraste; o Tauri
  // entrega ao compositor (funciona em Wayland, sem roubar foco de apps).
  const onShellMouseDown = useCallback((e: ReactMouseEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    void getCurrentWindow().startDragging().catch(() => {});
  }, []);
  const onGripMouseDown = useCallback((e: ReactMouseEvent): void => {
    if (e.button !== 0) return;
    e.stopPropagation();
    // startResizeDragging existe no objeto da janela em runtime (a tipagem do
    // @tauri-apps/api/window 2.x não exporta ResizeDirection via ESM — cast).
    const w = getCurrentWindow() as { startResizeDragging?: (d: string) => Promise<void> };
    void w.startResizeDragging?.('SouthEast').catch(() => {});
  }, []);

  // ---- controles (toda mutação passa pela dona do timer / backend) ----
  const onPause = useCallback((): void => {
    void api.timerRemote('pause').catch(() => {});
  }, []);
  const onResume = useCallback((): void => {
    void api.timerRemote('resume').catch(() => {});
  }, []);
  // Encerrar: o MESMO stop_session da UI. O backend injeta o reset em todas
  // as janelas — este componente nunca edita o localStorage do timer.
  const onStop = useCallback((): void => {
    setBusy(true);
    api
      .stopSession()
      .catch((e: unknown) => console.warn('falha ao encerrar pelo mini:', e))
      .finally(() => {
        setBusy(false);
        sync();
      });
  }, [sync]);
  const onOpen = useCallback((): void => {
    void api.showMainWindow().catch(() => {});
  }, []);
  const onHide = useCallback((): void => {
    void getCurrentWindow().hide().catch(() => {});
  }, []);

  // ---- visual (semantic tokens, compacto, sem decorações) ----
  const clock = fmtClock(remainingSec);
  const progressPct = Math.round(progress * 100);

  return (
    <div
      onMouseDown={onShellMouseDown}
      className="group relative flex h-screen select-none flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[rgb(var(--color-border-strong))] bg-[rgb(var(--color-bg-primary))] text-[rgb(var(--color-fg-primary))]"
      role="region"
      aria-label={i18n.miniAriaLabel}
    >
      {/* faixa superior: status + micro-tarefa + ocultar */}
      <div className="flex items-center gap-2 px-3 pt-2.5" data-tauri-drag-region>
        <StatusDot
          status={isDone ? 'done' : isPaused ? 'paused' : idle ? 'idle' : 'running'}
          size="sm"
          showLabel={false}
          aria-hidden={true}
        />
        <span
          className="min-w-0 flex-1 truncate text-[length:var(--text-xs)] font-medium text-[rgb(var(--color-fg-secondary))]"
          title={microTask ?? undefined}
          data-tauri-drag-region
        >
          {microTask ?? i18n.miniNoTask}
        </span>
        <Button variant="ghost" size="sm" onClick={onHide} aria-label={i18n.miniHide} title={i18n.miniHide}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </Button>
      </div>

      {/* tempo restante em destaque */}
      <p
        className="px-3 pt-2 text-center font-mono text-[34px] font-semibold leading-none tracking-tight tabular-nums text-[rgb(var(--color-primary))]"
        aria-live="polite"
      >
        {clock}
      </p>
      <p className="pt-1.5 text-center text-[length:var(--text-xs)] uppercase tracking-[0.14em] text-[rgb(var(--color-fg-secondary))]" data-tauri-drag-region>
        {isDone ? i18n.miniDone : isPaused ? i18n.miniPaused : idle ? i18n.miniReady : i18n.miniRunning}
      </p>

      <SpotifyPlayer compact />

      {/* controles rápidos */}
      <div className="flex items-center justify-center gap-1 pb-2.5 pt-2">
        {isRunning && (
          <Button variant="secondary" size="sm" onClick={onPause} aria-label={i18n.miniPause}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
          </Button>
        )}
        {isPaused && (
          <Button variant="primary" size="sm" onClick={onResume} aria-label={i18n.miniResume}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          </Button>
        )}
        {(isRunning || isPaused) && (
          <Button variant="secondary" size="sm" onClick={onStop} disabled={busy} aria-label={i18n.miniStop}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onOpen} aria-label={i18n.miniOpen}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6.5 3H3v10h10V9.5M9.5 3H13v3.5M13 3L8 8" />
          </svg>
        </Button>
      </div>

      {/* barra de progresso do bloco (rodapé) */}
      <div className="relative mt-auto h-[3px] w-full shrink-0 bg-[rgb(var(--color-border))]" aria-hidden="true">
        <div
          className="absolute inset-y-0 left-0 bg-[rgb(var(--color-primary))] transition-[width] duration-1000 ease-linear"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* grip de redimensionamento (canto inferior direito, visível no hover) */}
      <div
        onMouseDown={onGripMouseDown}
        role="separator"
        aria-orientation="vertical"
        aria-label={i18n.miniResize}
        title={i18n.miniResize}
        className="absolute bottom-1.5 right-1.5 cursor-nwse-resize rounded p-1 text-[rgb(var(--color-fg-muted))] opacity-0 transition-opacity duration-150 hover:text-[rgb(var(--color-fg-secondary))] group-hover:opacity-70"
      >
        <svg viewBox="0 0 10 10" width="10" height="10" fill="currentColor" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="1" />
          <circle cx="8.5" cy="5" r="1" />
          <circle cx="5" cy="8.5" r="1" />
        </svg>
      </div>
    </div>
  );
}
