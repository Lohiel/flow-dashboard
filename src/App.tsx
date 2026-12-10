import { Suspense, lazy, useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { TitleBar } from '@/components/TitleBar';
import { Sidebar } from '@/components/Sidebar';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Loading } from '@/components/Loading';
import { applyTheme, watchSystemTheme } from '@/lib/theme';
import type { PageId, Theme } from '@/types';
import MiniTimerPage from '@/pages/MiniTimerPage';

const FlowPage = lazy(() => import('@/pages/FlowPage'));
const SessionsPage = lazy(() => import('@/pages/SessionsPage'));
const LeisurePage = lazy(() => import('@/pages/LeisurePage'));
const TriggersPage = lazy(() => import('@/pages/TriggersPage'));
const SleepPage = lazy(() => import('@/pages/SleepPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));

const THEME_KEY = 'fd.theme';

// A MESMA index.html serve as duas janelas; o label decide o papel.
// Roteamento por label (não por query string) — robusto no WebKitGTK.
function isMiniWindow(): boolean {
  try {
    return getCurrentWindow().label === 'mini-timer';
  } catch {
    return false;
  }
}
const MINI = isMiniWindow();

function savedTheme(): Theme {
  const raw = localStorage.getItem(THEME_KEY);
  return raw === 'dark' || raw === 'light' || raw === 'system' ? raw : 'dark';
}

export default function App() {
  const [page, setPage] = useState<PageId>('flow');
  // contador de disparos de fd:start-flow (injetado pelo Rust via window.eval)
  const [flowTick, setFlowTick] = useState(0);
  // solicitação de leisure vinda da bandeja/atalho { mode, ts }
  const [leisureReq, setLeisureReq] = useState<{ mode: string; ts: number } | null>(null);

  useEffect(() => {
    const reapply = (): void => applyTheme(savedTheme());
    reapply();
    return watchSystemTheme(reapply);
  }, []);

  // fd:start-flow / fd:start-leisure chegam como CustomEvent DOM (window.eval do
  // Rust — emit→listen do Tauri 2.12 não entrega ao JS). Navegam à página e
  // sinalizam via prop (sem re-despachar, para não criar loop). Funcionam a
  // partir de qualquer página.
  useEffect(() => {
    const onStartFlow = (): void => {
      setPage('flow');
      setFlowTick((t) => t + 1);
    };
    const onStartLeisure = (e: Event): void => {
      const mode = (e as CustomEvent<string>).detail;
      setPage('leisure');
      setLeisureReq({ mode: typeof mode === 'string' ? mode : 'youtube', ts: Date.now() });
    };
    window.addEventListener('fd:start-flow', onStartFlow);
    window.addEventListener('fd:start-leisure', onStartLeisure);
    return () => {
      window.removeEventListener('fd:start-flow', onStartFlow);
      window.removeEventListener('fd:start-leisure', onStartLeisure);
    };
  }, []);

  // atalhos via emit→listen REMOVIDOS: o backend não emite mais esses eventos
  // (não chegam ao JS no Tauri 2.12) — bandeja/atalho agora injetam os mesmos
  // CustomEvents DOM tratados acima.

  // mini timer: render isolado (sem TitleBar/Sidebar); os hooks acima mantêm
  // o tema consistente nas duas janelas.
  if (MINI) return <MiniTimerPage />;

  return (
    <div className="flex h-full flex-col bg-[rgb(var(--color-bg-primary))] text-[rgb(var(--color-fg-primary))]">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar current={page} onSelect={setPage} />
        <main className="min-w-0 flex-1 overflow-y-auto p-6 pt-14 md:pt-6">
          <ErrorBoundary>
            <Suspense fallback={<Loading label="Carregando..." />}>
              <div hidden={page !== 'flow'}><FlowPage flowStartTick={flowTick} /></div>
              {page === 'sessoes' && <SessionsPage />}
              {page === 'leisure' && (
                <LeisurePage
                  autoStart={
                    leisureReq && (leisureReq.mode === 'youtube' || leisureReq.mode === 'social' || leisureReq.mode === 'research')
                      ? { mode: leisureReq.mode, ts: leisureReq.ts }
                      : null
                  }
                />
              )}
              {page === 'triggers' && <TriggersPage />}
              {page === 'sleep' && <SleepPage />}
              {page === 'settings' && <SettingsPage />}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
