import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';
import {
  FlowEntrySchema,
  FlowSessionSchema,
  LeisureStatusSchema,
  ProjectLinkSchema,
  ScriptDiagnosticSchema,
  SessionSchema,
  SettingsSchema,
  TrilhaSchema,
  TriggerEntrySchema,
  type FlowEntry,
  type FlowSession,
  type LeisureStatus,
  type ProjectLink,
  type ScriptDiagnostic,
  type Settings,
  type Session,
  type SessionPatch,
  type Trilha,
  type TriggerEntry,
} from '@/types';

// Tipos usados nas assinaturas abaixo (sem hacks de unused).

/** Invoca um comando Tauri propagando erros como mensagens legíveis. */
async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return await invoke<T>(cmd, args);
}

/** Faz parse validado de dados vindos do backend (nunca confiar cegamente). */
async function callParsed<S extends z.ZodTypeAny>(cmd: string, schema: S, args?: Record<string, unknown>): Promise<z.infer<S>> {
  const raw: unknown = await invoke(cmd, args);
  return schema.parse(raw);
}

export const api = {
  // ---- settings ----
  getSettings: (): Promise<Settings> => callParsed('get_settings', SettingsSchema),
  saveSettings: (s: Settings): Promise<void> => call('save_settings', { s }),

  // ---- leisure mode ----
  getLeisureStatus: (): Promise<LeisureStatus> => callParsed('get_leisure_status', LeisureStatusSchema),
  startLeisureMode: (mode: string, duration?: number): Promise<string> =>
    call('start_leisure_mode', { mode, duration }),
  stopLeisureMode: (): Promise<string> => call('stop_leisure_mode'),

  // ---- scripts auxiliares ----
  startRitualEntrada: (project?: string): Promise<string> => call('start_ritual_entrada', { project }),
  runRevisarGatilhos: (days?: number): Promise<string> => call('run_revisar_gatilhos', { days }),
  runEnvReset: (): Promise<string> => call('run_env_reset'),
  getSleepManagerStatus: (): Promise<string> => call('get_sleep_manager_status'),
  sleepManagerEnable: (): Promise<string> => call('sleep_manager_enable'),
  sleepManagerDisable: (): Promise<string> => call('sleep_manager_disable'),
  sleepManagerMoveBedtime: (hhmm: string): Promise<string> => call('sleep_manager_move_bedtime', { hhmm }),

  // ---- micro-tarefa ----
  readMicroTask: (): Promise<string | null> => call('read_micro_task'),
  writeMicroTask: (task: string): Promise<void> => call('write_micro_task', { task }),

  // ---- dados ----
  readTriggers: (): Promise<TriggerEntry[]> => callParsed('read_triggers', z.array(TriggerEntrySchema)),
  getFlowSessions: (): Promise<FlowSession[]> => callParsed('get_flow_sessions', z.array(FlowSessionSchema)),
  addFlowSession: (session: FlowSession): Promise<void> => call('add_flow_session', { session }),
  getScriptDiagnostics: (): Promise<ScriptDiagnostic[]> =>
    callParsed('get_script_diagnostics', z.array(ScriptDiagnosticSchema)),

  // ---- registros de tempo (estilo Toggl) ----
  getFlowEntries: (): Promise<FlowEntry[]> => callParsed('get_flow_entries', z.array(FlowEntrySchema)),
  startTimeEntry: (description: string, project: string): Promise<FlowEntry> =>
    call('start_time_entry', { description, project }),
  stopTimeEntry: (): Promise<FlowEntry> => call('stop_time_entry'),
  deleteTimeEntry: (id: string): Promise<void> => call('delete_time_entry', { id }),
  continueTimeEntry: (id: string): Promise<FlowEntry> => call('continue_time_entry', { id }),

  // ---- sessões de foco (modelo v1 — sessions.jsonl) ----
  listSessions: (inicio: string, fim: string): Promise<Session[]> =>
    callParsed('list_sessions', z.array(SessionSchema), { inicio, fim }),
  getResumeSessions: (): Promise<Session[]> => callParsed('get_resume_sessions', z.array(SessionSchema)),
  getActiveSession: (): Promise<Session | null> =>
    callParsed('get_active_session', z.nullable(SessionSchema)),
  getTrilhas: (): Promise<Trilha[]> =>
    callParsed('get_trilhas', z.array(TrilhaSchema)),
  startSession: (trilha: string, tag: string | null, alvo: string | null, origem: 'flow' | 'manual'): Promise<Session> =>
    callParsed('start_session', SessionSchema, { trilha, tag, alvo, origem }),
  stopSession: (): Promise<Session> => callParsed('stop_session', SessionSchema),
  /** Patch PARCIAL — o backend usa assinatura plana: os campos vão soltos no payload. */
  updateSession: (id: string, patch: SessionPatch): Promise<Session> =>
    callParsed('update_session', SessionSchema, { id, ...patch }),
  deleteSession: (id: string): Promise<void> =>
    call('delete_session', { id }),
  /** Backfill manual: datas explícitas; campos de avaliação opcionais ficam None. */
  createManualSession: (
    started_at: string,
    ended_at: string,
    trilha: string,
    tag: string | null,
    alvo: string | null,
  ): Promise<Session> =>
    callParsed('create_manual_session', SessionSchema, { started_at, ended_at, trilha, tag, alvo }),

  getProjectLinks: (): Promise<ProjectLink[]> => callParsed('get_project_links', z.array(ProjectLinkSchema)),
  saveProjectLink: (project: string, folder: string | null, note: string | null): Promise<ProjectLink> =>
    callParsed('save_project_link', ProjectLinkSchema, { project, folder, note }),
  openProjectResource: (project: string, kind: 'folder' | 'note' | 'editor'): Promise<void> =>
    call('open_project_resource', { project, kind }),

  // ---- sistema ----
  notify: (title: string, body: string): Promise<void> => call('notify', { title, body }),
  minimizeWindow: (): Promise<void> => call('minimize_window'),
  maximizeWindow: (): Promise<void> => call('maximize_window'),
  closeWindow: (): Promise<void> => call('close_window'),
  toggleFullscreen: (): Promise<void> => call('toggle_fullscreen'),

  // ---- mini timer flutuante ----
  miniTimerShow: (): Promise<void> => call('mini_timer_show'),
  miniTimerToggle: (): Promise<void> => call('mini_timer_toggle'),
  showMainWindow: (): Promise<void> => call('show_main_window_cmd'),
  /** Poke de sincronização para a janela principal (dona do useTimer). */
  timerRemote: (op: 'start' | 'pause' | 'resume' | 'stop'): Promise<void> =>
    call('timer_remote', { op }),
  spotifyLocalStatus: (): Promise<{ available: boolean; playing: boolean; title: string | null; artist: string | null; art_url: string | null }> => call('spotify_local_status'),
  spotifyLocalControl: (action: 'play' | 'pause' | 'next' | 'previous'): Promise<void> => call('spotify_local_control', { action }),
  spotifyLocalOpen: (): Promise<void> => call('spotify_local_open'),
  spotifyPlayPlaylist: (uri: string): Promise<void> => call('spotify_play_playlist', { uri }),
  spotifyLibrary: (): Promise<{ connected: boolean; playlists: { name: string; uri: string }[] }> => call('spotify_library'),
};
