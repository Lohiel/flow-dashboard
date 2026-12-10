import { useCallback, useEffect, useRef, useState } from 'react';

const PHASE_SECONDS = 4;
const CYCLE_SECONDS = PHASE_SECONDS * 4;
const TOTAL_CYCLES = 4;
const TOTAL_SECONDS = CYCLE_SECONDS * TOTAL_CYCLES;

export type BreathingPhase = 'inhale' | 'hold' | 'exhale' | 'holdAgain';

const PHASES: BreathingPhase[] = ['inhale', 'hold', 'exhale', 'holdAgain'];

export interface UseBreathingResult {
  phase: BreathingPhase | null;
  secondsLeft: number;
  cycle: number;
  totalCycles: number;
  /** 0..1 dentro da série completa. */
  progress: number;
  running: boolean;
  paused: boolean;
  done: boolean;
  /** true quando o sistema pede menos animação (desativamos o círculo pulsante). */
  reducedMotion: boolean;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

/**
 * Respiração box 4-4-4-4 (4 ciclos × 4 fases × 4s = 64s) por TIMESTAMP —
 * sobrevive a throttling/suspensão e tem pause/resume sem deriva.
 */
export function useBreathing(): UseBreathingResult {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [pausedElapsed, setPausedElapsed] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [reducedMotion, setReducedMotion] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // prefers-reduced-motion (acessibilidade)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent): void => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const elapsed = startedAt === null ? 0 : Math.max(0, (pausedElapsed ?? now) - startedAt);
  const running = startedAt !== null && pausedElapsed === null;
  const done = elapsed >= TOTAL_SECONDS * 1000;
  const stopped = startedAt === null;

  // tick de display (250ms) apenas enquanto roda — nunca conta tempo
  useEffect(() => {
    if (!running) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }
    intervalRef.current = setInterval(() => setNow(Date.now()), 250);
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [running]);

  const start = useCallback(() => {
    setStartedAt(Date.now());
    setPausedElapsed(null);
    setNow(Date.now());
  }, []);

  const pause = useCallback(() => {
    if (startedAt !== null && pausedElapsed === null) {
      setPausedElapsed(Date.now() - startedAt);
    }
  }, [startedAt, pausedElapsed]);

  const resume = useCallback(() => {
    if (startedAt !== null && pausedElapsed !== null) {
      setStartedAt(Date.now() - pausedElapsed);
      setPausedElapsed(null);
      setNow(Date.now());
    }
  }, [startedAt, pausedElapsed]);

  const stop = useCallback(() => {
    setStartedAt(null);
    setPausedElapsed(null);
  }, []);

  if (done) {
    return {
      phase: null, secondsLeft: 0, cycle: TOTAL_CYCLES, totalCycles: TOTAL_CYCLES,
      progress: 1, running: false, paused: false, done: true, reducedMotion,
      start, pause, resume, stop,
    };
  }

  // parado (nunca iniciado): estado neutro — o círculo mostra o placeholder
  if (stopped) {
    return {
      phase: null, secondsLeft: PHASE_SECONDS, cycle: 1, totalCycles: TOTAL_CYCLES,
      progress: 0, running: false, paused: false, done: false, reducedMotion,
      start, pause, resume, stop,
    };
  }

  const elapsedSec = Math.floor(elapsed / 1000);
  const phase = PHASES[Math.floor(elapsedSec / PHASE_SECONDS) % 4] ?? 'inhale';
  const secondsLeft = PHASE_SECONDS - (elapsedSec % PHASE_SECONDS);
  const cycle = Math.floor(elapsedSec / CYCLE_SECONDS) + 1;

  return {
    phase,
    secondsLeft,
    cycle,
    totalCycles: TOTAL_CYCLES,
    progress: Math.min(1, elapsed / (TOTAL_SECONDS * 1000)),
    running,
    paused: startedAt !== null && pausedElapsed !== null,
    done: false,
    reducedMotion,
    start,
    pause,
    resume,
    stop,
  };
}
