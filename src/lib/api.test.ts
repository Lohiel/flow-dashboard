import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { api } from '@/lib/api';

// Mock do bridge Tauri: nenhum comando real é invocado nos testes.
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const sessOk = {
  v: 1,
  id: 'sess_1',
  started_at: '2026-10-22T13:00:00Z',
  ended_at: '2026-10-22T14:00:00Z',
  duration_secs: 3600,
  trilha: 'Técnica',
  tag: null,
  alvo: 'Refatorar módulo X',
  pronto: null,
  foco: 4,
  flow: 3,
  distracoes: 2,
  proximo_passo: null,
  origem: 'manual',
};

beforeEach(() => {
  vi.mocked(invoke).mockReset();
  vi.mocked(invoke).mockResolvedValue(sessOk);
});

/** Última chamada ao invoke como tupla tipada (falha cedo se não houve chamada). */
function lastCall(): [string, Record<string, unknown>] {
  const calls = vi.mocked(invoke).mock.calls;
  const call = calls[calls.length - 1];
  if (!call) throw new Error('nenhuma chamada ao invoke');
  return call as [string, Record<string, unknown>];
}

describe('api.updateSession', () => {
  it('envia payload PLANO (id + campos soltos) — sem chave patch', async () => {
    await api.updateSession('sess_1', { trilha: 'Técnica', foco: 4, flow: 3, distracoes: 2 });
    const [cmd, args] = lastCall();
    expect(cmd).toBe('update_session');
    expect(args).toMatchObject({ id: 'sess_1', trilha: 'Técnica', foco: 4, flow: 3, distracoes: 2 });
    expect(args).not.toHaveProperty('patch');
  });

  it('faz parse da resposta com SessionSchema', async () => {
    const out = await api.updateSession('sess_1', { foco: 4 });
    expect(out.id).toBe('sess_1');
    expect(out.duration_secs).toBe(3600);
  });
});

describe('api.startSession / stopSession', () => {
  it('start: comando e payload corretos, sem campo app', async () => {
    await api.startSession('Técnica', 'Dev', 'Alvo X', 'flow');
    const [cmd, args] = lastCall();
    expect(cmd).toBe('start_session');
    expect(args).toEqual({ trilha: 'Técnica', tag: 'Dev', alvo: 'Alvo X', origem: 'flow' });
    expect(args).not.toHaveProperty('app');
  });

  it('stop: comando sem argumentos', async () => {
    await api.stopSession();
    const [cmd, args] = lastCall();
    expect(cmd).toBe('stop_session');
    expect(args).toBeUndefined();
  });
});

describe('api.createManualSession', () => {
  it('datas explícitas + opcionais null', async () => {
    await api.createManualSession('2026-10-22T13:00:00Z', '2026-10-22T14:00:00Z', 'Técnica', null, 'Alvo X');
    const [cmd, args] = lastCall();
    expect(cmd).toBe('create_manual_session');
    expect(args).toEqual({
      started_at: '2026-10-22T13:00:00Z',
      ended_at: '2026-10-22T14:00:00Z',
      trilha: 'Técnica',
      tag: null,
      alvo: 'Alvo X',
    });
  });
});

describe('api.deleteSession / listSessions', () => {
  it('delete: comando com id', async () => {
    await api.deleteSession('sess_9');
    const [cmd, args] = lastCall();
    expect(cmd).toBe('delete_session');
    expect(args).toEqual({ id: 'sess_9' });
  });

  it('list: parse rejeita resposta inválida do backend', async () => {
    vi.mocked(invoke).mockResolvedValue([{ foo: 'bar' }]);
    await expect(api.listSessions('2026-10-01', '2026-10-22')).rejects.toThrow();
  });
});
