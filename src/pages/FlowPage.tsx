import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { QuickCloseDialog } from '@/components/QuickCloseDialog';
import { RecoveryDialog } from '@/components/RecoveryDialog';
import { ProjectResources } from '@/components/ProjectResources';
import { StatusDot } from '@/components/StatusDot';
import { api } from '@/lib/api';
import { events } from '@/lib/events';
import { useData } from '@/hooks/useData';
import { useBreathing } from '@/hooks/useBreathing';
import { useTimer } from '@/hooks/useTimer';
import { i18n } from '@/lib/i18n';
import { readMiniPrefs } from '@/lib/mini-prefs';
import { elapsedOf, fmtElapsed, fmtHHMM, todaysEntries } from '@/lib/tracker';
import type { Session, Trilha } from '@/types';
import TimerImmersive from '@/components/TimerImmersive';
import { SpotifyPlayer } from '@/components/SpotifyPlayer';
import { selectedFocusPlaylist } from '@/lib/focus-playlists';

const PHASE_LABEL: Record<string, string> = {
  inhale: i18n.breathingInhale,
  hold: i18n.breathingHold,
  exhale: i18n.breathingExhale,
  holdAgain: i18n.breathingHoldAgain,
};

const RECOVERY_THRESHOLD_MS = 3 * 60 * 60 * 1000;

function trilhaDefault(trilhas: Trilha[]): string {
  return trilhas[0]?.nome ?? 'Técnica';
}

function fmtClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const trilhaCores: Record<string, string> = {
  Acadêmica: '#7aa2f7',
  Técnica: '#bb9af7',
  Mental: '#7dcfff',
  Física: '#9ece6a',
  Social: '#e0af68',
};

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function FlowPage({ flowStartTick = 0 }: { flowStartTick?: number }) {
  // settings
  const settings = useData(api.getSettings);
  const [durationChoice, setDurationChoice] = useState<number | null>(() => {
    const saved = Number(localStorage.getItem('fd.focusMinutes'));
    return [10, 25, 50].includes(saved) ? saved : null;
  });
  const flowMinutes = durationChoice ?? settings.data?.flow_minutes ?? 50;

  // breathing
  const breathing = useBreathing();

  // micro-task
  const micro = useData(api.readMicroTask, 10_000);
  const microRefetch = micro.refetch;
  const [taskInput, setTaskInput] = useState('');
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [trackingMode, setTrackingMode] = useState<'manual' | 'flow'>('manual');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [tagInput, setTagInput] = useState<string | null>(null);

  // focus timer — SINGLE INSTANCE
  const timer = useTimer('fd.flowTimer', flowMinutes);
  const { endsAt, isPaused, remaining, reset: resetTimer } = timer;

  // sessions
  const [range] = useState(() => ({
    inicio: new Date(Date.now() - 30 * 86_400_000).toISOString(),
    fim: new Date(Date.now() + 86_400_000).toISOString(),
  }));
  const recentFetcher = useCallback(() => api.listSessions(range.inicio, range.fim), [range.inicio, range.fim]);
  const recent = useData(recentFetcher, 15_000);
  const resume = useData(api.getResumeSessions, 15_000);
  const recentReload = recent.refetch;
  const resumeReload = resume.refetch;
  const recentRefetch = useCallback(() => { recentReload(); resumeReload(); }, [recentReload, resumeReload]);
  const links = useData(api.getProjectLinks, 30_000);
  const [resourceError, setResourceError] = useState('');
  const trilhas = useData(api.getTrilhas);
  const active = useData(api.getActiveSession, 10_000);
  const activeRefetch = active.refetch;

  const lastStopped = useMemo(() => {
    const paradas = (recent.data ?? []).filter((s) => s.ended_at !== null);
    return paradas.length > 0
      ? paradas.reduce((a, b) => (Date.parse(b.started_at) > Date.parse(a.started_at) ? b : a))
      : resume.data?.[0] ?? null;
  }, [recent.data, resume.data]);
  const resumeChoices = resume.data ?? [];
  const trilhaAtual = selectedCategory || lastStopped?.trilha || trilhaDefault(trilhas.data ?? []);
  const tagAtual = tagInput ?? lastStopped?.tag ?? '';
  const linkFor = (project: string) => links.data?.find((link) => link.project.toLocaleLowerCase() === project.toLocaleLowerCase());
  /** Cor da trilha consultando o backend (trilhas.json); fallback: mapa local. */
  const corDe = useCallback(
    (nome: string): string =>
      trilhas.data?.find((t) => t.nome === nome)?.cor ?? trilhaCores[nome] ?? '#7aa2f7',
    [trilhas.data],
  );
  const [sessBusy, setSessBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Session | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // fechamento rápido: sessão JÁ encerrada aguardando avaliação opcional
  const [quickClose, setQuickClose] = useState<Session | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  useEffect(() => setQuickError(null), [quickClose?.id]);
  // recuperação de sessão ativa órfã (>3h)
  const [recovery, setRecovery] = useState<Session | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const recoveryCheckedRef = useRef(false);
  const sessionList = useMemo(() => recent.data ?? [], [recent.data]);
  const activeSession = active.data ?? null;

  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    if (!activeSession) return;
    const id = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeSession]);

  const startOfToday = new Date(nowTs).setHours(0, 0, 0, 0);
  const todays = useMemo(() => todaysEntries(sessionList, startOfToday), [sessionList, startOfToday]);
  const weeklyAdvances = useMemo(() => sessionList
    .filter((s) => s.ended_at && s.resultado?.trim() && Date.parse(s.ended_at) >= nowTs - 7 * 86_400_000)
    .sort((a, b) => Date.parse(b.ended_at ?? '') - Date.parse(a.ended_at ?? ''))
    .slice(0, 5), [sessionList, nowTs]);

  // Collapsible sections state
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);

  const startSession = useCallback(
    (trilha: string, tag: string | null, alvo: string | null, origem: 'flow' | 'manual'): void => {
      if (sessBusy || activeSession || timer.isRunning || timer.isPaused) return;
      setSessBusy(true);
      setSessionError(null);
      api
        .startSession(trilha, tag, alvo, origem)
        .then(() => { setTaskInput(''); setTagInput(tag ?? ''); setSelectedCategory(trilha); })
        .catch((e: unknown) => setSessionError(errText(e)))
        .finally(() => {
          setSessBusy(false);
          recentRefetch();
          activeRefetch();
        });
    },
    [recentRefetch, activeRefetch, sessBusy, activeSession, timer],
  );

  const stopSession = useCallback((): void => {
    setSessBusy(true);
    api
      .stopSession()
      .then((encerrada) => setQuickClose(encerrada))
      .catch((e: unknown) => setSessionError(errText(e)))
      .finally(() => {
        setSessBusy(false);
        recentRefetch();
        activeRefetch();
      });
  }, [recentRefetch, activeRefetch]);

  const quickCloseSave = useCallback(
    (resultado: string | null, proximoPasso: string | null, foco: number | null, flow: number | null, distracoes: number | null): void => {
      if (!quickClose) return;
      setQuickBusy(true);
      setQuickError(null);
      api
        .updateSession(quickClose.id, { resultado, foco, flow, distracoes, proximo_passo: proximoPasso })
        .then(() => setQuickClose(null))
        .catch((e: unknown) => setQuickError(`Não foi possível guardar: ${errText(e)}`))
        .finally(() => {
          setQuickBusy(false);
          recentRefetch();
        });
    },
    [quickClose, recentRefetch],
  );

  const confirmDelete = useCallback((): void => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    api
      .deleteSession(deleteTarget.id)
      .then(() => setDeleteTarget(null))
      .catch((e: unknown) => console.warn('falha ao excluir sessão:', e))
      .finally(() => {
        setDeleteBusy(false);
        recentRefetch();
        activeRefetch();
      });
  }, [deleteTarget, recentRefetch, activeRefetch]);

  useEffect(() => {
    if (recoveryCheckedRef.current) return;
    const s = active.data;
    if (s === undefined) return;
    recoveryCheckedRef.current = true;
    if (s !== null) {
      const idade = Date.now() - Date.parse(s.started_at);
      if (!Number.isNaN(idade) && idade > RECOVERY_THRESHOLD_MS) setRecovery(s);
    }
  }, [active.data]);

  const recoveryAdjust = useCallback((): void => {
    if (!recovery) return;
    setRecoveryBusy(true);
    api
      .stopSession()
      .then((encerrada) => setQuickClose(encerrada))
      .catch((e: unknown) => console.warn('falha ao encerrar sessão órfã:', e))
      .finally(() => {
        setRecoveryBusy(false);
        setRecovery(null);
        recentRefetch();
        activeRefetch();
      });
  }, [recovery, recentRefetch, activeRefetch]);

  const recoveryDiscard = useCallback((): void => {
    if (!recovery) return;
    setRecoveryBusy(true);
    api
      .deleteSession(recovery.id)
      .catch((e: unknown) => console.warn('falha ao descartar sessão órfã:', e))
      .finally(() => {
        setRecoveryBusy(false);
        setRecovery(null);
        recentRefetch();
        activeRefetch();
      });
  }, [recovery, recentRefetch, activeRefetch]);

  const startFocus = useCallback((): void => {
    if (sessBusy || timer.isRunning || timer.isPaused) return;
    setSessBusy(true);
    setSessionError(null);
    const task = taskInput.trim() || micro.data?.trim() || null;
    const begin = async (): Promise<void> => {
      if (taskInput.trim()) {
        await api.writeMicroTask(taskInput.trim());
        setTaskInput('');
        microRefetch();
      }
      await api.startSession(trilhaAtual, tagAtual.trim() || null, task || 'Sessão de foco', 'flow');
      timer.start();
      const playlist = selectedFocusPlaylist();
      if (playlist) void api.spotifyPlayPlaylist(playlist).catch((e: unknown) => setSessionError(`Foco iniciado, mas a playlist não tocou: ${errText(e)}`));
      const prefs = readMiniPrefs();
      if (prefs.enabled && prefs.autoShow) void api.miniTimerShow().catch(() => {});
      recentRefetch();
      activeRefetch();
    };
    void begin().catch((e: unknown) => setSessionError(errText(e))).finally(() => setSessBusy(false));
  }, [sessBusy, timer, taskInput, micro.data, microRefetch, trilhaAtual, tagAtual, recentRefetch, activeRefetch]);

  const stopFocusSession = useCallback(async (): Promise<void> => {
    setSessionError(null);
    try {
      const atual = await api.getActiveSession();
      if (atual && atual.origem === 'flow') {
        const encerrada = await api.stopSession();
        setQuickClose(encerrada);
      }
      timer.stop();
    } catch (e: unknown) {
      setSessionError(errText(e));
    } finally {
      recentRefetch();
      activeRefetch();
    }
  }, [timer, recentRefetch, activeRefetch]);

  const [isImmersive, setIsImmersive] = useState(false);
  const enterImmersive = useCallback((): void => {
    setIsImmersive(true);
    void api.toggleFullscreen().catch(() => {});
  }, []);
  const exitImmersive = useCallback((): void => {
    setIsImmersive(false);
    void api.toggleFullscreen().catch(() => {});
  }, []);

  const registeredRef = useRef<number>(0);
  useEffect(() => {
    if (endsAt !== null && !isPaused && remaining <= 0) {
      const stamp = endsAt;
      if (registeredRef.current === stamp) return;
      registeredRef.current = stamp;
      void (async () => {
        try {
          const atual = await api.getActiveSession();
          if (atual && atual.origem === 'flow') {
            const encerrada = await api.stopSession();
            setQuickClose(encerrada);
          }
        } catch (e: unknown) {
          setSessionError(errText(e));
          return;
        } finally {
          // Atualiza o registro antes de comunicar a conclusão.
          recentRefetch();
          activeRefetch();
        }
        resetTimer();
        void api.notify(i18n.timerCompleted, i18n.timerFlowCompleted).catch(() => {});
      })();
    }
  }, [endsAt, isPaused, remaining, resetTimer, recentRefetch, activeRefetch]);

  useEffect(() => {
    const op = endsAt === null ? 'stop' : timer.pausedAt !== null ? 'pause' : 'start';
    void api.timerRemote(op).catch(() => {});
  }, [endsAt, timer.pausedAt]);

  useEffect(() => {
    const onRemote = (e: Event): void => {
      const op = (e as CustomEvent<string>).detail;
      if (op === 'stop') {
        if (timer.isRunning || timer.isPaused) timer.stop();
        recentRefetch();
        activeRefetch();
      } else if (op === 'pause') {
        timer.pause();
      } else if (op === 'resume') {
        timer.resume();
      }
    };
    window.addEventListener('fd:timer-remote', onRemote);
    return () => window.removeEventListener('fd:timer-remote', onRemote);
  }, [timer, recentRefetch, activeRefetch]);

  const abandon = useCallback((): void => {
    void stopFocusSession();
  }, [stopFocusSession]);

  useEffect(() => {
    if (!isImmersive) return;
    if (endsAt === null || (endsAt !== null && !isPaused && remaining <= 0)) exitImmersive();
  }, [isImmersive, endsAt, isPaused, remaining, exitImmersive]);

  useEffect(() => {
    if (flowStartTick > 0) {
      startFocus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowStartTick]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    events
      .onMicroTaskChanged(() => microRefetch())
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, [microRefetch]);

  const saveTask = (): void => {
    setTaskBusy(true);
    setTaskError(null);
    api
      .writeMicroTask(taskInput.trim())
      .then(() => {
        setTaskInput('');
        microRefetch();
      })
      .catch((e: unknown) => setTaskError(errText(e)))
      .finally(() => setTaskBusy(false));
  };

  const [envResetOut, setEnvResetOut] = useState<string | null>(null);
  const [envResetErr, setEnvResetErr] = useState<string | null>(null);
  const [envResetBusy, setEnvResetBusy] = useState(false);
  const [ritualMsg, setRitualMsg] = useState<string | null>(null);
  const [ritualErr, setRitualErr] = useState<string | null>(null);

  const runEnvReset = (): void => {
    setEnvResetBusy(true);
    setEnvResetErr(null);
    api
      .runEnvReset()
      .then(setEnvResetOut)
      .catch((e: unknown) => setEnvResetErr(errText(e)))
      .finally(() => setEnvResetBusy(false));
  };

  const runRitual = (): void => {
    setRitualErr(null);
    api
      .startRitualEntrada()
      .then(setRitualMsg)
      .catch((e: unknown) => setRitualErr(errText(e)));
  };

  if (isImmersive) {
    return (
      <TimerImmersive
        timer={timer}
        flowMinutes={flowMinutes}
        microTask={micro.data}
        onExitImmersive={exitImmersive}
        onStop={abandon}
      />
    );
  }

  const isTimerRunning = timer.isRunning;
  const isTimerPaused = timer.isPaused;
  const timerFraction = endsAt !== null ? Math.min(1, Math.max(0, remaining / (flowMinutes * 60))) : 0;
  const timerPct = Math.floor((1 - timerFraction) * 100);
  const beginActivity = (): void => {
    if (trackingMode === 'flow') startFocus();
    else startSession(trilhaAtual, tagAtual.trim() || null, taskInput.trim() || 'Atividade sem descrição', 'manual');
  };

  return (
    <div className="page-shell mx-auto flex max-w-4xl flex-col gap-6 pb-6 pt-4">
      {/* Page Header */}
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-[length:var(--text-2xl)] font-semibold text-[rgb(var(--color-fg-primary))] tracking-tight">
            {i18n.flowTitle}
          </h1>
          <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
            {i18n.flowDescription}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusDot
            status={activeSession ? 'running' : timer.isRunning ? 'running' : timer.isPaused ? 'paused' : 'idle'}
            size="sm"
            customLabel={activeSession ? 'Sessão ativa' : timer.isRunning ? 'Foco rodando' : timer.isPaused ? 'Foco pausado' : 'Parado'}
          />
        </div>
      </header>

      {/* PRIMARY ACTION AREA — Idle vs Running */}
      {sessionError && <ErrorState message={`Não foi possível iniciar ou encerrar a sessão: ${sessionError}`} />}
      {resourceError && <ErrorState message={resourceError} />}
      {resume.error && <ErrorState message={`Não foi possível carregar a retomada: ${resume.error}`} onRetry={resume.refetch} />}
      {(!activeSession && !timer.isRunning && !timer.isPaused) ? (
        /* ===== IDLE STATE: One clear primary action ===== */
        <>
        {resumeChoices.length > 0 && <Card variant="elevated" title="Continue de onde parou">
          <div className="flex flex-col divide-y divide-[rgb(var(--color-border))]">
            {resumeChoices.map((s) => <div key={s.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">{s.tag || 'Atividade recente'} · {s.trilha}</p>
                <p className="font-medium text-[length:var(--text-sm)]">{s.alvo || s.proximo_passo}</p>
                {s.resultado && <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">Onde parou: {s.resultado}</p>}
                {s.proximo_passo && <p className="mt-1 text-[length:var(--text-sm)]">Próxima ação: {s.proximo_passo}</p>}
                {s.tag && <ProjectResources project={s.tag} link={linkFor(s.tag)} onSaved={links.refetch} onError={setResourceError} />}
                {!s.proximo_passo && <Button variant="ghost" size="sm" onClick={() => setQuickClose(s)}>Anotar próxima ação</Button>}
              </div>
              <Button disabled={sessBusy || active.loading || !!active.error} onClick={() => startSession(s.trilha, s.tag, s.proximo_passo?.trim() || s.alvo, 'manual')}>Continuar</Button>
            </div>)}
          </div>
        </Card>}
        <Card variant={resumeChoices.length > 0 ? 'bordered' : 'elevated'}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary-subtle))] text-[length:var(--text-lg)] font-bold text-[rgb(var(--color-primary))]" aria-hidden="true">
                  &gt;_
                </span>
                <div className="min-w-0">
                  <h2 className="text-[length:var(--text-lg)] font-semibold text-[rgb(var(--color-fg-primary))]">
                    {resumeChoices.length > 0 ? 'Começar outra coisa' : 'Em que você vai trabalhar?'}
                  </h2>
                  <p className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
                    {trackingMode === 'flow' ? `${flowMinutes} minutos planejados de foco` : 'Comece sem contagem regressiva. Registre o avanço ao terminar.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <label className="mt-5 block text-[length:var(--text-sm)]" htmlFor="flow-next-action">Qual é a próxima ação concreta?</label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input id="flow-next-action" type="text" maxLength={500} list="recent-activities" value={taskInput} onChange={(e) => setTaskInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') beginActivity(); }} placeholder="Ex.: revisar a introdução do artigo" className="min-w-[220px] flex-1 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-3 py-2 text-[length:var(--text-base)]" />
            <datalist id="recent-activities">{[...new Set(sessionList.map(s => s.alvo).filter(Boolean))].slice(0, 8).map(task => <option key={task} value={task ?? ''} />)}</datalist>
            <Button size="lg" disabled={sessBusy || active.loading || !!active.error} onClick={beginActivity}>{sessBusy ? 'Iniciando…' : 'Começar agora'}</Button>
            {trackingMode === 'manual' && <Button variant="secondary" size="lg" disabled={sessBusy || active.loading || !!active.error} onClick={startFocus}>Iniciar foco</Button>}
          </div>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <label>Projeto <span className="text-[rgb(var(--color-fg-secondary))]">(opcional)</span><input className="ml-2 w-40 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] p-2" value={tagAtual} list="recent-projects" maxLength={100} onChange={e => setTagInput(e.target.value)} /></label>
            <datalist id="recent-projects">{[...new Set(sessionList.map((s) => s.tag).filter(Boolean))].map((tag) => <option key={tag} value={tag ?? ''} />)}</datalist>
          </div>
          <details className="mt-3 text-[length:var(--text-sm)]">
            <summary className="cursor-pointer text-[rgb(var(--color-fg-secondary))]">Opções da sessão</summary>
            <div className="mt-2 flex flex-wrap items-end gap-3">
            <label>Modo<select className="ml-2 rounded-md bg-[rgb(var(--color-bg-primary))] p-2" value={trackingMode} onChange={e => setTrackingMode(e.target.value as 'manual' | 'flow')}><option value="manual">Só começar</option><option value="flow">Com limite de tempo</option></select></label>
            {trackingMode === 'flow' && <div role="group" aria-label="Duração do foco" className="flex items-center gap-1">
              <span>Duração</span>
              {[10, 25, 50].map((minutes) => <button key={minutes} type="button" aria-pressed={flowMinutes === minutes} onClick={() => { setDurationChoice(minutes); localStorage.setItem('fd.focusMinutes', String(minutes)); }} className={`rounded-[var(--radius-sm)] border px-2 py-1.5 ${flowMinutes === minutes ? 'border-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary-subtle))] text-[rgb(var(--color-primary))]' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-secondary))] text-[rgb(var(--color-fg-secondary))]'}`}>{minutes} min</button>)}
            </div>}
            <label>Categoria<select className="ml-2 rounded-md bg-[rgb(var(--color-bg-primary))] p-2" value={trilhaAtual} onChange={e => setSelectedCategory(e.target.value)}>{(trilhas.data ?? []).map(t => <option key={t.nome} value={t.nome}>{t.nome}</option>)}</select></label>
            </div>
          </details>
          {active.error && <ErrorState message={active.error} onRetry={activeRefetch} />}
        </Card>
        <SpotifyPlayer />
        </>
      ) : (
        /* ===== RUNNING STATE: Timer prominent, minimal controls ===== */
        <>
          {/* Micro-task display (if set) */}
          {trackingMode === 'flow' && micro.data && (
            <div className="flex items-center gap-3 rounded-lg bg-[rgb(var(--color-bg-tertiary))] p-3" role="status" aria-live="polite">
              <svg className="shrink-0 h-5 w-5 text-[rgb(var(--color-primary))]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
              <span className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-primary))] truncate flex-1">
                {micro.data}
              </span>
              <Button variant="ghost" size="sm" onClick={() => { setTaskInput(micro.data || ''); microRefetch(); }}>
                Editar
              </Button>
            </div>
          )}

          {/* Main Timer Card */}
          {(isTimerRunning || isTimerPaused) && <Card variant="elevated" className="bg-[rgb(var(--color-bg-secondary))]">
            <div className="flex flex-col items-center gap-4 py-2">
              <div className="w-full max-w-md text-center">
                <p className="text-[length:var(--text-xs)] uppercase tracking-[0.16em] text-[rgb(var(--color-fg-secondary))]">{isTimerPaused ? 'FOCO PAUSADO' : 'TEMPO RESTANTE'}</p>
                <p className="mt-2 font-mono text-[clamp(3.5rem,9vw,5.5rem)] font-semibold leading-none tabular-nums text-[rgb(var(--color-primary))]" role="timer" aria-label={`${fmtClock(remaining)} restantes`} aria-live="off">{fmtClock(remaining)}</p>
                <div className="mt-5 h-1 w-full overflow-hidden rounded-[var(--radius-sm)] bg-[rgb(var(--color-bg-tertiary))]" role="progressbar" aria-label="Progresso do foco" aria-valuenow={timerPct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-[rgb(var(--color-primary))] transition-[width] duration-500" style={{ width: `${timerPct}%` }} />
                </div>
              </div>

              <p className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
                {flowMinutes} minutos de foco · {timerPct}% concluído
              </p>

              {/* Timer Controls — max 3 visible */}
              <div className="flex flex-wrap justify-center gap-2 mt-2">
                {!isTimerRunning && !isTimerPaused && (
                  <Button variant="primary" size="lg" onClick={startFocus}>
                    Iniciar foco
                  </Button>
                )}
                {isTimerRunning && (
                  <>
                    <Button variant="secondary" size="lg" onClick={timer.pause}>
                      Pausar
                    </Button>
                    <Button variant="secondary" size="lg" onClick={abandon}>
                      Encerrar sessão
                    </Button>
                  </>
                )}
                {isTimerPaused && (
                  <>
                    <Button variant="primary" size="lg" onClick={timer.resume}>
                      Retomar
                    </Button>
                    <Button variant="secondary" size="lg" onClick={abandon}>
                      Encerrar sessão
                    </Button>
                  </>
                )}
                {(isTimerRunning || isTimerPaused) && (
                  <>
                    <Button variant="secondary" onClick={enterImmersive}>
                      Imersivo
                    </Button>
                    <Button variant="secondary" onClick={() => void api.miniTimerShow().catch(() => {})}>
                      Mini timer
                    </Button>
                  </>
                )}
                {!isTimerRunning && !isTimerPaused && (
                  <Button variant="secondary" onClick={() => void api.miniTimerShow().catch(() => {})}>
                    Mini timer
                  </Button>
                )}
              </div>
            </div>
            {activeSession && <p className="mt-3 text-center text-sm text-[rgb(var(--color-fg-secondary))]">{activeSession.alvo} · Tempo registrado: {fmtElapsed(elapsedOf(activeSession, nowTs))} (inclui pausas do regressivo)</p>}
            {activeSession?.tag && <ProjectResources project={activeSession.tag} link={linkFor(activeSession.tag)} onSaved={links.refetch} onError={setResourceError} />}
          </Card>}

          <SpotifyPlayer />
          {/* Active Session Tracker (if different from focus timer) */}
          {activeSession && !(activeSession.origem === 'flow' && (isTimerRunning || isTimerPaused)) && (
            <Card title="Atividade em andamento">
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <StatusDot status="running" size="md" customLabel="Rodando" />
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-medium text-[length:var(--text-sm)] text-[rgb(var(--color-fg-primary))]">
                      {activeSession.alvo ?? activeSession.trilha}
                    </p>
                    <p className="flex items-center gap-2 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                      <span
                        className="rounded px-1.5 py-0.5 text-[length:var(--text-xs)] font-medium"
                        style={{ backgroundColor: `${corDe(activeSession.trilha)}22`, color: corDe(activeSession.trilha) }}
                      >
                        {activeSession.trilha}
                      </span>
                      {activeSession.tag && (
                        <span className="text-[length:var(--text-xs)]">{activeSession.tag}</span>
                      )}
                      <span className="text-[length:var(--text-xs)]">início {fmtHHMM(activeSession.started_at)}</span>
                    </p>
                  </div>
                  <span className="shrink-0 tabular-nums text-3xl font-semibold" aria-live="off">
                    {fmtElapsed(elapsedOf(activeSession, nowTs))}
                  </span>
                </div>
                <Button variant="secondary" disabled={sessBusy} onClick={stopSession} className="w-full sm:w-auto">
                  Encerrar atividade
                </Button>
                {activeSession.tag && <ProjectResources project={activeSession.tag} link={linkFor(activeSession.tag)} onSaved={links.refetch} onError={setResourceError} />}
              </div>
            </Card>
          )}
        </>
      )}

      {!activeSession && !timer.isRunning && !timer.isPaused && <Card variant="bordered" title="O que avançou nesta semana">
        {weeklyAdvances.length > 0 ? <ul className="space-y-2">
          {weeklyAdvances.map((s) => <li key={s.id} className="text-[length:var(--text-sm)]">
            <span className="font-medium">{s.tag || s.alvo || s.trilha}</span>
            <span className="text-[rgb(var(--color-fg-secondary))]"> · {s.resultado}</span>
          </li>)}
        </ul> : <p className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">Ao encerrar uma atividade, anote onde parou. Os avanços aparecem aqui.</p>}
      </Card>}

      {/* Collapsible Sections */}
      <div className="flex flex-col gap-3">
        {/* Breathing — Collapsible */}
        <Card
          variant="bordered"
          title={<>
            <span>{i18n.breathingSection}</span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto shrink-0"
              onClick={() => setBreathingOpen(!breathingOpen)}
              aria-expanded={breathingOpen}
              aria-controls="breathing-panel"
            >
              {breathingOpen ? 'Ocultar' : 'Mostrar'}
            </Button>
          </>}
        >
          <div id="breathing-panel" hidden={!breathingOpen} className="max-h-[28rem] overflow-y-auto">
            <div className="flex flex-col items-center gap-3 py-2">
              <div
                aria-live="polite"
                className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary-subtle))] text-center"
                style={
                  breathing.running && !breathing.reducedMotion
                    ? { transform: `scale(${1 + 0.3 * ((4 - breathing.secondsLeft) / 4)})`, transition: 'transform 1s linear' }
                    : undefined
                }
              >
                {breathing.phase ? (
                  <div>
                    <p className="text-[length:var(--text-xs)] font-semibold text-[rgb(var(--color-primary))]">{PHASE_LABEL[breathing.phase]}</p>
                    <p className="text-[length:var(--text-xl)] font-bold text-[rgb(var(--color-primary))]">{breathing.secondsLeft}</p>
                  </div>
                ) : (
                  <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">4-4-4-4</p>
                )}
              </div>
              <p className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]" aria-live="polite">
                {i18n.breathingCycle} {breathing.cycle}/{breathing.totalCycles}
              </p>
              <div className="flex gap-2">
                {!breathing.running && !breathing.paused && (
                  <Button variant="primary" onClick={breathing.start}>Iniciar respiração</Button>
                )}
                {breathing.running && <Button variant="secondary" onClick={breathing.pause}>Pausar</Button>}
                {breathing.paused && <Button variant="primary" onClick={breathing.resume}>Retomar</Button>}
                {(breathing.running || breathing.paused) && <Button variant="secondary" onClick={breathing.stop}>Parar</Button>}
              </div>
            </div>
          </div>
        </Card>

        {/* History — Collapsible */}
        <Card
          variant="bordered"
          title={<>
            <span>{i18n.trackerHistoryTitle} ({todays.length})</span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto shrink-0"
              onClick={() => setHistoryOpen(!historyOpen)}
              aria-expanded={historyOpen}
              aria-controls="history-panel"
            >
              {historyOpen ? 'Ocultar' : 'Mostrar'}
            </Button>
          </>}
        >
          <div id="history-panel" hidden={!historyOpen} className="max-h-[28rem] overflow-y-auto">
            {todays.length === 0 ? (
              <EmptyState
                icon="⏱"
                message={i18n.trackerHistoryEmpty}
                hint={i18n.trackerHistoryHint}
              />
            ) : (
              <ul className="flex flex-col divide-y divide-[rgb(var(--color-border))]">
                {todays.map((s) => {
                  const running = s.ended_at === null;
                  const cor = corDe(s.trilha);
                  return (
                    <li key={s.id} className="flex items-center gap-2 py-2 text-[length:var(--text-sm)]">
                      {running ? (
                        <StatusDot status="running" size="sm" showLabel={false} />
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="shrink-0 p-1"
                          title={`Retomar "${s.alvo ?? s.trilha}"`}
                          aria-label={`Retomar ${s.alvo ?? s.trilha}`}
                          disabled={sessBusy}
                          onClick={() => startSession(s.trilha, s.tag, s.alvo, 'manual')}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                            <polygon points="5 3 19 12 5 21 5 3" />
                          </svg>
                        </Button>
                      )}
                      <span className="min-w-0 flex-1 truncate" title={s.alvo ?? ''}>
                        {s.alvo ?? <span className="text-[rgb(var(--color-fg-secondary))]">{s.trilha}</span>}
                      </span>
                      <span className="shrink-0 rounded px-1.5 py-0.5 text-[length:var(--text-xs)] font-medium" style={{ backgroundColor: `${cor}22`, color: cor }}>
                        {s.trilha}
                      </span>
                      {s.tag && <span className="shrink-0 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">{s.tag}</span>}
                      <span className="shrink-0 tabular-nums text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">{fmtHHMM(s.started_at)}</span>
                      <span className={`shrink-0 tabular-nums font-medium ${running ? 'text-[rgb(var(--color-success))]' : 'text-[rgb(var(--color-fg-primary))]'}`}>
                        {fmtElapsed(elapsedOf(s, nowTs))}
                      </span>
                      {!running && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="shrink-0 p-1 text-[rgb(var(--color-danger))] hover:bg-[rgb(var(--color-danger-subtle))]"
                          title="Excluir sessão"
                          aria-label={`Excluir ${s.alvo ?? s.trilha}`}
                          disabled={sessBusy}
                          onClick={() => setDeleteTarget(s)}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        {/* System Actions — Collapsible */}
        <Card
          variant="bordered"
          title={<>
            <span>Ambiente</span>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto shrink-0"
              onClick={() => setSystemOpen(!systemOpen)}
              aria-expanded={systemOpen}
              aria-controls="system-panel"
            >
              {systemOpen ? 'Ocultar' : 'Mostrar'}
            </Button>
          </>}
        >
          <div id="system-panel" hidden={!systemOpen} className="max-h-[28rem] overflow-y-auto">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={envResetBusy} onClick={runEnvReset}>
                {envResetBusy ? 'Executando…' : i18n.prepareEnvironment}
              </Button>
              <Button variant="secondary" onClick={runRitual}>
                {i18n.entryRitual}
              </Button>
            </div>
            {ritualMsg && <p className="mt-3 text-[length:var(--text-sm)] text-[rgb(var(--color-success))]" role="status">{ritualMsg}</p>}
            {ritualErr && <div className="mt-3"><ErrorState message={ritualErr} /></div>}
            {envResetErr && <div className="mt-3"><ErrorState message={envResetErr} /></div>}
            {envResetOut !== null && (
              <pre className="mt-3 max-h-48 overflow-auto rounded-md bg-[rgb(var(--color-bg-primary))] p-2 font-mono text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                {envResetOut}
              </pre>
            )}
          </div>
        </Card>
      </div>

      {/* Micro-task Input (when not idle) */}
      {(activeSession || timer.isRunning || timer.isPaused) && (
        <Card title={i18n.microtaskSection} variant="bordered">
          <div className="flex flex-col gap-3">
            {micro.data ? (
              <p className="rounded-md bg-[rgb(var(--color-bg-tertiary))] px-3 py-2 text-[length:var(--text-sm)]" aria-live="polite">
                {micro.data}
              </p>
            ) : (
              <EmptyState
                icon=">_"
                message="Nenhuma micro-tarefa definida"
                hint="Defina a menor ação concreta do próximo bloco de foco."
              />
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={taskInput}
                onChange={(e) => setTaskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && taskInput.trim() && !taskBusy) saveTask();
                }}
                maxLength={500}
                placeholder="Nova micro-tarefa…"
                aria-label="Nova micro-tarefa"
                className="min-w-0 flex-1 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-3 py-2 text-[length:var(--text-sm)] outline-none focus:border-[rgb(var(--color-primary))] focus:ring-2 focus:ring-[rgb(var(--color-primary))]/20"
              />
              <Button variant="primary" disabled={!taskInput.trim() || taskBusy} onClick={saveTask}>
                Salvar
              </Button>
            </div>
            {taskError && <ErrorState message={taskError} />}
          </div>
        </Card>
      )}

      {/* Dialogs */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={i18n.trackerDeleteTitle}
        message={`${i18n.trackerDeleteMsg}${deleteTarget ? `\n"${deleteTarget.alvo ?? deleteTarget.trilha}"` : ''}`}
        busy={deleteBusy}
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
      <QuickCloseDialog
        open={quickClose !== null}
        session={quickClose}
        busy={quickBusy}
        error={quickError}
        onSave={quickCloseSave}
        onClose={() => setQuickClose(null)}
      />
      <RecoveryDialog
        open={recovery !== null}
        session={recovery}
        busy={recoveryBusy}
        onKeep={() => setRecovery(null)}
        onAdjust={recoveryAdjust}
        onDiscard={recoveryDiscard}
      />
    </div>
  );
}
