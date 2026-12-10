import { useEffect, useState, useRef, useCallback } from 'react';

/**
 * Timer de contagem regressiva por TIMESTAMP ABSOLUTO (sobrevive a suspensão).
 *
 * - Persistência em localStorage (endsAt/pausedAt).
 * - Parado: exibe a duração completa; Pausado: congela no restante da pausa.
 * - Estado salvo expirado (app reaberto depois de o tempo acabar) é descartado.
 *
 * @param key Chave do localStorage para persistência (ex: 'fd.flowTimer')
 * @param durationMinutes Duração em minutos quando iniciado
 */
export function useTimer(key: string, durationMinutes: number) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number>(durationMinutes * 60);
  const [progress, setProgress] = useState<number>(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const totalSec = durationMinutes * 60;

  // Carrega do localStorage ao montar.
  // Expirado RODANDO (recente, <24h): mantém endsAt → o FlowPage registra como
  // sessão concluída (o timer de fato chegou a zero; o app só não estava aberto
  // para notificar). Expirado PAUSADO: restaura pausado (o restante estava
  // congelado > 0, não é conclusão). Órfão (>24h, ex.: máquina desligada dias):
  // descarta.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (!saved) return;
      const { endsAt: savedEndsAt, pausedAt: savedPausedAt } = JSON.parse(saved) as {
        endsAt: number | null;
        pausedAt: number | null;
      };
      if (typeof savedEndsAt !== 'number') return;
      if (savedEndsAt <= Date.now()) {
        if (typeof savedPausedAt === 'number') {
          setEndsAt(savedEndsAt);
          setPausedAt(savedPausedAt);
          return;
        }
        if (Date.now() - savedEndsAt <= 24 * 60 * 60 * 1000) {
          setEndsAt(savedEndsAt);
          return;
        }
        localStorage.removeItem(key);
        return;
      }
      setEndsAt(savedEndsAt);
      setPausedAt(typeof savedPausedAt === 'number' ? savedPausedAt : null);
    } catch (e) {
      console.warn('Failed to load timer state from localStorage', e);
    }
  }, [key]);

  // Salva no localStorage sempre que endsAt ou pausedAt mudar
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({ endsAt, pausedAt }));
    } catch (e) {
      console.warn('Failed to save timer state to localStorage', e);
    }
  }, [key, endsAt, pausedAt]);

  // Atualiza display a cada segundo baseado em Date.now()
  useEffect(() => {
    const tick = (): void => {
      const now = Date.now();
      let remMs: number;
      let prog: number;

      if (endsAt !== null && pausedAt === null) {
        // rodando: restante absoluto
        remMs = Math.max(0, endsAt - now);
        prog = totalSec > 0 ? 1 - remMs / (totalSec * 1000) : 0;
      } else if (endsAt !== null && pausedAt !== null) {
        // pausado: congela no que restava no instante da pausa
        remMs = Math.max(0, endsAt - pausedAt);
        prog = totalSec > 0 ? 1 - remMs / (totalSec * 1000) : 0;
      } else {
        // parado: duração cheia
        remMs = totalSec * 1000;
        prog = 0;
      }

      setRemaining(Math.ceil(remMs / 1000));
      setProgress(Math.min(1, Math.max(0, prog)));
    };

    tick();
    intervalRef.current = setInterval(tick, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [endsAt, pausedAt, totalSec]);

  const start = useCallback(() => {
    setEndsAt(Date.now() + totalSec * 1000);
    setPausedAt(null);
  }, [totalSec]);

  const pause = useCallback(() => {
    if (endsAt !== null && pausedAt === null) {
      setPausedAt(Date.now());
    }
  }, [endsAt, pausedAt]);

  const resume = useCallback(() => {
    if (endsAt !== null && pausedAt !== null) {
      const pauseDuration = Date.now() - pausedAt;
      setEndsAt(endsAt + pauseDuration);
      setPausedAt(null);
    }
  }, [endsAt, pausedAt]);

  const stop = useCallback(() => {
    setEndsAt(null);
    setPausedAt(null);
  }, []);

  const reset = useCallback(() => {
    setEndsAt(null);
    setPausedAt(null);
  }, []);

  return {
    totalSec,
    endsAt,
    pausedAt,
    remaining: Math.max(0, remaining),
    progress: Math.min(1, Math.max(0, progress)),
    start,
    pause,
    resume,
    stop,
    reset,
    isRunning: endsAt !== null && pausedAt === null,
    isPaused: endsAt !== null && pausedAt !== null,
  };
}
