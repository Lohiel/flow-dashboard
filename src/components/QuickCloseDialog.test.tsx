// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QuickCloseDialog } from './QuickCloseDialog';
import type { Session } from '@/types';

afterEach(cleanup);

const session: Session = {
  v: 1, id: 's1', started_at: '2026-11-16T10:00:00Z', ended_at: '2026-11-16T10:20:00Z',
  duration_secs: 1200, trilha: 'Técnica', tag: 'Cadastro', alvo: 'Criar formulário',
  pronto: null, resultado: null, foco: null, flow: null, distracoes: null,
  proximo_passo: null, origem: 'manual',
};

describe('fechamento da sessão', () => {
  it('guarda o avanço e o próximo passo sem exigir avaliação', () => {
    const onSave = vi.fn();
    render(<QuickCloseDialog open session={session} onSave={onSave} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Onde você parou/), { target: { value: '  Formulário pronto  ' } });
    fireEvent.change(screen.getByLabelText(/Qual é a menor próxima ação/), { target: { value: '  Testar e-mail  ' } });
    fireEvent.click(screen.getByText('Guardar para a próxima'));
    expect(onSave).toHaveBeenCalledWith('Formulário pronto', 'Testar e-mail', null, null, null);
  });
  it('preserva o texto enquanto salva e mostra uma falha para tentar novamente', () => {
    const onSave = vi.fn();
    const view = render(<QuickCloseDialog open session={session} onSave={onSave} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Onde você parou/), { target: { value: 'Falta revisar' } });
    view.rerender(<QuickCloseDialog open session={session} busy error="Disco indisponível" onSave={onSave} onClose={vi.fn()} />);
    expect((screen.getByLabelText(/Onde você parou/) as HTMLInputElement).value).toBe('Falta revisar');
    expect(screen.getByRole('alert').textContent).toBe('Disco indisponível');
  });
});
