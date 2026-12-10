import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export interface TrayActionPayload {
  action: string;
  mode?: string;
}

/** Assinantes devem guardar o UnlistenFn e chamar no cleanup do useEffect. */
export const events = {
  onTriggersLogChanged: (cb: () => void): Promise<UnlistenFn> => listen('triggers-log-changed', () => cb()),
  onMicroTaskChanged: (cb: () => void): Promise<UnlistenFn> => listen('micro-task-changed', () => cb()),
  onLeisureStatusUpdate: (cb: (status: string) => void): Promise<UnlistenFn> =>
    listen<string>('leisure-status-update', (e) => cb(e.payload)),
  onTrayAction: (cb: (payload: TrayActionPayload) => void): Promise<UnlistenFn> =>
    listen<TrayActionPayload>('tray-action', (e) => cb(e.payload)),
  onGlobalShortcut: (cb: (action: string) => void): Promise<UnlistenFn> =>
    listen<string>('global-shortcut', (e) => cb(e.payload)),
};
