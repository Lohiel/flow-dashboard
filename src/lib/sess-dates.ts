/** Helpers de data da página Sessões — SEMPRE dia LOCAL (não UTC). */

/** Chave de dia LOCAL (YYYY-MM-DD) a partir de um timestamp RFC3339. */
export function localDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '?';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Rótulo do dia: Hoje / Ontem / DD/MM (comparação por dia local). */
export function dayLabel(key: string, now: Date = new Date()): string {
  const hoje = localDayKey(now.toISOString());
  const ontem = localDayKey(new Date(now.getTime() - 86_400_000).toISOString());
  if (key === hoje) return 'Hoje';
  if (key === ontem) return 'Ontem';
  const [, mm, dd] = key.split('-');
  return `${dd ?? '?'}/${mm ?? '?'}`;
}

/** RFC3339 → valor para <input type="datetime-local"> (horário local). */
export function toInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Valor do datetime-local → RFC3339 (ISO com UTC), ou null se inválido. */
export function fromInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
