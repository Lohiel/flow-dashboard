import { useEffect } from 'react';
import type { useTimer } from '@/hooks/useTimer';
import { Button } from '@/components/Button';

type TimerState = ReturnType<typeof useTimer>;

interface TimerImmersiveProps {
  timer: TimerState;
  flowMinutes: number;
  microTask: string | null;
  onExitImmersive: () => void;
  onStop: () => void;
}

export default function TimerImmersive({ timer, flowMinutes, microTask, onExitImmersive, onStop }: TimerImmersiveProps) {
  const totalSec = timer.totalSec;
  const progress = totalSec > 0 ? Math.min(100, Math.max(0, Math.round((1 - timer.remaining / totalSec) * 100))) : 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onExitImmersive();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExitImmersive]);

  const clock = `${String(Math.floor(timer.remaining / 60)).padStart(2, '0')}:${String(timer.remaining % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[rgb(var(--color-bg-primary))]">
      <div className="flex w-full max-w-2xl flex-col items-center gap-8 px-6 text-center">
        <div className="w-full rounded-[var(--radius-lg)] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-secondary))] px-8 py-12">
          <p className="text-[length:var(--text-xs)] uppercase tracking-[0.18em] text-[rgb(var(--color-fg-secondary))]">{timer.isPaused ? 'FOCO PAUSADO' : 'TEMPO RESTANTE'}</p>
          <p className="mt-5 font-mono text-[clamp(4rem,13vw,8rem)] font-semibold leading-none tabular-nums text-[rgb(var(--color-primary))]" role="timer" aria-label={`${clock} restantes`} aria-live="off">{clock}</p>
          <div className="mt-8 h-1 w-full overflow-hidden rounded-[var(--radius-sm)] bg-[rgb(var(--color-bg-tertiary))]" role="progressbar" aria-label="Progresso do foco" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-[rgb(var(--color-primary))] transition-[width] duration-500" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-4 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">{flowMinutes} min planejados · {progress}% concluído</p>
        </div>

        {microTask && (
          <div className="max-w-xl text-center">
            <p className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
              <span className="text-[rgb(var(--color-fg-muted))]">Tarefa: </span>
              <span className="text-[rgb(var(--color-fg-primary))] font-medium">{microTask}</span>
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          {timer.isRunning && (
            <>
              <Button variant="secondary" onClick={timer.pause} size="lg">Pausar</Button>
              <Button variant="secondary" onClick={onStop} size="lg">Encerrar sessão</Button>
            </>
          )}
          {timer.isPaused && (
            <>
              <Button variant="primary" onClick={timer.resume} size="lg">Retomar</Button>
              <Button variant="secondary" onClick={onStop} size="lg">Encerrar sessão</Button>
            </>
          )}
          {!timer.isRunning && !timer.isPaused && (
            <Button variant="primary" onClick={timer.start} size="lg">Iniciar foco</Button>
          )}
          <Button variant="ghost" onClick={onExitImmersive} size="lg">Sair do imersivo</Button>
        </div>

        <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-muted))]">Esc para sair · Clique no fundo não fecha</p>
      </div>
    </div>
  );
}
