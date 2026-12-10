use crate::scripts::{run_script, ScriptDiagnostic, ScriptOutput};
use crate::state::AppState;
use crate::storage::{FlowEntry, FlowSession, Settings};
use crate::triggers::TriggerEntry;
use crate::validate;
use serde::Serialize;
use tauri::{AppHandle, Emitter, State, WebviewWindow};

/// Caminhos absolutos dos scripts (resolvidos contra $HOME — autostart não herda PATH).
/// `pub(crate)`: tray.rs reaproveita o caminho do leisure p/ o item "Parar".
pub const SCRIPT_LEISURE: &str = "~/.local/bin/leisure-mode.sh";
const SCRIPT_RITUAL: &str = "~/.local/bin/ritual-entrada.sh";
const SCRIPT_REVISAR: &str = "~/.local/bin/revisar-gatilhos.sh";
const SCRIPT_ENV_RESET: &str = "~/.local/bin/env-reset.sh";
const SCRIPT_SLEEP: &str = "~/.local/bin/sleep-manager";

/// Terminais candidatos para o ritual interativo (ordem de preferência).
const TERMINAIS: &[&str] = &[
    "/usr/bin/ghostty",
    "/usr/bin/gnome-terminal",
    "/usr/bin/xterm",
];

// ---------- helpers ----------

/// Executa script registrando o resultado para os diagnósticos.
async fn run_recorded(
    state: &AppState,
    nome: &str,
    path: &str,
    args: &[String],
    timeout_secs: u64,
) -> Result<ScriptOutput, String> {
    let result = run_script(path, args, timeout_secs).await;
    match &result {
        Ok(out) => state.record_execution(nome, out.exit_code),
        Err(_) => state.record_execution(nome, -1),
    }
    if let Ok(out) = &result {
        state.log(&format!(
            "script {nome} args={args:?} exit={} {}ms",
            out.exit_code, out.duration_ms
        ));
    }
    result
}

/// Status do leisure mode — CONTRATO com o frontend (LeisureStatusSchema).
#[derive(Debug, Clone, Serialize)]
pub struct LeisureStatus {
    pub active: bool,
    pub mode: Option<String>,
    pub remaining_min: Option<u32>,
    pub raw: String,
}

/// Parseia a saída textual de `leisure-mode.sh status`:
/// "Active: <modo> (PID: N)" + "Remaining: <N>s (Mm Ss)" — FUNÇÃO PURA testável.
pub fn parse_leisure_status(raw: &str) -> LeisureStatus {
    let active = raw.contains("Active: ");
    let mode = raw
        .split("Active: ")
        .nth(1)
        .and_then(|rest| rest.split_whitespace().next())
        .map(|m| m.trim().to_string())
        .filter(|m| !m.is_empty() && m != "unknown");
    let remaining_min = raw
        .split("Remaining: ")
        .nth(1)
        .and_then(|rest| rest.split('s').next())
        .and_then(|secs| secs.trim().parse::<u32>().ok())
        .map(|s| s / 60);
    LeisureStatus {
        active,
        mode,
        remaining_min,
        raw: raw.trim().to_string(),
    }
}

// ---------- settings ----------

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Settings {
    state.get_settings()
}

#[tauri::command]
pub fn save_settings(state: State<'_, AppState>, s: Settings) -> Result<(), String> {
    if !matches!(s.theme.as_str(), "dark" | "light" | "system") {
        return Err("tema inválido (use dark, light ou system)".into());
    }
    if !validate::validate_duration(s.flow_minutes)
        || !validate::validate_duration(s.leisure_minutes)
    {
        return Err("timers devem ficar entre 1 e 480 minutos".into());
    }
    state.set_settings(s.clone())?;
    let _ = state.app_handle.emit("settings-changed", &s);
    Ok(())
}

// ---------- leisure mode ----------

/// Status do leisure mode — leitura somente para exibição: NÃO registra execução nem
/// loga (o front faz polling a cada 10s; registrar aqui poluía o app.log e apagava
/// o rastro das ações reais nos diagnósticos da SettingsPage).
#[tauri::command]
pub async fn get_leisure_status(_state: State<'_, AppState>) -> Result<LeisureStatus, String> {
    match run_script(SCRIPT_LEISURE, &["status".to_string()], 15).await {
        Ok(out) if out.success => Ok(parse_leisure_status(&out.stdout)),
        Ok(out) => Err(format!(
            "Não foi possível verificar o modo lazer (código {}): {}",
            out.exit_code,
            if out.stderr.trim().is_empty() { out.stdout.trim() } else { out.stderr.trim() }
        )),
        Err(e) => Err(format!("Não foi possível verificar o modo lazer: {e}")),
    }
}

#[tauri::command]
pub async fn start_leisure_mode(
    state: State<'_, AppState>,
    mode: String,
    duration: Option<u32>,
) -> Result<String, String> {
    if !validate::validate_mode(&mode) {
        return Err(format!(
            "modo inválido: {mode:?} (use youtube, social, research ou on)"
        ));
    }
    if let Some(d) = duration {
        if !validate::validate_duration(d) {
            return Err("duração deve ficar entre 1 e 480 minutos".into());
        }
    }
    let mut args = vec![mode];
    if let Some(d) = duration {
        args.push(d.to_string());
    }
    let out = run_recorded(&state, "leisure-mode", SCRIPT_LEISURE, &args, 30).await?;
    if out.success {
        Ok(out.stdout.trim().to_string())
    } else {
        Err(format!(
            "leisure-mode.sh falhou (exit {}): {}",
            out.exit_code,
            if out.stderr.trim().is_empty() {
                out.stdout.trim()
            } else {
                out.stderr.trim()
            }
        ))
    }
}

#[tauri::command]
pub async fn stop_leisure_mode(state: State<'_, AppState>) -> Result<String, String> {
    let out = run_recorded(
        &state,
        "leisure-mode",
        SCRIPT_LEISURE,
        &["off".to_string()],
        30,
    )
    .await?;
    if out.success {
        Ok(out.stdout.trim().to_string())
    } else {
        Err(format!(
            "falha ao parar o leisure mode (exit {}): {}",
            out.exit_code,
            out.stderr.trim()
        ))
    }
}

// ---------- scripts auxiliares ----------

/// Ritual de entrada é INTERATIVO (tmux attach): dispara dentro de um emulador de
/// terminal, sem esperar — nunca capturar output/tocar na stdin do script.
#[tauri::command]
pub async fn start_ritual_entrada(
    state: State<'_, AppState>,
    project: Option<String>,
) -> Result<String, String> {
    if let Some(p) = &project {
        if !validate::validate_free_text(p, 200) {
            return Err(
                "nome do projeto inválido (sem caracteres de controle, até 200 chars)".into(),
            );
        }
    }
    let script = crate::scripts::resolve_script_path(SCRIPT_RITUAL)
        .ok_or_else(|| "não foi possível resolver o caminho do ritual".to_string())?;
    if !crate::scripts::is_script_executable(&script) {
        return Err(format!(
            "ritual-entrada.sh não encontrado/executável: {}",
            script.display()
        ));
    }

    for terminal in TERMINAIS {
        let term = std::path::Path::new(terminal);
        if crate::scripts::is_script_executable(term) {
            let mut command = tokio::process::Command::new(term);
            // ghostty -e <cmd...> | gnome-terminal -- <cmd...> | xterm -e <cmd...>
            match terminal {
                t if t.ends_with("gnome-terminal") => command.arg("--"),
                _ => command.arg("-e"),
            };
            command.arg(&script);
            if let Some(p) = &project {
                command.arg(p);
            }
            match command.spawn() {
                Ok(_) => {
                    state.log("ritual-entrada lançado em terminal");
                    return Ok("Ritual de entrada aberto no terminal".into());
                }
                Err(e) => state.log(&format!("falha ao abrir {terminal}: {e}")),
            }
        }
    }
    Err("nenhum emulador de terminal disponível (ghostty/gnome-terminal/xterm)".into())
}

#[tauri::command]
pub async fn run_revisar_gatilhos(
    state: State<'_, AppState>,
    days: Option<u32>,
) -> Result<String, String> {
    let mut args: Vec<String> = Vec::new();
    if let Some(d) = days {
        if d == 0 || d > 365 {
            return Err("dias deve ficar entre 1 e 365".into());
        }
        args.push(d.to_string());
    }
    let out = run_recorded(&state, "revisar-gatilhos", SCRIPT_REVISAR, &args, 15).await?;
    if out.success {
        Ok(out.stdout)
    } else {
        Err(format!(
            "revisar-gatilhos.sh falhou (exit {}): {}",
            out.exit_code,
            if out.stderr.trim().is_empty() {
                out.stdout.trim()
            } else {
                out.stderr.trim()
            }
        ))
    }
}

#[tauri::command]
pub async fn run_env_reset(state: State<'_, AppState>) -> Result<String, String> {
    let out = run_recorded(&state, "env-reset", SCRIPT_ENV_RESET, &[], 30).await?;
    if out.success {
        Ok(if out.stdout.trim().is_empty() {
            "Ambiente preparado".to_string()
        } else {
            out.stdout
        })
    } else {
        Err(format!(
            "env-reset.sh falhou (exit {}): {}",
            out.exit_code,
            if out.stderr.trim().is_empty() {
                out.stdout.trim()
            } else {
                out.stderr.trim()
            }
        ))
    }
}

// ---------- sleep-manager ----------

#[tauri::command]
pub async fn get_sleep_manager_status(state: State<'_, AppState>) -> Result<String, String> {
    let out = run_recorded(
        &state,
        "sleep-manager",
        SCRIPT_SLEEP,
        &["status".to_string()],
        15,
    )
    .await?;
    if out.success {
        Ok(out.stdout)
    } else {
        Err(format!(
            "sleep-manager status falhou (exit {}): {}",
            out.exit_code,
            if out.stderr.trim().is_empty() {
                out.stdout.trim()
            } else {
                out.stderr.trim()
            }
        ))
    }
}

#[tauri::command]
pub async fn sleep_manager_enable(state: State<'_, AppState>) -> Result<String, String> {
    let out = run_recorded(
        &state,
        "sleep-manager",
        SCRIPT_SLEEP,
        &["enable".to_string()],
        15,
    )
    .await?;
    if out.success {
        Ok(out.stdout)
    } else {
        Err(format!(
            "falha ao ativar (exit {}): {}",
            out.exit_code,
            out.stderr.trim()
        ))
    }
}

#[tauri::command]
pub async fn sleep_manager_disable(state: State<'_, AppState>) -> Result<String, String> {
    let out = run_recorded(
        &state,
        "sleep-manager",
        SCRIPT_SLEEP,
        &["disable".to_string()],
        15,
    )
    .await?;
    if out.success {
        Ok(out.stdout)
    } else {
        Err(format!(
            "falha ao desativar (exit {}): {}",
            out.exit_code,
            out.stderr.trim()
        ))
    }
}

#[tauri::command]
pub async fn sleep_manager_move_bedtime(
    state: State<'_, AppState>,
    hhmm: String,
) -> Result<String, String> {
    if !validate::validate_hhmm(&hhmm) {
        return Err(format!("horário inválido: {hhmm:?} (use HH:MM, 24h)"));
    }
    let args = vec!["move-bedtime".to_string(), hhmm];
    let out = run_recorded(&state, "sleep-manager", SCRIPT_SLEEP, &args, 15).await?;
    if out.success {
        Ok(out.stdout)
    } else {
        Err(format!(
            "falha ao mover bedtime (exit {}): {}",
            out.exit_code,
            out.stderr.trim()
        ))
    }
}

// ---------- micro-tarefa ----------

fn micro_task_path() -> Result<std::path::PathBuf, String> {
    dirs::home_dir()
        .map(|h| h.join(".local/share/leisure-mode/current-micro-task.txt"))
        .ok_or_else(|| "não foi possível resolver o diretório home".to_string())
}

/// Ausência/vazio é estado normal → None (o front mostra estado vazio).
#[tauri::command]
pub fn read_micro_task() -> Result<Option<String>, String> {
    let path = micro_task_path()?;
    if !path.is_file() {
        return Ok(None);
    }
    let content =
        std::fs::read_to_string(&path).map_err(|e| format!("falha ao ler micro-tarefa: {e}"))?;
    let trimmed = content.trim();
    if trimmed.is_empty() {
        Ok(None)
    } else {
        Ok(Some(trimmed.to_string()))
    }
}

#[tauri::command]
pub fn write_micro_task(task: String) -> Result<(), String> {
    if !validate::validate_free_text(&task, 500) {
        return Err("micro-tarefa inválida (sem caracteres de controle, até 500 chars)".into());
    }
    let path = micro_task_path()?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("falha ao criar diretório: {e}"))?;
    }
    std::fs::write(&path, task.trim()).map_err(|e| format!("falha ao salvar micro-tarefa: {e}"))
}

// ---------- dados ----------

#[tauri::command]
pub fn read_triggers() -> Result<Vec<TriggerEntry>, String> {
    crate::triggers::read_triggers_entries()
}

#[tauri::command]
pub fn get_flow_sessions() -> Result<Vec<FlowSession>, String> {
    FlowSession::load_all().map_err(|e| format!("falha ao ler sessões de flow: {e}"))
}

#[tauri::command]
pub fn add_flow_session(session: FlowSession) -> Result<(), String> {
    if !validate::validate_duration(session.minutes) && session.minutes != 0 {
        return Err("duração da sessão deve ficar entre 1 e 480 minutos".into());
    }
    session
        .append()
        .map_err(|e| format!("falha ao salvar sessão: {e}"))
}

/// Diagnósticos dos 5 scripts p/ a SettingsPage (existe/executável/última execução).
#[tauri::command]
pub fn get_script_diagnostics(state: State<'_, AppState>) -> Result<Vec<ScriptDiagnostic>, String> {
    let scripts: [(&str, &str); 5] = [
        ("leisure-mode", SCRIPT_LEISURE),
        ("ritual-entrada", SCRIPT_RITUAL),
        ("revisar-gatilhos", SCRIPT_REVISAR),
        ("env-reset", SCRIPT_ENV_RESET),
        ("sleep-manager", SCRIPT_SLEEP),
    ];
    let mut diagnostics = Vec::with_capacity(scripts.len());
    for (nome, path) in scripts {
        let resolved = crate::scripts::resolve_script_path(path)
            .ok_or_else(|| format!("caminho inválido para {nome}: {path}"))?;
        let existe = resolved.is_file();
        let executavel = existe && crate::scripts::is_script_executable(&resolved);
        let (ultima_execucao, ultimo_exit_code) = match state.last_execution_for(nome) {
            Some((ts, code)) => (Some(ts), Some(code)),
            None => (None, None),
        };
        diagnostics.push(ScriptDiagnostic {
            nome: nome.to_string(),
            path: resolved.display().to_string(),
            existe,
            executavel,
            ultima_execucao,
            ultimo_exit_code,
        });
    }
    Ok(diagnostics)
}

// ---------- sistema ----------

#[tauri::command]
pub fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| format!("falha ao mostrar notificação: {e}"))
}

#[tauri::command]
pub fn minimize_window(window: WebviewWindow) {
    let _ = window.minimize();
}

#[tauri::command]
pub fn maximize_window(window: WebviewWindow) {
    let _ = if window.is_maximized().unwrap_or(false) {
        window.unmaximize()
    } else {
        window.maximize()
    };
}

#[tauri::command]
pub fn close_window(window: WebviewWindow) {
    // respeita close-to-tray: passa pelo evento CloseRequested (prevent_close no main)
    let _ = window.close();
}

#[tauri::command]
pub fn toggle_fullscreen(window: WebviewWindow) {
    let _ = window.set_fullscreen(!window.is_fullscreen().unwrap_or(false));
}



// ---------- Sessões de foco (modelo v1 — sessions.jsonl) ----------

/// Lock do ciclo load→modify→save em sessions.jsonl (mesmo padrão dos registros
/// de tempo: UI e bandeja podem disparar comandos concorrentes).
fn session_lock() -> &'static std::sync::Mutex<()> {
    use std::sync::OnceLock;
    static LOCK: OnceLock<std::sync::Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| std::sync::Mutex::new(()))
}

fn lock_sessions() -> std::sync::MutexGuard<'static, ()> {
    match session_lock().lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    }
}

fn agora_iso() -> String {
    chrono::Local::now().to_rfc3339()
}

/// Inicia uma sessão; se já houver ativa, ela é fechada antes (sem sobreposição,
/// mesma semântica do rastreador). Caminho rápido do fluxo de 1 passo.
#[tauri::command]
pub fn start_session(
    app: AppHandle,
    trilha: String,
    tag: Option<String>,
    alvo: Option<String>,
    pronto: Option<String>,
    origem: String,
) -> Result<crate::sessions::Session, String> {
    let trilha = trilha.trim().to_string();
    if trilha.is_empty() || !crate::validate::validate_free_text(&trilha, 50) {
        return Err("Trilha inválida (vazia ou muito longa)".to_string());
    }
    let limpar = |s: &Option<String>, max: usize, rotulo: &str| -> Result<Option<String>, String> {
        match s {
            None => Ok(None),
            Some(t) => {
                let t = t.trim().to_string();
                if t.is_empty() {
                    return Ok(None);
                }
                if !crate::validate::validate_free_text(&t, max) {
                    return Err(format!("{rotulo} inválido (muito longo)"));
                }
                Ok(Some(t))
            }
        }
    };
    let tag = limpar(&tag, 100, "Tag")?;
    let alvo = limpar(&alvo, 500, "Alvo")?;
    let pronto = limpar(&pronto, 500, "Definição de pronto")?;
    if !crate::validate::validate_origem(&origem) || origem == "importada" {
        return Err("Origem inválida (use flow ou manual)".to_string());
    }

    let _guard = lock_sessions();
    let mut sessions = crate::sessions::load_all().map_err(|e| e.to_string())?;
    if crate::sessions::close_active_to(&mut sessions, &agora_iso()).is_some() {
        crate::storage::log_event("sessions: sessão ativa anterior fechada automaticamente ao iniciar nova");
    }
    let sessao = crate::sessions::Session {
        v: crate::sessions::SESSIONS_V,
        id: crate::sessions::new_id("sess"),
        started_at: agora_iso(),
        ended_at: None,
        duration_secs: 0,
        trilha,
        tag,
        alvo,
        pronto,
        resultado: None,
        foco: None,
        flow: None,
        distracoes: None,
        proximo_passo: None,
        origem,
    };
    sessions.push(sessao.clone());
    crate::sessions::save_all(&sessions).map_err(|e| e.to_string())?;
    crate::tray::update_status(&app);
    Ok(sessao)
}

/// Encerra a sessão ativa com o fechamento rápido (avaliação opcional —
/// campos vazios são legítimos: "sem culpa").
#[tauri::command]
pub fn stop_session(
    app: AppHandle,
    foco: Option<u8>,
    flow: Option<u8>,
    distracoes: Option<u32>,
    proximo_passo: Option<String>,
) -> Result<crate::sessions::Session, String> {
    if !crate::validate::validate_score(foco) || !crate::validate::validate_score(flow) {
        return Err("Notas devem estar entre 1 e 5".to_string());
    }
    if !crate::validate::validate_distracoes(distracoes) {
        return Err("Distrações fora do limite".to_string());
    }
    let proximo_passo = match proximo_passo {
        None => None,
        Some(t) => {
            let t = t.trim().to_string();
            if t.is_empty() {
                None
            } else if crate::validate::validate_free_text(&t, 500) {
                Some(t)
            } else {
                return Err("Próximo passo muito longo".to_string());
            }
        }
    };

    let _guard = lock_sessions();
    let mut sessions = crate::sessions::load_all().map_err(|e| e.to_string())?;
    let agora = agora_iso();
    let idx = crate::sessions::close_active_to(&mut sessions, &agora)
        .ok_or_else(|| "Nenhuma sessão ativa".to_string())?;
    sessions[idx].foco = foco;
    sessions[idx].flow = flow;
    sessions[idx].distracoes = distracoes;
    sessions[idx].proximo_passo = proximo_passo;
    let encerrada = sessions[idx].clone();
    crate::sessions::save_all(&sessions).map_err(|e| e.to_string())?;
    crate::tray::update_status(&app);
    // Sessão de foco encerrada por QUALQUER via (UI, bandeja, mini timer) →
    // sincroniza o timer regressivo nas janelas: a principal reseta o useTimer
    // e o mini timer re-lê o estado persistido (sem contagens divergentes).
    if encerrada.origem == "flow" {
        crate::tray::inject_timer_remote(&app, "stop", &["main", "mini-timer"]);
    }
    Ok(encerrada)
}

/// Mostra o mini timer (janela flutuante compacta). Idempotente.
#[tauri::command]
pub fn mini_timer_show(app: AppHandle) -> Result<(), String> {
    crate::tray::show_mini_timer(&app);
    Ok(())
}

/// Alterna exibição do mini timer (bandeja / atalho). Não afeta a sessão.
#[tauri::command]
pub fn mini_timer_toggle(app: AppHandle) -> Result<(), String> {
    crate::tray::toggle_mini_timer(&app);
    Ok(())
}

/// Mostra e foca a janela principal (botão "Abrir dashboard" do mini timer).
#[tauri::command]
pub fn show_main_window_cmd(app: AppHandle) -> Result<(), String> {
    crate::tray::show_main_window(&app);
    Ok(())
}

/// Controle remoto do timer regressivo vindo do mini timer (pausar/retomar).
/// Injeta o evento DOM 'fd:timer-remote' nas janelas — a FlowPage (principal)
/// é a ÚNICA dona do useTimer (o handler dela tem guards idempotentes); o mini
/// apenas re-lê o estado persistido. `op` ∈ {"start","pause","resume","stop"}.
#[tauri::command]
pub fn timer_remote(app: AppHandle, op: String) -> Result<(), String> {
    if !matches!(op.as_str(), "start" | "pause" | "resume" | "stop") {
        return Err("Operação de timer inválida".to_string());
    }
    crate::tray::inject_timer_remote(&app, &op, &["main", "mini-timer"]);
    crate::storage::log_event(&format!("mini: timer_remote({op})"));
    Ok(())
}

#[tauri::command]
pub fn get_active_session() -> Result<Option<crate::sessions::Session>, String> {
    let sessions = crate::sessions::load_all().map_err(|e| e.to_string())?;
    Ok(crate::sessions::active_from(&sessions).cloned())
}

/// Sessões no intervalo [inicio, fim] (RFC3339), mais recentes primeiro.
#[tauri::command]
pub fn list_sessions(inicio: String, fim: String) -> Result<Vec<crate::sessions::Session>, String> {
    let sessions = crate::sessions::load_all().map_err(|e| e.to_string())?;
    Ok(crate::sessions::filter_by_range(&sessions, &inicio, &fim))
}

#[tauri::command]
pub fn get_resume_sessions() -> Result<Vec<crate::sessions::Session>, String> {
    let sessions = crate::sessions::load_all().map_err(|e| e.to_string())?;
    Ok(crate::sessions::resume_candidates(&sessions))
}

/// Edita campos de uma sessão encerrada; datas alteradas recalculam a duração.
/// Assinatura plana deliberada (D9): o bridge do Tauri serializa o objeto JS
/// direto nos argumentos opcionais; um struct de patch adicionaria indireção.
#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub fn update_session(
    id: String,
    trilha: Option<String>,
    tag: Option<String>,
    alvo: Option<String>,
    pronto: Option<String>,
    resultado: Option<String>,
    foco: Option<u8>,
    flow: Option<u8>,
    distracoes: Option<u32>,
    proximo_passo: Option<String>,
    started_at: Option<String>,
    ended_at: Option<String>,
) -> Result<crate::sessions::Session, String> {
    if !crate::validate::validate_score(foco) || !crate::validate::validate_score(flow) {
        return Err("Notas devem estar entre 1 e 5".to_string());
    }
    if !crate::validate::validate_distracoes(distracoes) {
        return Err("Distrações fora do limite".to_string());
    }
    let _guard = lock_sessions();
    let mut sessions = crate::sessions::load_all().map_err(|e| e.to_string())?;
    let Some(s) = sessions.iter_mut().find(|s| s.id == id) else {
        return Err("Sessão não encontrada".to_string());
    };
    if let Some(t) = trilha {
        let t = t.trim().to_string();
        if !crate::validate::validate_free_text(&t, 50) {
            return Err("Trilha inválida".to_string());
        }
        s.trilha = t;
    }
    if let Some(t) = tag { s.tag = if t.trim().is_empty() { None } else { Some(t.trim().to_string()) }; }
    if let Some(t) = alvo { s.alvo = if t.trim().is_empty() { None } else { Some(t.trim().to_string()) }; }
    if let Some(t) = pronto { s.pronto = if t.trim().is_empty() { None } else { Some(t.trim().to_string()) }; }
    if let Some(t) = resultado {
        if !t.trim().is_empty() && !crate::validate::validate_free_text(t.trim(), 500) { return Err("Avanço muito longo".to_string()); }
        s.resultado = if t.trim().is_empty() { None } else { Some(t.trim().to_string()) };
    }
    if let Some(t) = proximo_passo { s.proximo_passo = if t.trim().is_empty() { None } else { Some(t.trim().to_string()) }; }
    if foco.is_some() { s.foco = foco; }
    if flow.is_some() { s.flow = flow; }
    if distracoes.is_some() { s.distracoes = distracoes; }

    // datas: recalcular duração quando ambas forem fornecidas e válidas
    if let (Some(ini), Some(fim)) = (&started_at, &ended_at) {
        if let (Ok(i), Ok(f)) = (
            chrono::DateTime::parse_from_rfc3339(ini),
            chrono::DateTime::parse_from_rfc3339(fim),
        ) {
            if f < i {
                return Err("Fim anterior ao início".to_string());
            }
            s.started_at = i.to_rfc3339();
            s.ended_at = Some(f.to_rfc3339());
            s.duration_secs = f.signed_duration_since(i).num_seconds().max(0) as u64;
        } else {
            return Err("Datas inválidas (use RFC3339)".to_string());
        }
    }
    let atualizada = s.clone();
    crate::sessions::save_all(&sessions).map_err(|e| e.to_string())?;
    Ok(atualizada)
}

#[tauri::command]
pub fn delete_session(app: AppHandle, id: String) -> Result<(), String> {
    let _guard = lock_sessions();
    let mut sessions = crate::sessions::load_all().map_err(|e| e.to_string())?;
    let antes = sessions.len();
    sessions.retain(|s| s.id != id);
    if sessions.len() == antes {
        return Err("Sessão não encontrada".to_string());
    }
    crate::sessions::save_all(&sessions).map_err(|e| e.to_string())?;
    crate::tray::update_status(&app);
    Ok(())
}

/// Criação manual/backfill: datas explícitas, duração calculada (D9: plana).
#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub fn create_manual_session(
    started_at: String,
    ended_at: String,
    trilha: String,
    tag: Option<String>,
    alvo: Option<String>,
    pronto: Option<String>,
    foco: Option<u8>,
    flow: Option<u8>,
    distracoes: Option<u32>,
    proximo_passo: Option<String>,
) -> Result<crate::sessions::Session, String> {
    let (Ok(i), Ok(f)) = (
        chrono::DateTime::parse_from_rfc3339(&started_at),
        chrono::DateTime::parse_from_rfc3339(&ended_at),
    ) else {
        return Err("Datas inválidas (use RFC3339)".to_string());
    };
    if f < i {
        return Err("Fim anterior ao início".to_string());
    }
    let trilha = trilha.trim().to_string();
    if trilha.is_empty() || !crate::validate::validate_free_text(&trilha, 50) {
        return Err("Trilha inválida".to_string());
    }
    if !crate::validate::validate_score(foco) || !crate::validate::validate_score(flow) {
        return Err("Notas devem estar entre 1 e 5".to_string());
    }
    if !crate::validate::validate_distracoes(distracoes) {
        return Err("Distrações fora do limite".to_string());
    }
    let _guard = lock_sessions();
    let mut sessions = crate::sessions::load_all().map_err(|e| e.to_string())?;
    let sessao = crate::sessions::Session {
        v: crate::sessions::SESSIONS_V,
        id: crate::sessions::new_id("sess"),
        started_at: i.to_rfc3339(),
        ended_at: Some(f.to_rfc3339()),
        duration_secs: f.signed_duration_since(i).num_seconds().max(0) as u64,
        trilha,
        tag: tag.filter(|t| !t.trim().is_empty()).map(|t| t.trim().to_string()),
        alvo: alvo.filter(|t| !t.trim().is_empty()).map(|t| t.trim().to_string()),
        pronto: pronto.filter(|t| !t.trim().is_empty()).map(|t| t.trim().to_string()),
        resultado: None,
        foco,
        flow,
        distracoes,
        proximo_passo: proximo_passo.filter(|t| !t.trim().is_empty()).map(|t| t.trim().to_string()),
        origem: "manual".to_string(),
    };
    sessions.push(sessao.clone());
    crate::sessions::save_all(&sessions).map_err(|e| e.to_string())?;
    Ok(sessao)
}

/// Trilhas configuráveis (nome + cor).
#[tauri::command]
pub fn get_trilhas() -> Result<Vec<crate::sessions::Trilha>, String> {
    crate::sessions::load_trilhas().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_trilhas(trilhas: Vec<crate::sessions::Trilha>) -> Result<(), String> {
    if trilhas.is_empty() {
        return Err("Ao menos uma trilha é necessária".to_string());
    }
    if trilhas.len() > 20 {
        return Err("Limite de 20 trilhas".to_string());
    }
    for t in &trilhas {
        if t.nome.trim().is_empty() || !crate::validate::validate_free_text(&t.nome, 50) {
            return Err("Nome de trilha inválido".to_string());
        }
        if !crate::validate::validate_free_text(&t.cor, 20) {
            return Err("Cor inválida".to_string());
        }
    }
    crate::sessions::save_trilhas(&trilhas).map_err(|e| e.to_string())
}

// ---------- Registros de Tempo (Toggl Style) ----------

/// Fecha todos os registros abertos, calculando a duração por wall clock.
/// FUNÇÃO PURA (testável): `now_iso` é injetado. Relógio recuado (skew/suspensão)
/// resulta em duração 0 — nunca negativa.
fn close_open_entries(entries: &mut [FlowEntry], now_iso: &str) {
    for entry in entries.iter_mut() {
        if entry.ended_at.is_none() {
            entry.ended_at = Some(now_iso.to_string());
            if let (Ok(started), Ok(ended)) = (
                chrono::DateTime::parse_from_rfc3339(&entry.started_at),
                chrono::DateTime::parse_from_rfc3339(now_iso),
            ) {
                let diff = ended.signed_duration_since(started).num_seconds();
                entry.duration_secs = if diff > 0 { diff as u64 } else { 0 };
            }
        }
    }
}

/// Lock do ciclo load→modify→save em flow-entries.jsonl: comandos podem rodar
/// concorrentes (UI + bandeja) e o read-modify-write sem lock perde atualizações.
fn entry_lock() -> &'static std::sync::Mutex<()> {
    use std::sync::OnceLock;
    static LOCK: OnceLock<std::sync::Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| std::sync::Mutex::new(()))
}

/// Adquire o lock recuperando de poison (panic em outra thread não trava o app).
fn lock_entries() -> std::sync::MutexGuard<'static, ()> {
    match entry_lock().lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    }
}

#[tauri::command]
pub fn get_flow_entries() -> Result<Vec<FlowEntry>, String> {
    FlowEntry::load_all().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn start_time_entry(description: String, project: String) -> Result<FlowEntry, String> {
    let _guard = lock_entries();
    let mut entries = FlowEntry::load_all().map_err(|e| e.to_string())?;
    let now = chrono::Local::now();
    let now_iso = now.to_rfc3339();

    close_open_entries(&mut entries, &now_iso);

    let id_suffix = now.timestamp_nanos_opt().unwrap_or_else(|| now.timestamp_micros() * 1000);
    let new_entry = FlowEntry {
        id: format!("entry_{id_suffix}"),
        description: if description.trim().is_empty() { "Sessão de foco".to_string() } else { description.trim().to_string() },
        project: if project.trim().is_empty() { "Desenvolvimento".to_string() } else { project.trim().to_string() },
        started_at: now_iso,
        ended_at: None,
        duration_secs: 0,
    };

    entries.push(new_entry.clone());
    FlowEntry::save_all(&entries).map_err(|e| e.to_string())?;
    Ok(new_entry)
}

#[tauri::command]
pub fn stop_time_entry() -> Result<FlowEntry, String> {
    let _guard = lock_entries();
    let mut entries = FlowEntry::load_all().map_err(|e| e.to_string())?;
    let now = chrono::Local::now();
    let now_iso = now.to_rfc3339();
    close_open_entries(&mut entries, &now_iso);
    let stopped_entry = entries
        .iter()
        .find(|e| e.ended_at.as_deref() == Some(now_iso.as_str()))
        .cloned();

    FlowEntry::save_all(&entries).map_err(|e| e.to_string())?;
    
    match stopped_entry {
        Some(e) => Ok(e),
        None => Err("Nenhum timer ativo encontrado".to_string()),
    }
}

#[tauri::command]
pub fn delete_time_entry(id: String) -> Result<(), String> {
    let _guard = lock_entries();
    let mut entries = FlowEntry::load_all().map_err(|e| e.to_string())?;
    entries.retain(|e| e.id != id);
    FlowEntry::save_all(&entries).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn continue_time_entry(id: String) -> Result<FlowEntry, String> {
    let entries = FlowEntry::load_all().map_err(|e| e.to_string())?;
    let target = entries.iter().find(|e| e.id == id).ok_or_else(|| "Entrada não encontrada".to_string())?;
    let desc = target.description.clone();
    let proj = target.project.clone();
    drop(entries);
    start_time_entry(desc, proj)
}


// ---------- testes ----------

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_status_ativo_com_restante() {
        let raw =
            "=== Leisure Mode Status ===\nActive: youtube (PID: 1234)\nRemaining: 900s (15m 0s)\n";
        let st = parse_leisure_status(raw);
        assert!(st.active);
        assert_eq!(st.mode.as_deref(), Some("youtube"));
        assert_eq!(st.remaining_min, Some(15));
    }

    #[test]
    fn parse_status_inativo() {
        let st = parse_leisure_status("=== Leisure Mode Status ===\nInactive\n");
        assert!(!st.active);
        assert_eq!(st.mode, None);
        assert_eq!(st.remaining_min, None);
    }

    #[test]
    fn parse_status_vazio_nao_panica() {
        let st = parse_leisure_status("");
        assert!(!st.active);
    }


    #[test]
    fn fluxo_completo_time_entry_com_dados_isolados() {
        // Isolamento: XDG_DATA_HOME temporário — nenhum arquivo real do usuário é tocado.
        let tmp = std::env::temp_dir().join(format!("fd-test-entries-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let saved = std::env::var("XDG_DATA_HOME").ok();
        std::env::set_var("XDG_DATA_HOME", &tmp);

        // start → exatamente um registro ativo
        let e1 = start_time_entry("Tarefa A".into(), "Foco".into()).unwrap();
        assert!(e1.ended_at.is_none());
        assert!(e1.id.starts_with("entry_"));

        // segunda start FECHA a primeira (sem sobreposição de timers)
        let e2 = start_time_entry("Tarefa B".into(), "Estudo".into()).unwrap();
        let all = FlowEntry::load_all().unwrap();
        assert_eq!(all.iter().filter(|e| e.ended_at.is_none()).count(), 1);
        let closed = all.iter().find(|e| e.id == e1.id).unwrap();
        assert!(closed.ended_at.is_some());
        assert!(closed.duration_secs < 5); // sequência imediata → segundos

        // stop → encerra o ativo e persiste a duração
        let stopped = stop_time_entry().unwrap();
        assert_eq!(stopped.id, e2.id);
        assert!(stopped.ended_at.is_some());

        // stop sem ativo → erro legível (frontend mostra mensagem)
        let err = stop_time_entry().unwrap_err();
        assert!(err.contains("Nenhum timer ativo"));

        // continue → novo registro com descrição/projeto do original
        let e3 = continue_time_entry(e1.id.clone()).unwrap();
        assert_eq!(e3.description, "Tarefa A");
        assert_eq!(e3.project, "Foco");
        assert!(e3.id != e1.id); // id estável e único

        // delete → remove do disco
        delete_time_entry(e3.id.clone()).unwrap();
        let all = FlowEntry::load_all().unwrap();
        assert!(all.iter().all(|e| e.id != e3.id));

        // continue de id inexistente → erro
        assert!(continue_time_entry("entry_inexistente".into()).is_err());

        // restaura o ambiente
        match saved {
            Some(v) => std::env::set_var("XDG_DATA_HOME", v),
            None => std::env::remove_var("XDG_DATA_HOME"),
        }
        let _ = std::fs::remove_dir_all(&tmp);
    }
    #[test]
    fn close_open_entries_calcula_duracao_wall_clock() {
        let mut entries = vec![FlowEntry {
            id: "a".into(),
            description: "Tarefa".into(),
            project: "Foco".into(),
            started_at: "2026-10-21T08:00:00-03:00".into(),
            ended_at: None,
            duration_secs: 0,
        }];
        close_open_entries(&mut entries, "2026-10-21T08:25:30-03:00");
        assert_eq!(entries[0].duration_secs, 1530);
        assert_eq!(entries[0].ended_at.as_deref(), Some("2026-10-21T08:25:30-03:00"));
    }

    #[test]
    fn close_open_entries_relogio_recuado_nao_fica_negativo() {
        let mut entries = vec![FlowEntry {
            id: "b".into(),
            description: "Tarefa".into(),
            project: "Foco".into(),
            started_at: "2026-10-21T10:00:00Z".into(),
            ended_at: None,
            duration_secs: 0,
        }];
        // "agora" anterior ao início (relógio ajustado para trás) → 0, nunca negativo
        close_open_entries(&mut entries, "2026-10-21T09:00:00Z");
        assert_eq!(entries[0].duration_secs, 0);
    }

    #[test]
    fn close_open_entries_nao_altera_registros_fechados() {
        let mut entries = vec![
            FlowEntry {
                id: "c".into(),
                description: "Antiga".into(),
                project: "Estudo".into(),
                started_at: "2026-10-21T08:00:00Z".into(),
                ended_at: Some("2026-10-21T08:10:00Z".into()),
                duration_secs: 600,
            },
            FlowEntry {
                id: "d".into(),
                description: "Aberta".into(),
                project: "Foco".into(),
                started_at: "2026-10-21T09:00:00Z".into(),
                ended_at: None,
                duration_secs: 0,
            },
        ];
        close_open_entries(&mut entries, "2026-10-21T09:30:00Z");
        assert_eq!(entries[0].duration_secs, 600);
        assert_eq!(entries[0].ended_at.as_deref(), Some("2026-10-21T08:10:00Z"));
        assert_eq!(entries[1].duration_secs, 1800);
    }

    #[test]
    fn close_open_entries_timestamp_invalido_nao_panica() {
        let mut entries = vec![FlowEntry {
            id: "e".into(),
            description: "Ruim".into(),
            project: "Outro".into(),
            started_at: "não é data".into(),
            ended_at: None,
            duration_secs: 0,
        }];
        close_open_entries(&mut entries, "2026-10-21T09:30:00Z");
        assert_eq!(entries[0].ended_at.as_deref(), Some("2026-10-21T09:30:00Z"));
        assert_eq!(entries[0].duration_secs, 0);
    }

    #[tokio::test]
    async fn start_leisure_rejeita_injection_sem_executar() {
        // não requer State: validação ocorre antes de qualquer execução
        assert!(!validate::validate_mode("youtube; rm -rf /"));
    }
}
