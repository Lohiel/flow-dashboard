// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WeeklyReview } from './WeeklyReview';
import type { Session } from '@/types';

afterEach(cleanup);

describe('revisão semanal', () => {
  it('mostra o avanço e guarda uma mudança para a semana seguinte', () => {
    const setItem = vi.fn();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem } });
    const session: Session = {
      v: 1, id: 's1', started_at: new Date().toISOString(), ended_at: new Date().toISOString(),
      duration_secs: 1200, trilha: 'Técnica', tag: 'Cadastro', alvo: 'Formulário',
      pronto: null, resultado: 'Validação concluída', foco: null, flow: null,
      distracoes: null, proximo_passo: 'Testar envio', origem: 'manual',
    };
    render(<WeeklyReview sessions={[session]} />);
    expect(screen.getByText('Cadastro: Validação concluída')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('O que ajudaria na próxima semana?'), { target: { value: 'Testar um caso por dia' } });
    fireEvent.click(screen.getByText('Guardar reflexão'));
    expect(setItem).toHaveBeenCalledWith(expect.stringMatching(/^fd\.weeklyReview\./), 'Testar um caso por dia');
  });
});
