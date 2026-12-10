/**
 * Helpers do rastreador de tempo (referência: Toggl Track).
 * Funções puras — formatos e filtros usados pela FlowPage.
 */

/** Cronômetro crescente: "12:34" ou "1:02:34" (sempre com segundos). */
export function fmtElapsed(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Duração compacta para resumos: "1h 05min" / "42min" / "0min". */
export function fmtDur(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min`;
}

/** "HH:MM" local a partir de ISO; entrada inválida → "--:--". */
export function fmtHHMM(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '--:--';
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface ElapsedLike {
  started_at: string;
  ended_at: string | null;
  duration_secs: number;
}

/**
 * Duração por WALL CLOCK: started_at → ended_at (ou agora, se aberto).
 * Nunca depende do JS para o tempo real — Date.now()/parse são só a leitura.
 * Timestamps inválidos caem na duração persistida; resultado nunca negativo.
 */
export function elapsedOf(e: ElapsedLike, nowTs: number): number {
  const start = Date.parse(e.started_at);
  if (Number.isNaN(start)) return Math.max(0, e.duration_secs);
  const end = e.ended_at !== null ? Date.parse(e.ended_at) : nowTs;
  if (Number.isNaN(end)) return Math.max(0, e.duration_secs);
  return Math.max(0, Math.floor((end - start) / 1000));
}

/** Filtra registros iniciados hoje (>= startOfToday) e ordena do mais recente. */
export function todaysEntries<T extends ElapsedLike>(list: T[], startOfToday: number): T[] {
  return list
    .filter((e) => {
      const ts = Date.parse(e.started_at);
      return !Number.isNaN(ts) && ts >= startOfToday;
    })
    .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
}

/** Soma das durações (por elapsedOf) de uma lista de registros. */
export function sumElapsed<T extends ElapsedLike>(list: T[], nowTs: number): number {
  return list.reduce((acc, e) => acc + elapsedOf(e, nowTs), 0);
}

/** Somente a parte do registro dentro do intervalo, sem atribuir ontem a hoje. */
export function elapsedInRange(e: ElapsedLike, from: number, to: number, now: number): number {
  const start = Date.parse(e.started_at);
  const end = e.ended_at ? Date.parse(e.ended_at) : now;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.floor((Math.min(end, to, now) - Math.max(start, from)) / 1000));
}
