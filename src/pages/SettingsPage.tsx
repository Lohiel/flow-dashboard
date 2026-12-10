import { useEffect, useState } from 'react';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import Toggle from '@/components/ui/Toggle';
import { StatusDot } from '@/components/StatusDot';
import { api } from '@/lib/api';
import { applyTheme } from '@/lib/theme';
import { useData } from '@/hooks/useData';
import { readMiniPrefs, writeMiniPrefs, type MiniPrefs } from '@/lib/mini-prefs';
import type { Settings, Theme } from '@/types';
import { i18n } from '@/lib/i18n';

const THEME_KEY = 'fd.theme';

export default function SettingsPage() {
  const { data, loading, error, refetch } = useData(api.getSettings);
  const diagnostics = useData(api.getScriptDiagnostics, 15_000);

  const [form, setForm] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  // mini timer flutuante: preferências de janela (localStorage — imediatas,
  // sem botão salvar; o backend não precisa conhecê-las)
  const [mini, setMini] = useState<MiniPrefs>(() => readMiniPrefs());

  const setMiniPref = (patch: Partial<MiniPrefs>): void => {
    const next = { ...mini, ...patch };
    setMini(next);
    writeMiniPrefs(next);
  };

  // sincroniza o form com os dados carregados
  useEffect(() => {
    if (data && !form) setForm(data);
  }, [data, form]);

  const save = (): void => {
    if (!form) return;
    setSaving(true);
    setSaveErr(null);
    setSaved(false);
    api
      .saveSettings(form)
      .then(() => {
        setSaved(true);
        localStorage.setItem(THEME_KEY, form.theme);
        applyTheme(form.theme);
      })
      .catch((e: unknown) => setSaveErr(e instanceof Error ? e.message : String(e)))
      .finally(() => setSaving(false));
  };

  const setTheme = (theme: Theme): void => {
    setForm((f) => (f ? { ...f, theme } : f));
    // prévia imediata; persistência só no "Salvar"
    applyTheme(theme);
  };

  useEffect(() => () => {
    const savedTheme = localStorage.getItem(THEME_KEY);
    applyTheme(savedTheme === 'light' || savedTheme === 'system' ? savedTheme : 'dark');
  }, []);

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!form) return null;

  return (
    <div className="page-shell mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-[length:var(--text-2xl)] font-semibold text-[rgb(var(--color-fg-primary))] tracking-tight">
          {i18n.settingsTitle}
        </h1>
        <p className="mt-1 text-[length:var(--text-sm)] text-[rgb(var(--color-fg-secondary))]">
          {i18n.settingsDescription}
        </p>
      </header>

      <Card title={i18n.settingsTheme}>
        <div className="flex gap-2" role="radiogroup" aria-label={i18n.settingsTheme}>
          {(['dark', 'light', 'system'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={form.theme === t}
              onClick={() => setTheme(t)}
              className={`rounded-md border px-3 py-1.5 text-[length:var(--text-sm)] transition-colors ${
                form.theme === t
                  ? 'border-[rgb(var(--color-primary))] bg-[rgb(var(--color-primary-subtle))] text-[rgb(var(--color-primary))]'
                  : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-fg-secondary))] hover:bg-[rgb(var(--color-bg-tertiary))]'
              }`}
            >
              {t === 'dark' ? i18n.settingsThemeDark : t === 'light' ? i18n.settingsThemeLight : i18n.settingsThemeSystem}
            </button>
          ))}
        </div>
      </Card>

      <Card title="Timers">
        <div className="flex flex-col gap-3">
          <label className="flex items-center justify-between gap-3 text-[length:var(--text-sm)]">
            {i18n.settingsFlowMinutes}
            <input
              type="number"
              min={1}
              max={480}
              value={form.flow_minutes}
              onChange={(e) =>
                setForm((f) => (f ? { ...f, flow_minutes: Number.parseInt(e.target.value, 10) || 0 } : f))
              }
              className="w-20 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-2 py-1 text-[length:var(--text-sm)] outline-none focus:border-[rgb(var(--color-primary))] focus:ring-2 focus:ring-[rgb(var(--color-primary))]/20"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-[length:var(--text-sm)]">
            {i18n.settingsLeisureMinutes}
            <input
              type="number"
              min={1}
              max={480}
              value={form.leisure_minutes}
              onChange={(e) =>
                setForm((f) => (f ? { ...f, leisure_minutes: Number.parseInt(e.target.value, 10) || 0 } : f))
              }
              className="w-20 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-2 py-1 text-[length:var(--text-sm)] outline-none focus:border-[rgb(var(--color-primary))] focus:ring-2 focus:ring-[rgb(var(--color-primary))]/20"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-[length:var(--text-sm)]">
            {i18n.settingsMinimizeTray}
            <Toggle
              checked={form.minimize_to_tray}
              onChange={(v) => setForm((f) => (f ? { ...f, minimize_to_tray: v } : f))}
              ariaLabel={i18n.settingsMinimizeTray}
            />
          </label>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Button variant="primary" disabled={saving} onClick={save}>
            {saving ? i18n.settingsSaving : i18n.settingsSave}
          </Button>
          {saved && (
            <span className="text-[length:var(--text-sm)] text-[rgb(var(--color-success))]" role="status">
              {i18n.settingsSaved}
            </span>
          )}
        </div>
        {saveErr && <div className="mt-2"><ErrorState message={saveErr} /></div>}
      </Card>

      <Card title={i18n.settingsMiniTitle}>
        <div className="flex flex-col gap-3">
          <label className="flex items-center justify-between gap-3 text-[length:var(--text-sm)]">
            {i18n.settingsMiniEnable}
            <Toggle checked={mini.enabled} onChange={(v) => setMiniPref({ enabled: v })} ariaLabel={i18n.settingsMiniEnable} />
          </label>
          <label className="flex items-center justify-between gap-3 text-[length:var(--text-sm)]">
            {i18n.settingsMiniAuto}
            <Toggle checked={mini.autoShow} onChange={(v) => setMiniPref({ autoShow: v })} ariaLabel={i18n.settingsMiniAuto} />
          </label>
          <p className="text-[length:var(--text-xs)] leading-relaxed text-[rgb(var(--color-fg-secondary))]">
            {i18n.settingsMiniHint}
          </p>
        </div>
      </Card>

      <Card title={i18n.settingsScriptDiagnostics}>
        {diagnostics.loading ? (
          <Loading />
        ) : diagnostics.error ? (
          <ErrorState message={diagnostics.error} onRetry={diagnostics.refetch} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-[length:var(--text-sm)]">
                <thead>
                  <tr className="text-left text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                    <th className="pb-2 pr-3">{i18n.settingsScriptName}</th>
                    <th className="pb-2 pr-3">{i18n.settingsScriptStatus}</th>
                    <th className="pb-2 pr-3">{i18n.settingsScriptLastRun}</th>
                    <th className="pb-2">{i18n.settingsScriptExitCode}</th>
                  </tr>
                </thead>
                <tbody>
                  {(diagnostics.data ?? []).map((d) => (
                    <tr key={d.nome} className="border-t border-[rgb(var(--color-border))]/60">
                      <td className="py-1.5 pr-3 font-mono text-[length:var(--text-xs)]">
                        {d.nome}
                      </td>
                      <td className="py-1.5 pr-3">
                        <StatusDot
                          status={d.executavel ? 'running' : d.existe ? 'warning' : 'error'}
                          customLabel={d.executavel ? i18n.statusOk : d.existe ? 'sem exec' : 'ausente'}
                        />
                      </td>
                      <td className="py-1.5 pr-3 text-[length:var(--text-xs)] text-[rgb(var(--color-fg-secondary))]">
                        {d.ultima_execucao ?? '—'}
                      </td>
                      <td className="py-1.5 text-[length:var(--text-xs)] tabular-nums">
                        {d.ultimo_exit_code ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3">
              <Button variant="secondary" onClick={diagnostics.refetch}>
                {i18n.settingsScriptRecheck}
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
