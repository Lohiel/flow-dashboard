import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import Select from '@/components/ui/Select';
import { StatusDot } from '@/components/StatusDot';
import { api } from '@/lib/api';
import { useData } from '@/hooks/useData';
import { fmtDur, fmtHHMM } from '@/lib/tracker';
import { i18n } from '@/lib/i18n';
import { dayLabel, fromInput, localDayKey, toInput } from '@/lib/sess-dates';
import type { Session, SessionPatch, Trilha } from '@/types';

interface FormState {
  trilha: string;
  tag: string;
  alvo: string;
  pronto: string;
  resultado: string;
  foco: string; // '' = sem avaliação (mantém a atual na edição)
  flow: string;
  distracoes: string;
  proximo_passo: string;
  start: string; // datetime-local
  end: string;
}

function stateFrom(s: Session | null, trilhas: Trilha[]): FormState {
  if (!s) {
    return {
      trilha: trilhas[0]?.nome ?? 'Técnica',
      tag: '',
      alvo: '',
      pronto: '',
      resultado: '',
      foco: '',
      flow: '',
      distracoes: '',
      proximo_passo: '',
      start: '',
      end: '',
    };
  }
  return {
    trilha: s.trilha,
    tag: s.tag ?? '',
    alvo: s.alvo ?? '',
    pronto: s.pronto ?? '',
    resultado: s.resultado ?? '',
    foco: s.foco !== null ? String(s.foco) : '',
    flow: s.flow !== null ? String(s.flow) : '',
    distracoes: s.distracoes !== null ? String(s.distracoes) : '',
    proximo_passo: s.proximo_passo ?? '',
    start: toInput(s.started_at),
    end: toInput(s.ended_at ?? s.started_at),
  };
}

interface SessionFormProps {
  session: Session | null; // null = criação (backfill manual)
  trilhas: Trilha[];
  busy: boolean;
  onSave: (fields: FormState) => void;
  onCancel: () => void;
}

/** Diálogo de edição/backfill — design system, teclado (Esc fecha, Enter salva). */
function SessionForm({ session, trilhas, busy, onSave, onCancel }: SessionFormProps) {
  const [f, setF] = useState<FormState>(() => stateFrom(session, trilhas));
  const [erro, setErro] = useState<string | null>(null);
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const inicio = fromInput(f.start);
    const fim = fromInput(f.end);
    if (!inicio || !fim || fim <= inicio) {
      setErro(i18n.sessInvalidDates);
      return;
    }
    setErro(null);
    onSave(f);
  };

  const inputCls = 'w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-2.5 py-1.5 text-[length:var(--text-sm)] outline-none focus:border-[rgb(var(--color-primary))] focus:ring-2 focus:ring-[rgb(var(--color-primary))]/20';
  const labelCls = 'text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]';

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={submit}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[var(--radius-lg)] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] p-4 shadow-[var(--shadow-lg)]"
      >
        <h3 className="mb-3 text-[length:var(--text-sm)] font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-secondary))]">
          {session ? i18n.sessEditTitle : i18n.sessNewTitle}
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessTrilhaLabel}</span>
            <Select
              value={f.trilha}
              onChange={(v) => set('trilha')({ target: { value: v } })}
              ariaLabel={i18n.sessTrilhaLabel}
              disabled={busy}
            >
              {trilhas.map((t) => (
                <option key={t.nome} value={t.nome}>
                  {t.nome}
                </option>
              ))}
            </Select>
          </label>
          <label className="col-span-2 flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessFieldAlvo}</span>
            <input
              type="text"
              value={f.alvo}
              onChange={set('alvo')}
              maxLength={500}
              className={inputCls}
              disabled={busy}
              placeholder={i18n.trackerPlaceholder}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessTagLabel}</span>
            <input type="text" value={f.tag} onChange={set('tag')} maxLength={100} className={inputCls} disabled={busy} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessFieldPronto}</span>
            <input type="text" value={f.pronto} onChange={set('pronto')} maxLength={500} className={inputCls} disabled={busy} />
          </label>
          <label className="col-span-2 flex flex-col gap-1">
            <span className={labelCls}>Onde parou</span>
            <input type="text" value={f.resultado} onChange={set('resultado')} maxLength={500} className={inputCls} disabled={busy} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessFieldStart}</span>
            <input type="datetime-local" value={f.start} onChange={set('start')} className={inputCls} disabled={busy} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessFieldEnd}</span>
            <input type="datetime-local" value={f.end} onChange={set('end')} className={inputCls} disabled={busy} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessQuickCloseFocus}</span>
            <Select
              value={f.foco}
              onChange={(v) => set('foco')({ target: { value: v } })}
              ariaLabel={i18n.sessQuickCloseFocus}
              disabled={busy}
            >
              <option value="">—</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={String(n)}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessQuickCloseFlow}</span>
            <Select
              value={f.flow}
              onChange={(v) => set('flow')({ target: { value: v } })}
              ariaLabel={i18n.sessQuickCloseFlow}
              disabled={busy}
            >
              <option value="">—</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={String(n)}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessFieldDistractions}</span>
            <input type="number" min={0} max={9999} value={f.distracoes} onChange={set('distracoes')} className={inputCls} disabled={busy} />
          </label>
          <label className="col-span-2 flex flex-col gap-1">
            <span className={labelCls}>{i18n.sessFieldNextStep}</span>
            <input
              type="text"
              value={f.proximo_passo}
              onChange={set('proximo_passo')}
              maxLength={500}
              className={inputCls}
              disabled={busy}
            />
          </label>
        </div>
        {erro && <p className="mt-2 text-[length:var(--text-sm)] text-[rgb(var(--color-danger))]" role="alert">{erro}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {i18n.sessCancel}
          </Button>
          <Button type="submit" disabled={busy}>
            {i18n.sessSave}
          </Button>
        </div>
      </form>
    </div>
  );
}

const corDe = (nome: string, trilhas: Trilha[]): string => trilhas.find((t) => t.nome === nome)?.cor ?? '#7aa2f7';

export default function SessionsPage() {
  // Janela fixa de 7 dias (montagem) + polling — cobre mudanças feitas pela bandeja.
  const [range] = useState(() => ({
    inicio: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    fim: new Date(Date.now() + 86_400_000).toISOString(),
  }));
  const fetcher = useCallback(() => api.listSessions(range.inicio, range.fim), [range.inicio, range.fim]);
  const sessions = useData(fetcher, 15_000);
  const sessionsRefetch = sessions.refetch;
  const trilhas = useData(api.getTrilhas);
  const list = useMemo(() => sessions.data ?? [], [sessions.data]);

  const [editing, setEditing] = useState<Session | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Session | null>(null);

  // agrupado por dia local, dias e sessões em ordem decrescente
  const groups = useMemo(() => {
    const map = new Map<string, Session[]>();
    for (const s of [...list].sort((a, b) => (a.started_at < b.started_at ? 1 : -1))) {
      const key = localDayKey(s.started_at);
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [list]);

  const saveForm = useCallback(
    (f: FormState): void => {
      const alvoSession = editing;
      setBusy(true);
      setErro(null);
      const patch: SessionPatch = {
        trilha: f.trilha,
        tag: f.tag,
        alvo: f.alvo,
        pronto: f.pronto,
        resultado: f.resultado,
        foco: f.foco === '' ? null : Number(f.foco),
        flow: f.flow === '' ? null : Number(f.flow),
        distracoes: f.distracoes === '' ? null : Number(f.distracoes),
        proximo_passo: f.proximo_passo,
        started_at: fromInput(f.start) ?? '',
        ended_at: fromInput(f.end) ?? '',
      };
      const inicio = fromInput(f.start) ?? '';
      const fim = fromInput(f.end) ?? '';
      const req = alvoSession !== null ? api.updateSession(alvoSession.id, patch) : api.createManualSession(inicio, fim, f.trilha, f.tag || null, f.alvo || null);
      req
        .then(() => {
          setEditing(null);
          setCreating(false);
          sessionsRefetch();
        })
        .catch((e: unknown) => setErro(e instanceof Error ? e.message : String(e)))
        .finally(() => setBusy(false));
    },
    [editing, sessionsRefetch],
  );

  const confirmDelete = useCallback((): void => {
    if (!deleteTarget) return;
    setBusy(true);
    setErro(null);
    api
      .deleteSession(deleteTarget.id)
      .then(() => {
        setDeleteTarget(null);
        sessionsRefetch();
      })
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  }, [deleteTarget, sessionsRefetch]);

  return (
    <div className="page-shell mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[length:var(--text-2xl)] font-semibold text-[rgb(var(--color-fg-primary))] tracking-tight">
            {i18n.sessoesTitle}
          </h1>
          <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
            {i18n.sessoesDescription}
          </p>
        </div>
        <Button variant="secondary" onClick={() => setCreating(true)} disabled={busy}>
          + {i18n.sessoesAddManual}
        </Button>
      </header>

      {erro && <ErrorState message={erro} />}

      {sessions.loading && !sessions.data ? (
        <Loading />
      ) : sessions.error ? (
        <ErrorState message={sessions.error} onRetry={sessionsRefetch} />
      ) : list.length === 0 ? (
        <EmptyState icon="[]" message={i18n.sessoesEmpty} hint={i18n.sessoesEmptyHint} />
      ) : (
        groups.map(([day, items]) => (
          <Card key={day} title={dayLabel(day)}>
            <ul className="flex flex-col divide-y divide-[rgb(var(--color-border))]">
              {items.map((s) => {
                const running = s.ended_at === null;
                const cor = corDe(s.trilha, trilhas.data ?? []);
                return (
                  <li key={s.id} className="flex items-center gap-2 py-2 text-[length:var(--text-sm)]">
                    {running ? (
                      <StatusDot status="running" size="sm" showLabel={false} customLabel={i18n.trackerRunningLabel} />
                    ) : (
                      <span className="w-2 shrink-0" aria-hidden="true" />
                    )}
                    <span className="w-32 shrink-0 tabular-nums text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                      {fmtHHMM(s.started_at)}
                      {running ? ' ·…' : `–${fmtHHMM(s.ended_at ?? s.started_at)}`}
                    </span>
                    <span className="min-w-0 flex-1 truncate" title={s.alvo ?? ''}>
                      {s.alvo || <span className="text-[rgb(var(--color-fg-secondary))]">{s.trilha}</span>}
                    </span>
                    <span className="shrink-0 rounded px-1.5 py-0.5 text-[length:var(--text-xs)]" style={{ backgroundColor: `${cor}22`, color: cor }}>
                      {s.trilha}
                    </span>
                    {s.tag && <span className="shrink-0 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">{s.tag}</span>}
                    <span className={`w-24 shrink-0 text-right tabular-nums text-[length:var(--text-xs)] font-medium ${running ? 'text-[rgb(var(--color-success))]' : 'text-[rgb(var(--color-fg-primary))]'}`}>
                      {fmtDur(s.duration_secs)}
                    </span>
                    <span className="w-24 shrink-0 truncate text-right text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]" title={s.proximo_passo ?? ''}>
                      {s.foco !== null && `F${s.foco}`}
                      {s.foco !== null && s.flow !== null && ' · '}
                      {s.flow !== null && `Fl${s.flow}`}
                      {s.distracoes !== null && (s.foco !== null || s.flow !== null) && ` · D${s.distracoes}`}
                    </span>
                    {!running && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="shrink-0 p-1 text-[rgb(var(--color-fg-secondary))] hover:text-[rgb(var(--color-primary))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--color-primary))]"
                          title={i18n.sessEditTitle}
                          aria-label={`Editar ${s.alvo ?? s.trilha}`}
                          disabled={busy}
                          onClick={() => setEditing(s)}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="shrink-0 p-1 text-[rgb(var(--color-fg-secondary))] hover:text-[rgb(var(--color-danger))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--color-primary))]"
                          title={i18n.trackerDeleteTitle}
                          aria-label={`Excluir ${s.alvo ?? s.trilha}`}
                          disabled={busy}
                          onClick={() => setDeleteTarget(s)}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </Button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        ))
      )}

      {(editing !== null || creating) && (
        <SessionForm
          session={editing}
          trilhas={trilhas.data ?? [{ nome: 'Técnica', cor: '#7aa2f7' }]}
          busy={busy}
          onSave={saveForm}
          onCancel={() => {
            setEditing(null);
            setCreating(false);
          }}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={i18n.trackerDeleteTitle}
        message={i18n.trackerDeleteMsg}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
