// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import FlowPage from './FlowPage';
import { api } from '@/lib/api';
import type { Session } from '@/types';
import { selectFocusPlaylist } from '@/lib/focus-playlists';

vi.mock('@/lib/events', () => ({ events: { onMicroTaskChanged: vi.fn(async () => () => {}) } }));
vi.mock('@/lib/api', () => ({ api: {
  getSettings: vi.fn(async () => ({ flow_minutes: 50 })),
  getTrilhas: vi.fn(async () => [{ nome: 'Técnica', cor: '#7aa2f7' }]),
  getActiveSession: vi.fn(async () => null),
  getProjectLinks: vi.fn(async () => []),
  readMicroTask: vi.fn(async () => null),
  listSessions: vi.fn(async () => []),
  getResumeSessions: vi.fn(async () => []),
  startSession: vi.fn(), timerRemote: vi.fn(async () => {}),
  spotifyLocalStatus: vi.fn(async () => ({ available: false, playing: false, title: null, artist: null, art_url: null })),
  spotifyLibrary: vi.fn(async () => ({ connected: false, playlists: [] })),
  spotifyPlayPlaylist: vi.fn(async () => {}), miniTimerShow: vi.fn(async () => {}),
} }));

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => null, setItem: vi.fn(), removeItem: vi.fn(),
  } });
  vi.mocked(api.startSession).mockReset();
  vi.mocked(api.listSessions).mockResolvedValue([]);
  vi.mocked(api.getResumeSessions).mockResolvedValue([]);
});
afterEach(cleanup);

describe('registro rápido', () => {
  it('inicia um registro manual com descrição, sem iniciar o regressivo', async () => {
    vi.mocked(api.startSession).mockResolvedValue({} as Awaited<ReturnType<typeof api.startSession>>);
    render(<FlowPage />);
    await waitFor(() => expect((screen.getByText('Começar agora') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText('Qual é a próxima ação concreta?'), { target: { value: 'Revisar capítulo' } });
    fireEvent.click(screen.getByText('Começar agora'));
    await waitFor(() => expect(api.startSession).toHaveBeenCalledWith('Técnica', null, 'Revisar capítulo', 'manual'));
    expect(screen.queryByText('Pausar')).toBeNull();
  });
  it('expõe uma falha de persistência e mantém o estado ocioso', async () => {
    vi.mocked(api.startSession).mockRejectedValue(new Error('Disco indisponível'));
    render(<FlowPage />);
    await waitFor(() => expect((screen.getByText('Começar agora') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Começar agora'));
    await screen.findByText(/Disco indisponível/);
    expect(screen.queryByText('Pausar')).toBeNull();
  });
  it('retoma a próxima ação salva em um projeto recente', async () => {
    const session: Session = {
      v: 1, id: 's1', started_at: new Date().toISOString(), ended_at: new Date().toISOString(),
      duration_secs: 1200, trilha: 'Técnica', tag: 'Cadastro', alvo: 'Criar formulário',
      pronto: null, resultado: 'Formulário criado; falta validação', foco: null, flow: null,
      distracoes: null, proximo_passo: 'Testar e-mail inválido', origem: 'manual',
    };
    vi.mocked(api.listSessions).mockResolvedValue([session]);
    vi.mocked(api.getResumeSessions).mockResolvedValue([session]);
    vi.mocked(api.startSession).mockResolvedValue({} as Awaited<ReturnType<typeof api.startSession>>);
    render(<FlowPage />);
    await screen.findByText('Onde parou: Formulário criado; falta validação');
    fireEvent.click(screen.getByText('Continuar'));
    await waitFor(() => expect(api.startSession).toHaveBeenCalledWith('Técnica', 'Cadastro', 'Testar e-mail inválido', 'manual'));
  });
  it('oferece foco de 10 minutos e lembra a duração escolhida', async () => {
    render(<FlowPage />);
    fireEvent.change(screen.getByLabelText('Modo'), { target: { value: 'flow' } });
    fireEvent.click(screen.getByText('10 min'));
    expect(screen.getByText('10 minutos planejados de foco')).toBeTruthy();
    expect(localStorage.setItem).toHaveBeenCalledWith('fd.focusMinutes', '10');
  });
  it('inicia a playlist escolhida ao começar uma sessão de foco', async () => {
    const store: Record<string, string> = {};
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => { store[key] = value; },
      removeItem: (key: string) => { delete store[key]; },
    } });
    const uri = 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M';
    selectFocusPlaylist(uri);
    vi.mocked(api.startSession).mockResolvedValue({} as Awaited<ReturnType<typeof api.startSession>>);
    render(<FlowPage />);
    await waitFor(() => expect((screen.getByText('Iniciar foco') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Iniciar foco'));
    await waitFor(() => expect(api.spotifyPlayPlaylist).toHaveBeenCalledWith(uri));
  });
  it('mostra um avanço concreto da semana', async () => {
    const session: Session = {
      v: 1, id: 's2', started_at: new Date().toISOString(), ended_at: new Date().toISOString(),
      duration_secs: 1200, trilha: 'Técnica', tag: 'Cadastro', alvo: 'Criar formulário',
      pronto: null, resultado: 'O formulário já valida e-mail', foco: null, flow: null,
      distracoes: null, proximo_passo: 'Testar envio', origem: 'manual',
    };
    vi.mocked(api.listSessions).mockResolvedValue([session]);
    vi.mocked(api.getResumeSessions).mockResolvedValue([session]);
    render(<FlowPage />);
    await waitFor(() => expect(screen.getAllByText(/O formulário já valida e-mail/).length).toBeGreaterThan(0));
  });
});
