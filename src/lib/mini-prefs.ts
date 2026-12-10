/**
 * Preferências do mini timer flutuante — localStorage (mesmo mecanismo já
 * usado pelo frontend: fd.theme, fd.flowTimer). Nada de segundo backend.
 *
 * Chaves:
 *   fd.miniTimer    — { enabled, autoShow } (Habilitar / mostrar ao iniciar foco)
 *   fd.miniTimerPos — { x, y } posição da janela (X11; Wayland ignora posição
 *                     programática — o compositor decide)
 */

const PREFS_KEY = 'fd.miniTimer';
const POS_KEY = 'fd.miniTimerPos';

export interface MiniPrefs {
  enabled: boolean;
  autoShow: boolean;
}

export interface MiniPos {
  x: number;
  y: number;
}

export const MINI_PREFS_DEFAULT: MiniPrefs = { enabled: true, autoShow: true };

export function readMiniPrefs(): MiniPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...MINI_PREFS_DEFAULT };
    const parsed = JSON.parse(raw) as Partial<MiniPrefs>;
    return {
      enabled: parsed.enabled !== false,
      autoShow: parsed.autoShow !== false,
    };
  } catch {
    return { ...MINI_PREFS_DEFAULT };
  }
}

export function writeMiniPrefs(prefs: MiniPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (e) {
    console.warn('falha ao salvar preferências do mini timer', e);
  }
}

export function readMiniPos(): MiniPos | null {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MiniPos>;
    if (typeof parsed.x !== 'number' || typeof parsed.y !== 'number') return null;
    // 0,0 é o valor sem sentido reportado pelo GTK em Wayland — não persistir
    // posição nula por cima de uma posição X11 válida.
    if (parsed.x === 0 && parsed.y === 0) return null;
    return { x: parsed.x, y: parsed.y };
  } catch {
    return null;
  }
}

export function writeMiniPos(pos: MiniPos): void {
  try {
    localStorage.setItem(POS_KEY, JSON.stringify(pos));
  } catch (e) {
    console.warn('falha ao salvar posição do mini timer', e);
  }
}

/** Tamanho da janela (px físicos) — restaurado na abertura (best-effort). */
export interface MiniSize {
  w: number;
  h: number;
}

const SIZE_KEY = 'fd.miniTimerSize';

export function readMiniSize(): MiniSize | null {
  try {
    const raw = localStorage.getItem(SIZE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MiniSize>;
    if (typeof parsed.w !== 'number' || typeof parsed.h !== 'number') return null;
    // guarda mínima de sanidade (janela destruída/0)
    if (parsed.w < 200 || parsed.h < 60) return null;
    return { w: parsed.w, h: parsed.h };
  } catch {
    return null;
  }
}

export function writeMiniSize(size: MiniSize): void {
  try {
    localStorage.setItem(SIZE_KEY, JSON.stringify(size));
  } catch (e) {
    console.warn('falha ao salvar tamanho do mini timer', e);
  }
}
