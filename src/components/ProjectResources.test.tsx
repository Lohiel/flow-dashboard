// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProjectResources } from './ProjectResources';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: {
  saveProjectLink: vi.fn(),
  openProjectResource: vi.fn(),
} }));
afterEach(cleanup);

describe('arquivos do projeto', () => {
  it('salva o vínculo e oferece abertura no editor', async () => {
    const onSaved = vi.fn();
    const onError = vi.fn();
    vi.mocked(api.saveProjectLink).mockResolvedValue({ project: 'Cadastro', folder: '/tmp/cadastro', note: null });
    vi.mocked(api.openProjectResource).mockResolvedValue();
    const view = render(<ProjectResources project="Cadastro" onSaved={onSaved} onError={onError} />);
    fireEvent.click(screen.getByText('Vincular arquivos'));
    fireEvent.change(screen.getByLabelText('Pasta do projeto'), { target: { value: '/tmp/cadastro' } });
    fireEvent.click(screen.getByText('Salvar arquivos'));
    await waitFor(() => expect(api.saveProjectLink).toHaveBeenCalledWith('Cadastro', '/tmp/cadastro', null));
    expect(onSaved).toHaveBeenCalled();
    view.rerender(<ProjectResources project="Cadastro" link={{ project: 'Cadastro', folder: '/tmp/cadastro', note: null }} onSaved={onSaved} onError={onError} />);
    fireEvent.click(screen.getByText('Abrir no editor'));
    expect(api.openProjectResource).toHaveBeenCalledWith('Cadastro', 'editor');
  });
});
