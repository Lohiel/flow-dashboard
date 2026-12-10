import { useMemo, useState } from 'react';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import type { Session } from '@/types';

function currentWeekKey(): string {
  const date = new Date();
  const weekday = (date.getDay() + 6) % 7;
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - weekday);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function WeeklyReview({ sessions }: { sessions: Session[] }) {
  const [key] = useState(() => `fd.weeklyReview.${currentWeekKey()}`);
  const [answer, setAnswer] = useState(() => localStorage.getItem(key) ?? '');
  const [draft, setDraft] = useState(answer);
  const advances = useMemo(() => sessions
    .filter((s) => s.ended_at && s.resultado?.trim() && Date.parse(s.ended_at) >= Date.now() - 7 * 86_400_000)
    .sort((a, b) => Date.parse(b.ended_at ?? '') - Date.parse(a.ended_at ?? ''))
    .slice(0, 3), [sessions]);

  return <Card title="Revisão da semana">
    <p className="text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">O que avançou:</p>
    {advances.length > 0 ? <ul className="mt-2 space-y-1 text-[length:var(--text-sm)]">
      {advances.map((s) => <li key={s.id}>{s.tag || s.alvo || s.trilha}: {s.resultado}</li>)}
    </ul> : <p className="mt-2 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">Os avanços registrados ao encerrar sessões aparecerão aqui.</p>}
    <label className="mt-4 flex flex-col gap-2 text-[length:var(--text-sm)]">O que ajudaria na próxima semana?
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} rows={2} className="w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] p-2" placeholder="Uma mudança pequena que você gostaria de experimentar" />
    </label>
    <div className="mt-2 flex items-center gap-3">
      <Button size="sm" onClick={() => { const value = draft.trim(); localStorage.setItem(key, value); setAnswer(value); }}>Guardar reflexão</Button>
      {answer && <span className="text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">Guardada nesta semana</span>}
    </div>
  </Card>;
}
