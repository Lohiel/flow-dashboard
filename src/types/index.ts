import { z } from 'zod';

export type PageId = 'flow' | 'leisure' | 'triggers' | 'sessoes' | 'sleep' | 'settings';

export const ThemeSchema = z.enum(['dark', 'light', 'system']);
export type Theme = z.infer<typeof ThemeSchema>;

export const SettingsSchema = z.object({
  theme: ThemeSchema.catch('dark'),
  flow_minutes: z.number().int().min(1).max(480).catch(50),
  leisure_minutes: z.number().int().min(1).max(480).catch(15),
  minimize_to_tray: z.boolean().catch(true),
});
export type Settings = z.infer<typeof SettingsSchema>;

/** Linha de triggers.log: `[YYYY-MM-DD HH:MM:SS] mode=<modo> duration=<N>min` */
export const TriggerEntrySchema = z.object({
  timestamp: z.string(),
  mode: z.string(),
  duration_min: z.number().int(),
});
export type TriggerEntry = z.infer<typeof TriggerEntrySchema>;

export const FlowSessionSchema = z.object({
  started_at: z.string(),
  ended_at: z.string(),
  completed: z.boolean(),
  minutes: z.number().int().min(0).max(600),
});
export type FlowSession = z.infer<typeof FlowSessionSchema>;

export const FlowEntrySchema = z.object({
  id: z.string(),
  description: z.string(),
  project: z.string(),
  started_at: z.string(),
  ended_at: z.string().nullable(),
  duration_secs: z.number().int(),
});
export type FlowEntry = z.infer<typeof FlowEntrySchema>;


export const ScriptDiagnosticSchema = z.object({
  nome: z.string(),
  path: z.string(),
  existe: z.boolean(),
  executavel: z.boolean(),
  ultima_execucao: z.string().nullable(),
  ultimo_exit_code: z.number().int().nullable(),
});
export type ScriptDiagnostic = z.infer<typeof ScriptDiagnosticSchema>;

/** Saída estruturada de `leisure-mode.sh status` */
export const LeisureStatusSchema = z.object({
  active: z.boolean(),
  mode: z.string().nullable().default(null),
  remaining_min: z.number().nullable().default(null),
  raw: z.string().default(''),
});
export type LeisureStatus = z.infer<typeof LeisureStatusSchema>;

// ---------- Sessões de foco (modelo v1 — sessions.jsonl) ----------

export const TrilhaSchema = z.object({
  nome: z.string().min(1).max(50),
  cor: z.string().min(1).max(20),
});
export type Trilha = z.infer<typeof TrilhaSchema>;

export const SessionSchema = z.object({
  v: z.number().int(),
  id: z.string(),
  started_at: z.string(),
  ended_at: z.string().nullable(),
  duration_secs: z.number().int().min(0),
  trilha: z.string(),
  tag: z.string().nullable(),
  alvo: z.string().nullable(),
  pronto: z.string().nullable(),
  resultado: z.string().nullable().optional(),
  foco: z.number().int().min(1).max(5).nullable(),
  flow: z.number().int().min(1).max(5).nullable(),
  distracoes: z.number().int().min(0).nullable(),
  proximo_passo: z.string().nullable(),
  origem: z.enum(['flow', 'manual', 'importada']),
});
export type Session = z.infer<typeof SessionSchema>;

export const ProjectLinkSchema = z.object({
  project: z.string(),
  folder: z.string().nullable(),
  note: z.string().nullable(),
});
export type ProjectLink = z.infer<typeof ProjectLinkSchema>;

/** Campos editáveis de uma sessão (patch parcial do update_session). */
export interface SessionPatch {
  trilha?: string;
  tag?: string | null;
  alvo?: string | null;
  pronto?: string | null;
  resultado?: string | null;
  foco?: number | null;
  flow?: number | null;
  distracoes?: number | null;
  proximo_passo?: string | null;
  started_at?: string;
  ended_at?: string;
}
