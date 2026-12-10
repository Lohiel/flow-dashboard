import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SessionsPage from '@/pages/SessionsPage';
import { api } from '@/lib/api';
import type { Session, Trilha } from '@/types';

// Mock da camada api: a página não deve tocar no bridge Tauri real.
vi.mock('@/lib/api', () => ({
  api: {
    listSessions: vi.fn(),
    getTrilhas: vi.fn(),
    updateSession: vi.fn(),
    createManualSession: vi.fn(),
    deleteSession: vi.fn(),
  },
}));

/** ISO do dia local `diasAtrás`, à hora dada (estável em qualquer TZ). */
const diaIso = (diasAtras: number, hora: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - diasAtras);
  d.setHours(hora, 0, 0, 0);
  return d.toISOString();
};

const sessHoje: Session = {
  v: 1,
  id: 'sess_hoje',
  started_at: diaIso(0, 10),
  ended_at: diaIso(0, 11),
  duration_secs: 3600,
  trilha: 'Técnica',
  tag: 'Dev',
  alvo: 'Refatorar módulo X',
  pronto: null,
  foco: 4,
  flow: 3,
  distracoes: 2,
  proximo_passo: null,
  origem: 'manual',
};

const sessOntem: Session = {
  ...sessHoje,
  id: 'sess_ontem',
  started_at: diaIso(1, 9),
  ended_at: diaIso(1, 10),
  duration_secs: 1800,
  trilha: 'Técnica',
  tag: null,
  alvo: 'teste',
  foco: null,
  flow: null,
  distracoes: null,
  origem: 'importada',
};

const trilhas: Trilha[] = [
  { nome: 'Técnica', cor: '#7aa2f7' },
  { nome: 'Estudo', cor: '#bb9af7' },
];

beforeEach(() => {
  vi.mocked(api.listSessions).mockResolvedValue([sessHoje, sessOntem]);
  vi.mocked(api.getTrilhas).mockResolvedValue(trilhas);
  vi.mocked(api.updateSession).mockResolvedValue(sessHoje);
  vi.mocked(api.deleteSession).mockResolvedValue(undefined);
  vi.mocked(api.createManualSession).mockResolvedValue(sessHoje);
});

afterEach(() => cleanup());

describe('SessionsPage', () => {
  it('agrupa as sessões por dia local com duração e avaliações', async () => {
    render(<SessionsPage />);
    expect(await screen.findByText('Refatorar módulo X')).toBeInTheDocument();
    expect(screen.getByText('Hoje')).toBeInTheDocument();
    expect(screen.getByText('Ontem')).toBeInTheDocument();
    expect(screen.getAllByText('Técnica').length).toBe(2);
    // avaliações: F4 · Fl3 · D2
    expect(screen.getByText(/F4/)).toBeInTheDocument();
  });

  it('editar: abre formulário preenchido e salva patch com id', async () => {
    const user = userEvent.setup();
    render(<SessionsPage />);
    await screen.findByText('Refatorar módulo X');

    await user.click(screen.getByLabelText(/Editar Refatorar módulo X/));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Alvo da sessão')).toHaveValue('Refatorar módulo X');
    expect(within(dialog).getByLabelText('Trilha')).toHaveValue('Técnica');

    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(api.updateSession).toHaveBeenCalledWith(
        'sess_hoje',
        expect.objectContaining({ trilha: 'Técnica', alvo: 'Refatorar módulo X', foco: 4 }),
      );
    });
  });

  it('excluir: exige confirmação in-app e chama deleteSession', async () => {
    const user = userEvent.setup();
    render(<SessionsPage />);
    await screen.findByText('Refatorar módulo X');

    await user.click(screen.getByLabelText(/Excluir Refatorar módulo X/));
    // diálogo aberto — nada foi excluído ainda
    expect(api.deleteSession).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => {
      expect(api.deleteSession).toHaveBeenCalledWith('sess_hoje');
    });
  });

  it('backfill: botão manual abre o diálogo em modo criação', async () => {
    const user = userEvent.setup();
    render(<SessionsPage />);
    await screen.findByText('Refatorar módulo X');

    await user.click(screen.getByRole('button', { name: /Registrar sessão manual/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Nova sessão (backfill)')).toBeInTheDocument();
    // cancelar fecha sem chamar create
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.createManualSession).not.toHaveBeenCalled();
  });

  it('erro do backend é renderizado (sem tela branca)', async () => {
    vi.mocked(api.listSessions).mockRejectedValue(new Error('boom'));
    render(<SessionsPage />);
    expect(await screen.findByText(/boom/)).toBeInTheDocument();
  });
});
