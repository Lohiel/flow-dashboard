/** Utilidades da página Sono — interpretam o output REAL de `sleep-manager status`. */

export type SleepStatusKind = 'ok' | 'warn' | 'error' | 'idle';

export interface SleepInfo {
  /** true ⇔ shutdown-bedtime.timer aparece na lista de timers (gerenciador habilitado). */
  enabled: boolean;
  /** Próximo desligamento: epoch ms e rótulo "dd/mm HH:MM" (null se desabilitado). */
  nextShutdown: { at: number; label: string } | null;
}

/**
 * Parse do status: habilitado ⇔ a linha do bedtime.timer traz uma data de NEXT.
 *
 * NÃO dá para usar "ativo/inativo": os serviços são oneshot e ficam "inactive"
 * mesmo com timers habilitados — a heurística antiga por substring invertia o
 * semáforo ("inactive" contém "active"; "inativo" contém "ativo").
 */
export function parseSleepStatus(raw: string, now: number = Date.now()): SleepInfo {
  const timerLine = raw.split('\n').find((l) => l.includes('shutdown-bedtime.timer'));
  const m = timerLine?.match(/(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}):\d{2}/);
  let nextShutdown: SleepInfo['nextShutdown'] = null;
  if (m && m[1] && m[2]) {
    // `systemctl list-timers` imprime horário LOCAL; ISO sem offset é lido como local.
    const at = new Date(`${m[1]}T${m[2]}:00`).getTime();
    if (!Number.isNaN(at) && at >= now - 60_000) {
      nextShutdown = {
        at,
        label: `${m[1].slice(8, 10)}/${m[1].slice(5, 7)} ${m[2]}`,
      };
    }
  }
  return { enabled: Boolean(timerLine), nextShutdown };
}

export function inferSleepStatus(raw: string | null): SleepStatusKind {
  if (raw === null || raw.trim() === '') return 'idle';
  return parseSleepStatus(raw).enabled ? 'ok' : 'warn';
}

/** "em 23min" / "em 1h 45min" a partir do epoch do próximo desligamento. */
export function formatCountdown(at: number, now: number = Date.now()): string {
  let s = Math.max(0, Math.round((at - now) / 1000));
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  if (h > 0) return `em ${h}h ${m}min`;
  return `em ${m}min`;
}
